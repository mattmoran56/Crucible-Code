import { useEffect } from 'react'
import { useProjectStore } from '../stores/projectStore'
import { useSessionStore } from '../stores/sessionStore'

/**
 * Keeps this window in step with the others: a tab can be dragged in or out,
 * and another window can add projects or save sessions of one shown here. Also
 * names the window after its project, to tell windows apart in the Window
 * menu, Mission Control and the Dock.
 */
export function useWindowSync(): void {
  useEffect(() => {
    const api = window.api.windows
    if (!api) return
    const offLayout = api.onLayoutChanged((layout) => useProjectStore.getState().applyWindowLayout(layout))
    const offProjects = api.onProjectsChanged(() => void useProjectStore.getState().loadProjects())
    const offSessions = api.onSessionsChanged((projectId) => {
      const { currentProjectId, loadSessions } = useSessionStore.getState()
      if (currentProjectId === projectId) void loadSessions(projectId)
    })
    return () => {
      offLayout()
      offProjects()
      offSessions()
    }
  }, [])

  const projectName = useProjectStore((s) => s.projects.find((p) => p.id === s.activeProjectId)?.name)
  useEffect(() => {
    document.title = projectName ? `${projectName} — Crucible Code` : 'Crucible Code'
  }, [projectName])
}
