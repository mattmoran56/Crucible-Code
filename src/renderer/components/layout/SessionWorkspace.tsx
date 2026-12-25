import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { GitPanel } from '../git/GitPanel'
import { ReviewTerminalPanel } from '../terminal/ReviewTerminalPanel'
import { ReviewLoopPanel } from '../review-loop/ReviewLoopPanel'
import { DynamicTerminalPanel } from '../terminal/DynamicTerminalPanel'
import { PRReviewPanel } from '../pullrequests/PRReviewPanel'
import { VisualAgentHost } from '../visual-agent/VisualAgentHost'
import { SessionAgentHost } from '../cloud/SessionAgentHost'
import { QueuedMessageChip } from '../sessions/QueuedMessageChip'
import { ResizeHandle } from '../ui'
import { useSessionStore } from '../../stores/sessionStore'
import { useProjectStore } from '../../stores/projectStore'
import { useTerminalStore } from '../../stores/terminalStore'
import { usePRStore } from '../../stores/prStore'
import { Button } from '../ui'
import { useGitStore } from '../../stores/gitStore'
import { useNotificationStore } from '../../stores/notificationStore'
import { useVisualAgentStore } from '../../stores/visualAgentStore'
import {
  useWorkspaceLayoutStore,
  isDynamicTab,
  isAgentTab,
  type DynamicTabType,
  type WorkspaceTab,
  type CoreTab,
} from '../../stores/workspaceLayoutStore'
import { visualAgentId } from '../../lib/visualAgents'
import { ColumnPanel } from './WorkspaceColumn'
import { sessionPullRequest } from '../../../shared/session-pr'

/** Tabs that require an active PR to be enabled */
const PR_REQUIRED_TABS: Set<WorkspaceTab> = new Set(['review'])

/* ── Main component ───────────────────────────────────── */

export function SessionWorkspace() {
  const { activeSessionId, activePRNumber, sessions, openedAsMainBranch, didStash, returnToWorktree } = useSessionStore()
  const { projects, activeProjectId } = useProjectStore()
  const activeProject = projects.find((p) => p.id === activeProjectId)
  const { columns, resetLayout, saveLayout, splitRight, addAvailableTab, removeAvailableTab, canSplit, addDynamicTab, removeDynamicTab } =
    useWorkspaceLayoutStore()
  const { killDynamicTerminalAll } = useTerminalStore()
  const workingFileCount = useGitStore((s) => s.workingFiles.length)
  // Subscribe to all notification state so per-tab statuses re-render the tab bar.
  const { getTabStatus, clearTabStatus } = useNotificationStore()

  const activeSession = sessions.find((s) => s.id === activeSessionId)
  const { pullRequests } = usePRStore()
  // Match session branch to a PR in the list
  const sessionPR = sessionPullRequest(activeSession, pullRequests) ?? null
  // PR number: explicit activePRNumber takes priority, fall back to matched PR
  const effectivePRNumber = activePRNumber ?? sessionPR?.number ?? null
  const prOnlyMode = activePRNumber != null && activeSessionId == null

  // Track previous values to distinguish reset vs incremental change
  const prevSessionRef = useRef<string | null>(null)
  const prevPRRef = useRef<number | null>(null)
  const initializedRef = useRef(false)

  // Save layout on unmount (e.g. switching to editor mode) so it can be
  // restored when the user switches back.
  useEffect(() => {
    return () => {
      const ctxId =
        prevSessionRef.current ??
        (prevPRRef.current != null ? `pr-${prevPRRef.current}` : null)
      if (ctxId) {
        useWorkspaceLayoutStore.getState().saveLayout(ctxId)
      }
    }
  }, [])

  useEffect(() => {
    const prevContextId = prevSessionRef.current ?? (prevPRRef.current != null ? `pr-${prevPRRef.current}` : null)
    const sessionChanged = activeSessionId !== prevSessionRef.current

    // Save current layout before switching away
    if (prevContextId && (sessionChanged || !initializedRef.current)) {
      saveLayout(prevContextId)
    }

    if (!initializedRef.current || sessionChanged) {
      const contextId = activeSessionId ?? (activePRNumber != null ? `pr-${activePRNumber}` : undefined)
      if (prOnlyMode) {
        resetLayout(['pr', 'review'], 'pr', contextId)
      } else if (activeSessionId) {
        // A repo-root agent has no branch to diff or review: just the agent
        // (more agents and terminals come from the column's + menu), plus the
        // PR tab when a PR has been assigned to it.
        const sessionTabs: WorkspaceTab[] = activeSession?.repoRoot
          ? sessionPR
            ? ['agent', 'pr']
            : ['agent']
          : sessionPR
            ? ['agent', 'git', 'pr', 'review', 'review-loop']
            : ['agent', 'git', 'review', 'review-loop']
        resetLayout(sessionTabs, 'agent', activeSessionId)
      } else {
        resetLayout([])
      }
      initializedRef.current = true
    }

    prevSessionRef.current = activeSessionId
    prevPRRef.current = effectivePRNumber
  }, [activeSessionId, effectivePRNumber, prOnlyMode])

  // Dynamically add/remove the PR tab when the session has a matching PR
  const prevSessionPRRef = useRef<number | null>(null)
  useEffect(() => {
    const prevPR = prevSessionPRRef.current
    const curPR = sessionPR?.number ?? null
    prevSessionPRRef.current = curPR

    // Only manage tab when in session mode (not PR-only mode)
    if (!activeSessionId || prOnlyMode) return

    if (curPR != null && prevPR == null) {
      addAvailableTab('pr')
    } else if (curPR == null && prevPR != null) {
      removeAvailableTab('pr')
    }
  }, [sessionPR?.number, activeSessionId, prOnlyMode])

  // Auto-save layout whenever columns change
  const currentContextId = activeSessionId ?? (activePRNumber != null ? `pr-${activePRNumber}` : null)
  useEffect(() => {
    if (currentContextId && columns.length > 0) {
      saveLayout(currentContextId)
    }
  }, [columns, currentContextId])

  // Column resize state
  const columnsRef = useRef<HTMLDivElement>(null)
  const resizeDrag = useRef<{
    leftId: string
    rightId: string
    startX: number
    leftStartWidth: number
    rightStartWidth: number
  } | null>(null)

  const onResizeStart = useCallback(
    (e: React.MouseEvent, leftId: string, rightId: string) => {
      e.preventDefault()
      const container = columnsRef.current
      if (!container) return
      const leftEl = container.querySelector(`[data-column-id="${leftId}"]`) as HTMLElement
      const rightEl = container.querySelector(`[data-column-id="${rightId}"]`) as HTMLElement
      if (!leftEl || !rightEl) return

      resizeDrag.current = {
        leftId,
        rightId,
        startX: e.clientX,
        leftStartWidth: leftEl.offsetWidth,
        rightStartWidth: rightEl.offsetWidth,
      }
      document.body.style.cursor = 'col-resize'
      document.body.style.userSelect = 'none'
    },
    []
  )

  useEffect(() => {
    const { setColumnFlex } = useWorkspaceLayoutStore.getState()
    const onMouseMove = (e: MouseEvent) => {
      if (!resizeDrag.current) return
      const { leftId, rightId, startX, leftStartWidth, rightStartWidth } = resizeDrag.current
      const delta = e.clientX - startX
      const minWidth = 200
      const totalWidth = leftStartWidth + rightStartWidth

      let newLeft = leftStartWidth + delta
      let newRight = rightStartWidth - delta
      if (newLeft < minWidth) {
        newLeft = minWidth
        newRight = totalWidth - minWidth
      }
      if (newRight < minWidth) {
        newRight = minWidth
        newLeft = totalWidth - minWidth
      }

      setColumnFlex(leftId, newLeft)
      setColumnFlex(rightId, newRight)
    }

    const onMouseUp = () => {
      if (!resizeDrag.current) return
      resizeDrag.current = null
      document.body.style.cursor = ''
      document.body.style.userSelect = ''
    }

    document.addEventListener('mousemove', onMouseMove)
    document.addEventListener('mouseup', onMouseUp)
    return () => {
      document.removeEventListener('mousemove', onMouseMove)
      document.removeEventListener('mouseup', onMouseUp)
    }
  }, [])

  // Drag state for visual indicators
  const [dragOverInfo, setDragOverInfo] = useState<{
    columnId: string
    index: number
  } | null>(null)

  const splitEnabled = canSplit()

  // Handle adding a dynamic tab ("New Agent" opens a visual agent, "New Terminal" a shell)
  const handleAddDynamicTab = useCallback(
    (columnId: string, type: DynamicTabType) => {
      addDynamicTab(columnId, type)
    },
    [addDynamicTab]
  )

  // Handle closing a dynamic tab (kill terminal / stop visual agent + remove from layout)
  const handleCloseDynamicTab = useCallback(
    (tab: WorkspaceTab) => {
      if (isAgentTab(tab)) {
        if (activeSessionId) {
          void useVisualAgentStore.getState().release(visualAgentId(activeSessionId, tab))
          if (activeProject) {
            void useSessionStore.getState().setSessionVisualAgent(activeProject.id, activeSessionId, tab, null)
          }
        }
      } else {
        killDynamicTerminalAll(tab)
      }
      removeDynamicTab(tab)
    },
    [killDynamicTerminalAll, removeDynamicTab, activeSessionId, activeProject]
  )

  // Sessions whose Agent tab has been shown — their visual agents stay mounted
  // (hidden) across session switches so scroll position and composer focus survive.
  const [visualAgentSessions, setVisualAgentSessions] = useState<string[]>([])
  useEffect(() => {
    if (!activeSessionId) return
    setVisualAgentSessions((held) => (held.includes(activeSessionId) ? held : [...held, activeSessionId]))
  }, [activeSessionId])
  // Sessions started in the background (New Session dialog) run their agent
  // hidden from the start, so they get going while the user stays elsewhere.
  const backgroundSessionIds = useSessionStore((s) => s.backgroundSessionIds)
  const liveVisualAgentSessions = [
    ...visualAgentSessions,
    ...(backgroundSessionIds ?? []).filter((id) => !visualAgentSessions.includes(id)),
  ].filter((id) => sessions.some((s) => s.id === id))

  // Stable portal target elements for core tabs — created once, never destroyed.
  const corePanelTargets = useRef<Record<CoreTab, HTMLDivElement> | null>(null)
  if (!corePanelTargets.current) {
    const allCoreTabs: CoreTab[] = ['agent', 'git', 'pr', 'review', 'review-loop']
    corePanelTargets.current = {} as Record<CoreTab, HTMLDivElement>
    for (const tab of allCoreTabs) {
      const div = document.createElement('div')
      div.style.cssText = 'position:absolute;inset:0;display:flex;flex-direction:column;min-height:0'
      div.dataset.panelTarget = tab
      corePanelTargets.current[tab] = div
    }
  }

  // Dynamic portal targets — created/cleaned up as dynamic tabs appear/disappear
  const dynamicPanelTargets = useRef<Map<string, HTMLDivElement>>(new Map())

  // Compute all dynamic tabs currently in the layout
  const allDynamicTabs = useMemo(() => {
    const tabs = new Set<string>()
    for (const col of columns) {
      for (const tab of col.tabs) {
        if (isDynamicTab(tab)) tabs.add(tab)
      }
    }
    return tabs
  }, [columns])

  // Create targets for new dynamic tabs during render, so a new tab's panel
  // portals in on the same render that adds the tab (rather than waiting for
  // some unrelated re-render after an effect creates the target).
  for (const tab of allDynamicTabs) {
    if (!dynamicPanelTargets.current.has(tab)) {
      const div = document.createElement('div')
      div.style.cssText = 'position:absolute;inset:0;display:flex;flex-direction:column;min-height:0'
      div.dataset.panelTarget = tab
      dynamicPanelTargets.current.set(tab, div)
    }
  }

  // Clean up targets when dynamic tabs leave the layout
  useEffect(() => {
    const targets = dynamicPanelTargets.current

    // Remove targets for tabs no longer in layout
    for (const [tab, div] of targets) {
      if (!allDynamicTabs.has(tab)) {
        div.remove()
        targets.delete(tab)
      }
    }
  }, [allDynamicTabs])

  // Move portal targets into the correct column content areas on every layout change
  useEffect(() => {
    const coreTargets = corePanelTargets.current!
    const dynTargets = dynamicPanelTargets.current
    const container = columnsRef.current
    if (!container) return

    // Hide all core targets first
    for (const tab of Object.keys(coreTargets) as CoreTab[]) {
      coreTargets[tab].style.visibility = 'hidden'
      coreTargets[tab].style.pointerEvents = 'none'
      coreTargets[tab].style.zIndex = '0'
    }

    // Hide all dynamic targets
    for (const [, div] of dynTargets) {
      div.style.visibility = 'hidden'
      div.style.pointerEvents = 'none'
      div.style.zIndex = '0'
    }

    // Attach to correct columns and show active tabs
    for (const col of columns) {
      const contentEl = container.querySelector(
        `[data-column-id="${col.id}"] [data-column-content]`
      ) as HTMLElement
      if (!contentEl) continue

      for (const tab of col.tabs) {
        const target = isDynamicTab(tab) ? dynTargets.get(tab) : coreTargets[tab as CoreTab]
        if (!target) continue
        const isActive = tab === col.activeTab
        target.style.visibility = isActive ? 'visible' : 'hidden'
        target.style.pointerEvents = isActive ? 'auto' : 'none'
        target.style.zIndex = isActive ? '1' : '0'
        contentEl.appendChild(target)
      }
    }
  }, [columns])

  // Compute visibility for terminal panels
  const agentVisible = columns.some((c) => c.activeTab === 'agent')
  const reviewVisible = columns.some((c) => c.activeTab === 'review')
  const reviewLoopVisible = columns.some((c) => c.activeTab === 'review-loop')

  const isPausedForMain = openedAsMainBranch != null && openedAsMainBranch === activeSessionId
  const pausedSession = isPausedForMain
    ? sessions.find((s) => s.id === openedAsMainBranch)
    : null

  // Never early-return when columns are present or when paused: the portals below
  // must stay mounted so the terminal (xterm) instance doesn't get detached from
  // the DOM. Detaching and re-appending xterm's element leaves its renderer in a
  // broken state, which manifested as a blank/white workspace after returning
  // from "Open as main branch".
  const showEmptyState = columns.length === 0 && !isPausedForMain

  return (
    <>
      <div
        className="flex-1 flex flex-col min-h-0"
        style={showEmptyState ? { display: 'none' } : undefined}
      >
        {isPausedForMain && (
          <div className="flex items-center gap-2 px-5 py-3 bg-accent border-b border-accent text-sm text-bg shrink-0">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-bg shrink-0">
              <circle cx="18" cy="18" r="3" />
              <circle cx="6" cy="6" r="3" />
              <path d="M13 6h3a2 2 0 0 1 2 2v7" />
              <line x1="6" y1="9" x2="6" y2="21" />
            </svg>
            <span className="truncate">
              <strong>{pausedSession?.branchName}</strong> checked out as main
            </span>
            {didStash && (
              <span className="text-warning shrink-0">
                (uncommitted changes were stashed)
              </span>
            )}
            <div className="flex-1" />
            <button
              className="shrink-0 rounded-md text-sm font-medium cursor-pointer transition-colors"
              style={{
                padding: '5px 12px',
                margin: '4px 0',
                background: 'rgba(255,255,255,0.2)',
                color: 'white',
                border: '1px solid rgba(255,255,255,0.4)',
              }}
              onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.35)' }}
              onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.2)' }}
              onClick={() => activeProject && returnToWorktree(activeProject.repoPath)}
            >
              Return to worktree
            </button>
          </div>
        )}
        <div className="flex-1 flex min-h-0 relative" ref={columnsRef}>
          {columns.map((col, i) => (
            <React.Fragment key={col.id}>
              {i > 0 && (
                <ResizeHandle
                  direction="horizontal"
                  onMouseDown={(e) => onResizeStart(e, columns[i - 1].id, col.id)}
                />
              )}
              <ColumnPanel
                column={col}
                canClose={columns.length > 1}
                canSplit={splitEnabled}
                onSplit={splitRight}
                disabledTabs={effectivePRNumber == null ? PR_REQUIRED_TABS : undefined}
                disabledTooltip="Open a PR to use this tab"
                dragOverInfo={dragOverInfo}
                setDragOverInfo={setDragOverInfo}
                onAddDynamicTab={handleAddDynamicTab}
                onCloseDynamicTab={handleCloseDynamicTab}
                badge={workingFileCount > 0 ? { tab: 'git', count: workingFileCount } : undefined}
                tabStatus={(tab) => {
                  if (!currentContextId) return undefined
                  const s = getTabStatus(currentContextId, tab)
                  return s === 'attention' || s === 'completed' ? s : undefined
                }}
                onTabStatusClear={(tab) => {
                  if (currentContextId) clearTabStatus(currentContextId, tab)
                }}
              />
            </React.Fragment>
          ))}
        </div>
      </div>
      {showEmptyState && (
        <div className="flex-1 flex items-center justify-center text-text-muted text-base">
          No session selected
        </div>
      )}
      {/* Core panel mounting — panels never unmount, just get portaled between columns */}
      {createPortal(
        <div className="absolute inset-0 flex flex-col min-h-0">
          {agentVisible && <QueuedMessageChip />}
          {liveVisualAgentSessions.map((id) => (
            <SessionAgentHost key={id} sessionId={id} visible={agentVisible && id === activeSessionId} />
          ))}
        </div>,
        corePanelTargets.current.agent
      )}
      {createPortal(<ReviewTerminalPanel visible={reviewVisible} />, corePanelTargets.current.review)}
      {createPortal(<ReviewLoopPanel visible={reviewLoopVisible} />, corePanelTargets.current['review-loop'])}
      {createPortal(<GitPanel />, corePanelTargets.current.git)}
      {createPortal(<PRReviewPanel />, corePanelTargets.current.pr)}
      {/* Dynamic panel mounting */}
      {[...allDynamicTabs].map((tab) => {
        const target = dynamicPanelTargets.current.get(tab)
        if (!target) return null
        const isVisible = columns.some((c) => c.activeTab === tab)
        if (isAgentTab(tab)) {
          if (!activeSessionId) return null
          return createPortal(
            <VisualAgentHost key={`${activeSessionId}:${tab}`} sessionId={activeSessionId} tabKey={tab} visible={isVisible} />,
            target
          )
        }
        return createPortal(
          <DynamicTerminalPanel key={tab} tabId={tab as WorkspaceTab} visible={isVisible} />,
          target
        )
      })}
    </>
  )
}
