import React, { useEffect, useMemo, useState } from 'react'
import { useMergedSessionCleanup } from '../../hooks/useMergedSessionCleanup'
import { useMultiPanelResize } from '../../hooks/useMultiPanelResize'
import { usePullRequestPolling } from '../../hooks/usePullRequestPolling'
import { useNotificationStore } from '../../stores/notificationStore'
import { usePRDeskStore } from '../../stores/prDeskStore'
import { usePRStore } from '../../stores/prStore'
import { useProjectStore } from '../../stores/projectStore'
import { useSessionStore } from '../../stores/sessionStore'
import { editorContextIdFor } from '../editor/EditorWorkspace'
import { mergedSessions } from '../sessions/groupSessions'
import { SessionList } from '../sessions/SessionList'
import { EmptyState, ResizeHandle, Sidebar } from '../ui'
import { CodeNavItem } from './CodeNavItem'
import { SidebarPullRequests } from './SidebarPullRequests'

const HANDLE_SIZE = 1
const HEADER_SIZE = 36

/**
 * Tell the main process (which routes agents' hook events) and the
 * notification store (which counts them per project) what each context is.
 */
function useContextRegistration() {
  const { projects, activeProjectId } = useProjectStore()
  const activeProject = projects.find((p) => p.id === activeProjectId)
  const sessions = useSessionStore((s) => s.sessions)
  const pullRequests = usePRStore((s) => s.pullRequests)
  const listedRepo = usePRStore((s) => s.currentRepoPath)
  const register = useNotificationStore((s) => s.registerSessions)

  useEffect(() => {
    register(projects.map((p) => ({ id: editorContextIdFor(p.id), projectId: p.id })))
  }, [projects, register])

  useEffect(() => {
    for (const s of sessions) {
      window.api.notification.registerSession(s.id, s.name, s.projectId, s.worktreePath, 'session')
    }
    register(sessions)
  }, [sessions, register])

  useEffect(() => {
    // Right after switching project the list is still the previous one's.
    if (!activeProject || listedRepo !== activeProject.repoPath) return
    const contextId = (n: number) => `__pr__:${n}`
    for (const pr of pullRequests) {
      window.api.notification.registerSession(
        contextId(pr.number),
        `PR #${pr.number} — ${pr.title}`,
        activeProject.id,
        activeProject.repoPath,
        'pr'
      )
    }
    register(pullRequests.map((pr) => ({ id: contextId(pr.number), projectId: activeProject.id })))
  }, [pullRequests, listedRepo, activeProject?.id, activeProject?.repoPath, register])
}

export function SessionSidebar() {
  const project = useProjectStore((s) => s.projects.find((p) => p.id === s.activeProjectId))
  const sessions = useSessionStore((s) => s.sessions)
  const pullRequests = usePRStore((s) => s.pullRequests)
  // While the PR list is the full-width bar at the bottom, Sessions has the sidebar to itself.
  const prDeskOpen = usePRDeskStore((s) => s.open)
  const [prCollapsed, setPRCollapsed] = useState(false)

  useEffect(() => {
    if (project) void useSessionStore.getState().loadSessions(project.id)
  }, [project?.id])

  useContextRegistration()
  const { refresh, refreshing } = usePullRequestPolling(project)

  const merged = useMemo(
    () => mergedSessions(sessions, pullRequests).map(({ session }) => session),
    [sessions, pullRequests]
  )
  useMergedSessionCleanup(project, merged)

  // A callback ref, so measuring starts when the first project appears.
  const [panels, setPanels] = useState<HTMLDivElement | null>(null)
  const [height, setHeight] = useState(0)
  useEffect(() => {
    if (!panels) return
    const observer = new ResizeObserver(([entry]) => setHeight(entry.contentRect.height))
    observer.observe(panels)
    return () => observer.disconnect()
  }, [panels])

  const collapsedPanels = useMemo(() => [false, prCollapsed], [prCollapsed])
  const { sizes, onHandleMouseDown } = useMultiPanelResize({
    containerSize: Math.max(0, height - HANDLE_SIZE),
    minSizes: [60, 60],
    initialRatios: [0.7, 0.3],
    collapsedPanels,
    collapsedSize: HEADER_SIZE,
  })

  if (!project) {
    return (
      <Sidebar>
        <EmptyState title="Add a project to get started" />
      </Sidebar>
    )
  }

  return (
    <Sidebar>
      <CodeNavItem project={project} />
      <div ref={setPanels} className="flex min-h-0 flex-1 flex-col">
        <div
          className={prDeskOpen ? 'min-h-0 flex-1' : 'min-h-0 shrink-0'}
          style={prDeskOpen ? undefined : { height: sizes[0] }}
        >
          <SessionList project={project} />
        </div>
        {prDeskOpen ? null : (
          <>
            <ResizeHandle direction="vertical" onMouseDown={onHandleMouseDown(0)} />
            <div className="min-h-0 shrink-0" style={{ height: sizes[1] }}>
              <SidebarPullRequests
                project={project}
                collapsed={prCollapsed}
                onToggle={() => setPRCollapsed((c) => !c)}
                refreshing={refreshing}
                onRefresh={refresh}
              />
            </div>
          </>
        )}
      </div>
    </Sidebar>
  )
}
