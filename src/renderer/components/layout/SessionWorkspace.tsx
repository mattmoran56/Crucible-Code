import React, { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { GitPanel } from '../git/GitPanel'
import { ReviewTerminalPanel } from '../terminal/ReviewTerminalPanel'
import { ReviewLoopPanel } from '../review-loop/ReviewLoopPanel'
import { DynamicTerminalPanel } from '../terminal/DynamicTerminalPanel'
import { PRReviewPanel } from '../pullrequests/PRReviewPanel'
import { VisualAgentHost } from '../visual-agent/VisualAgentHost'
import { SessionAgentHost } from '../cloud/SessionAgentHost'
import { QueuedMessageChip } from '../sessions/QueuedMessageChip'
import { Banner, Button, EmptyState } from '../ui'
import { AgentIcon, FolderPlusIcon } from '../ui/icons'
import { cn } from '../../lib/cn'
import { useSessionStore } from '../../stores/sessionStore'
import { useProjectStore } from '../../stores/projectStore'
import { useTerminalStore } from '../../stores/terminalStore'
import { usePRStore } from '../../stores/prStore'
import { useGitStore } from '../../stores/gitStore'
import { useNotificationStore } from '../../stores/notificationStore'
import { useVisualAgentStore } from '../../stores/visualAgentStore'
import {
  useWorkspaceLayoutStore,
  isAgentTab,
  type CoreTab,
  type WorkspaceTab,
} from '../../stores/workspaceLayoutStore'
import { visualAgentId } from '../../lib/visualAgents'
import { sessionPullRequest } from '../../../shared/session-pr'
import { useTabPanels } from './useTabPanels'
import { WorkspaceColumns } from './WorkspaceColumns'

const CORE_TABS: readonly CoreTab[] = ['agent', 'git', 'pr', 'review', 'review-loop']
/** Tabs that need a pull request. */
const PR_REQUIRED_TABS: Set<WorkspaceTab> = new Set(['review'])

/** The tabs a context starts with. */
function initialTabs(prOnly: boolean, repoRoot: boolean, hasPR: boolean): WorkspaceTab[] {
  if (prOnly) return ['pr', 'review']
  // A repo-root agent has no branch to diff or review.
  if (repoRoot) return hasPR ? ['agent', 'pr'] : ['agent']
  return hasPR ? ['agent', 'git', 'pr', 'review', 'review-loop'] : ['agent', 'git', 'review', 'review-loop']
}

/** The open session (or a pull request opened on its own): its tabs, in one or more columns. */
export function SessionWorkspace() {
  const { activeSessionId, activePRNumber, sessions, openedAsMainBranch, didStash, returnToWorktree } =
    useSessionStore()
  const backgroundSessionIds = useSessionStore((s) => s.backgroundSessionIds)
  const { projects, activeProjectId, addProject } = useProjectStore()
  const activeProject = projects.find((p) => p.id === activeProjectId)
  const { columns, resetLayout, saveLayout, addAvailableTab, removeAvailableTab, addDynamicTab, removeDynamicTab } =
    useWorkspaceLayoutStore()
  const { killDynamicTerminalAll } = useTerminalStore()
  const workingFileCount = useGitStore((s) => s.workingFiles.length)
  // The whole store, so a change to any tab's status re-renders the tab row.
  const { getTabStatus, clearTabStatus } = useNotificationStore()
  const { pullRequests } = usePRStore()

  const activeSession = sessions.find((s) => s.id === activeSessionId)
  const sessionPR = sessionPullRequest(activeSession, pullRequests)
  const hasPR = activePRNumber != null || sessionPR != null
  const prOnly = activePRNumber != null && activeSessionId == null
  /** What the layout is saved under. */
  const contextId = activeSessionId ?? (activePRNumber != null ? `pr-${activePRNumber}` : null)

  // The context `columns` belongs to; behind `contextId` for the one render
  // between switching and the effect below. Undefined until the first layout.
  const laidOut = useRef<string | null | undefined>(undefined)
  const layoutReady = laidOut.current === contextId

  useEffect(() => {
    if (laidOut.current === contextId) return
    if (laidOut.current) saveLayout(laidOut.current)
    laidOut.current = contextId
    if (contextId === null) resetLayout([])
    else resetLayout(initialTabs(prOnly, !!activeSession?.repoRoot, sessionPR != null), undefined, contextId)
  }, [contextId])

  useEffect(() => {
    if (laidOut.current && columns.length > 0) saveLayout(laidOut.current)
  }, [columns])

  // The PR tab comes and goes with the session's pull request.
  const prNumber = sessionPR?.number ?? null
  const hadPR = useRef(false)
  useEffect(() => {
    const had = hadPR.current
    hadPR.current = prNumber != null
    if (!activeSessionId) return
    if (prNumber != null && !had) addAvailableTab('pr')
    else if (prNumber == null && had) removeAvailableTab('pr')
  }, [prNumber, activeSessionId])

  const closeDynamicTab = (tab: WorkspaceTab) => {
    if (!isAgentTab(tab)) {
      killDynamicTerminalAll(tab)
    } else if (activeSessionId) {
      void useVisualAgentStore.getState().release(visualAgentId(activeSessionId, tab))
      if (activeProject) {
        void useSessionStore.getState().setSessionVisualAgent(activeProject.id, activeSessionId, tab, null)
      }
    }
    removeDynamicTab(tab)
  }

  // Sessions whose Agent tab has been shown keep their agent mounted (hidden)
  // across switches, so scroll position and composer focus survive.
  const [visitedSessions, setVisitedSessions] = useState<string[]>([])
  useEffect(() => {
    if (!activeSessionId) return
    setVisitedSessions((held) => (held.includes(activeSessionId) ? held : [...held, activeSessionId]))
  }, [activeSessionId])
  // Sessions started in the background run their agent hidden from the start.
  const liveSessions = [...new Set([...visitedSessions, ...(backgroundSessionIds ?? [])])].filter((id) =>
    sessions.some((s) => s.id === id)
  )

  const container = useRef<HTMLDivElement>(null)
  const { panelFor, dynamicTabs } = useTabPanels(columns, container, CORE_TABS)
  const isVisible = (tab: WorkspaceTab) => columns.some((c) => c.activeTab === tab)
  const agentVisible = isVisible('agent')

  const openedAsMain = openedAsMainBranch != null && openedAsMainBranch === activeSessionId

  // The columns are hidden rather than left out when there is nothing to show:
  // xterm doesn't recover from having its element detached.
  const isEmpty = columns.length === 0 && !openedAsMain

  return (
    <>
      <div className={cn('flex min-h-0 min-w-0 flex-1 flex-col', isEmpty && 'hidden')}>
        {openedAsMain ? (
          <Banner
            edge
            actions={
              <Button
                variant="secondary"
                size="sm"
                onClick={() => activeProject && void returnToWorktree(activeProject.repoPath)}
              >
                Return to worktree
              </Button>
            }
          >
            <div>
              <span className="break-all font-mono">{activeSession?.branchName}</span> is checked out in the main repo.
              {didStash ? ' Your uncommitted changes there are stashed.' : null}
            </div>
          </Banner>
        ) : null}
        <WorkspaceColumns
          containerRef={container}
          disabledTabs={hasPR ? undefined : PR_REQUIRED_TABS}
          disabledTooltip="Needs a pull request"
          onAddDynamicTab={addDynamicTab}
          onCloseDynamicTab={closeDynamicTab}
          badge={{ tab: 'git', count: workingFileCount }}
          tabStatus={(tab) => {
            const status = contextId ? getTabStatus(contextId, tab) : undefined
            return status === 'attention' || status === 'completed' ? status : undefined
          }}
          onTabStatusClear={(tab) => {
            if (contextId) clearTabStatus(contextId, tab)
          }}
        />
      </div>
      {isEmpty ? (
        projects.length === 0 ? (
          <EmptyState
            icon={FolderPlusIcon}
            title="Add a project to start"
            description="Pick a folder that holds a git repository. Each session gets its own branch and worktree in it."
            action={<Button onClick={() => void addProject()}>Choose a folder</Button>}
          />
        ) : (
          <EmptyState
            icon={AgentIcon}
            title="No session open"
            description="Pick a session or a pull request on the left, or start a new session with the + there."
          />
        )
      ) : null}
      {createPortal(
        <div className="absolute inset-0 flex min-h-0 flex-col">
          {agentVisible ? <QueuedMessageChip /> : null}
          {liveSessions.map((id) => (
            <SessionAgentHost key={id} sessionId={id} visible={agentVisible && id === activeSessionId} />
          ))}
        </div>,
        panelFor('agent')
      )}
      {/* Opening Review or an agent starts a paid run: never for a tab left over from the last session. */}
      {createPortal(<ReviewTerminalPanel visible={layoutReady && isVisible('review')} />, panelFor('review'))}
      {createPortal(<ReviewLoopPanel visible={isVisible('review-loop')} />, panelFor('review-loop'))}
      {createPortal(<GitPanel />, panelFor('git'))}
      {createPortal(<PRReviewPanel />, panelFor('pr'))}
      {dynamicTabs.map((tab) => {
        if (!isAgentTab(tab)) {
          return createPortal(
            <DynamicTerminalPanel key={tab} tabId={tab} visible={isVisible(tab)} ready={layoutReady} />,
            panelFor(tab)
          )
        }
        if (!activeSessionId || !layoutReady) return null
        return createPortal(
          <VisualAgentHost
            key={`${activeSessionId}:${tab}`}
            sessionId={activeSessionId}
            tabKey={tab}
            visible={isVisible(tab)}
          />,
          panelFor(tab)
        )
      })}
    </>
  )
}
