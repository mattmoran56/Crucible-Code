import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { DynamicTerminalPanel } from '../terminal/DynamicTerminalPanel'
import { VisualAgentPanel } from '../visual-agent/VisualAgentPanel'
import { useVisualAgentStore } from '../../stores/visualAgentStore'
import { projectConfigDir, visualAgentId, type VisualAgentTabKey } from '../../lib/visualAgents'
import { DEFAULT_VISUAL_AGENT_MODEL, type VisualAgentStartOptions } from '../../../shared/visual-agent'
import { EditorPanel } from './EditorPanel'
import { GitPanelView } from '../git/GitPanelView'
import { ResizeHandle } from '../ui'
import { useProjectStore } from '../../stores/projectStore'
import { useTerminalStore } from '../../stores/terminalStore'
import { useEditorStore } from '../../stores/editorStore'
import { useNotificationStore } from '../../stores/notificationStore'
import {
  useWorkspaceLayoutStore,
  isDynamicTab,
  isAgentTab,
  type WorkspaceTab,
  type DynamicTabType,
  type CoreTab,
} from '../../stores/workspaceLayoutStore'
import { ColumnPanel } from '../layout/WorkspaceColumn'

/**
 * Editor layout/terminal state is scoped per project so that switching
 * projects restores each project's own tabs, splits, agents and terminals
 * instead of sharing a single global "code-editor" context.
 */
export function editorContextIdFor(projectId: string | null | undefined): string {
  return projectId ? `code-editor:${projectId}` : 'code-editor'
}
export function editorSessionIdFor(projectId: string | null | undefined): string {
  return projectId ? `__code-editor__:${projectId}` : '__code-editor__'
}

export function EditorWorkspace() {
  const { projects, activeProjectId, claudeAccounts } = useProjectStore()
  const activeProject = projects.find((p) => p.id === activeProjectId)
  const repoPath = activeProject?.repoPath ?? ''

  const { columns, resetLayout, saveLayout, splitRight, canSplit, addDynamicTab, removeDynamicTab } =
    useWorkspaceLayoutStore()
  const { killDynamicTerminalAll } = useTerminalStore()
  const { loadBranch } = useEditorStore()
  // Subscribe so the tab bar re-renders when an agent's status changes.
  const { getTabStatus, clearTabStatus } = useNotificationStore()

  const editorContextId = editorContextIdFor(activeProjectId)
  const editorSessionId = editorSessionIdFor(activeProjectId)

  // Register the Code editor as a notification "context" so hooks fired from
  // any agent terminal in this Code workspace are attributed to it (rather than
  // dropped because the cwd doesn't match a session).
  useEffect(() => {
    if (!activeProject || !activeProjectId) return
    window.api.notification.registerSession(
      editorContextId,
      activeProject.name,
      activeProjectId,
      activeProject.repoPath,
      'code'
    )
  }, [activeProjectId, activeProject?.name, activeProject?.repoPath, editorContextId])

  // Restore per-project layout when the active project changes, and save
  // the outgoing project's layout first so we don't lose it.
  const prevContextRef = useRef<string | null>(null)
  useEffect(() => {
    if (prevContextRef.current && prevContextRef.current !== editorContextId) {
      saveLayout(prevContextRef.current)
    }
    resetLayout(['code', 'git'], 'code', editorContextId)
    prevContextRef.current = editorContextId
  }, [editorContextId, resetLayout, saveLayout])

  // Save the current project's layout when leaving editor mode (unmount)
  useEffect(() => {
    return () => {
      if (prevContextRef.current) {
        saveLayout(prevContextRef.current)
      }
    }
  }, [saveLayout])

  // Load branch info
  useEffect(() => {
    if (repoPath) {
      loadBranch(repoPath)
    }
  }, [repoPath, loadBranch])

  // Auto-save layout whenever columns change (for the current project's context)
  useEffect(() => {
    if (columns.length > 0) {
      saveLayout(editorContextId)
    }
  }, [columns, editorContextId, saveLayout])

  // Column resize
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

  // Drag state
  const [dragOverInfo, setDragOverInfo] = useState<{
    columnId: string
    index: number
  } | null>(null)

  const splitEnabled = canSplit()

  const handleAddDynamicTab = useCallback(
    (columnId: string, type: DynamicTabType) => {
      addDynamicTab(columnId, type)
    },
    [addDynamicTab]
  )

  const handleCloseDynamicTab = useCallback(
    (tab: WorkspaceTab) => {
      if (isAgentTab(tab)) void useVisualAgentStore.getState().release(visualAgentId(editorContextId, tab))
      else killDynamicTerminalAll(tab)
      removeDynamicTab(tab)
    },
    [killDynamicTerminalAll, removeDynamicTab, editorContextId]
  )

  // Core panel portal target for the 'code' tab
  const codePanelTarget = useRef<HTMLDivElement | null>(null)
  if (!codePanelTarget.current) {
    const div = document.createElement('div')
    div.style.cssText = 'position:absolute;inset:0;display:flex;flex-direction:column;min-height:0'
    div.dataset.panelTarget = 'code'
    codePanelTarget.current = div
  }

  // Core panel portal target for the 'git' (Worktree) tab
  const gitPanelTarget = useRef<HTMLDivElement | null>(null)
  if (!gitPanelTarget.current) {
    const div = document.createElement('div')
    div.style.cssText = 'position:absolute;inset:0;display:flex;flex-direction:column;min-height:0'
    div.dataset.panelTarget = 'git'
    gitPanelTarget.current = div
  }

  // Dynamic portal targets
  const dynamicPanelTargets = useRef<Map<string, HTMLDivElement>>(new Map())

  const allDynamicTabs = useMemo(() => {
    const tabs = new Set<string>()
    for (const col of columns) {
      for (const tab of col.tabs) {
        if (isDynamicTab(tab)) tabs.add(tab)
      }
    }
    return tabs
  }, [columns])

  // Created during render so a new tab's panel portals in on the render that adds it.
  for (const tab of allDynamicTabs) {
    if (!dynamicPanelTargets.current.has(tab)) {
      const div = document.createElement('div')
      div.style.cssText = 'position:absolute;inset:0;display:flex;flex-direction:column;min-height:0'
      div.dataset.panelTarget = tab
      dynamicPanelTargets.current.set(tab, div)
    }
  }

  useEffect(() => {
    const targets = dynamicPanelTargets.current
    for (const [tab, div] of targets) {
      if (!allDynamicTabs.has(tab)) {
        div.remove()
        targets.delete(tab)
      }
    }
  }, [allDynamicTabs])

  // Move portal targets into columns
  useEffect(() => {
    const codeTarget = codePanelTarget.current!
    const gitTarget = gitPanelTarget.current!
    const dynTargets = dynamicPanelTargets.current
    const container = columnsRef.current
    if (!container) return

    // Hide core targets first
    for (const t of [codeTarget, gitTarget]) {
      t.style.visibility = 'hidden'
      t.style.pointerEvents = 'none'
      t.style.zIndex = '0'
    }

    for (const [, div] of dynTargets) {
      div.style.visibility = 'hidden'
      div.style.pointerEvents = 'none'
      div.style.zIndex = '0'
    }

    for (const col of columns) {
      const contentEl = container.querySelector(
        `[data-column-id="${col.id}"] [data-column-content]`
      ) as HTMLElement
      if (!contentEl) continue

      for (const tab of col.tabs) {
        let target: HTMLDivElement | undefined
        if (tab === 'code') {
          target = codeTarget
        } else if (tab === 'git') {
          target = gitTarget
        } else if (isDynamicTab(tab)) {
          target = dynTargets.get(tab)
        }
        if (!target) continue
        const isActive = tab === col.activeTab
        target.style.visibility = isActive ? 'visible' : 'hidden'
        target.style.pointerEvents = isActive ? 'auto' : 'none'
        target.style.zIndex = isActive ? '1' : '0'
        contentEl.appendChild(target)
      }
    }
  }, [columns])

  if (!repoPath) {
    return (
      <div className="flex-1 flex items-center justify-center text-text-muted text-base">
        No project selected
      </div>
    )
  }

  if (columns.length === 0) {
    return (
      <div className="flex-1 flex items-center justify-center text-text-muted text-base">
        Loading editor...
      </div>
    )
  }

  return (
    <>
      <div className="flex-1 flex min-h-0" ref={columnsRef}>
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
              dragOverInfo={dragOverInfo}
              setDragOverInfo={setDragOverInfo}
              onAddDynamicTab={handleAddDynamicTab}
              onCloseDynamicTab={handleCloseDynamicTab}
              tabStatus={(tab) => {
                const s = getTabStatus(editorContextId, tab)
                return s === 'attention' || s === 'completed' ? s : undefined
              }}
              onTabStatusClear={(tab) => clearTabStatus(editorContextId, tab)}
            />
          </React.Fragment>
        ))}
      </div>
      {/* Code panel portal */}
      {createPortal(<EditorPanel repoPath={repoPath} />, codePanelTarget.current)}
      {/* Worktree (Git) panel portal */}
      {createPortal(
        <GitPanelView
          repoPath={repoPath}
          visible={columns.some((c) => c.activeTab === 'git')}
        />,
        gitPanelTarget.current
      )}
      {/* Dynamic panels: agent tabs are visual agents in the repo root, the rest terminals */}
      {[...allDynamicTabs].map((tab) => {
        const target = dynamicPanelTargets.current.get(tab)
        if (!target) return null
        const isVisible = columns.some((c) => c.activeTab === tab)
        if (isAgentTab(tab)) {
          if (!activeProject) return null
          return createPortal(
            <EditorVisualAgent
              key={`${editorContextId}:${tab}`}
              contextId={editorContextId}
              tabKey={tab}
              repoPath={repoPath}
              claudeConfigDir={projectConfigDir(activeProject, claudeAccounts)}
              visible={isVisible}
            />,
            target
          )
        }
        return createPortal(
          <DynamicTerminalPanel
            key={tab}
            tabId={tab as WorkspaceTab}
            visible={isVisible}
            overrideCwd={repoPath}
            overrideSessionId={editorSessionId}
            overrideContextId={editorContextId}
          />,
          target
        )
      })}
    </>
  )
}

/**
 * An agent tab in the Code workspace: a visual agent running in the repo root.
 * Its status is reported against the Code editor's notification context.
 */
function EditorVisualAgent({
  contextId,
  tabKey,
  repoPath,
  claudeConfigDir,
  visible,
}: {
  contextId: string
  tabKey: VisualAgentTabKey
  repoPath: string
  claudeConfigDir: string | null
  visible: boolean
}) {
  const agentId = visualAgentId(contextId, tabKey)
  // The panel only honours its first start options.
  const startOptions = useMemo<VisualAgentStartOptions>(
    () => ({
      agentId,
      sessionId: contextId,
      cwd: repoPath,
      repoPath,
      model: DEFAULT_VISUAL_AGENT_MODEL,
      resumeClaudeSessionId: null,
      claudeConfigDir,
      initialPrompt: null,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [agentId]
  )
  return <VisualAgentPanel agentId={agentId} startOptions={startOptions} visible={visible} />
}
