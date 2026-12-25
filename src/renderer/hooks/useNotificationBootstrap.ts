import { useEffect } from 'react'
import type { HookType } from '../../shared/types'
import { relayCloudWebNotification } from '../lib/cloudNotifications'
import { useEditorStore } from '../stores/editorStore'
import { useNotificationStore } from '../stores/notificationStore'
import { useProjectStore } from '../stores/projectStore'
import { usePRStore } from '../stores/prStore'
import { useSessionStore } from '../stores/sessionStore'
import { useTerminalStore } from '../stores/terminalStore'
import { useWorkspaceLayoutStore, type WorkspaceTab } from '../stores/workspaceLayoutStore'

/** Bring forward the tab a notification is about, once its context is on screen. */
function focusTab(contextId: string, tab: WorkspaceTab): void {
  setTimeout(() => {
    const { columns, setActiveTab } = useWorkspaceLayoutStore.getState()
    const column = columns.find((c) => c.tabs.includes(tab))
    if (column) setActiveTab(column.id, tab)
    useNotificationStore.getState().clearContextStatuses(contextId)
  }, 0)
}

/** Open what a clicked OS notification came from: the Code editor, a pull request or a session. */
async function openContext(contextId: string, tab: WorkspaceTab): Promise<void> {
  const { projects, activeProjectId, setActiveProject } = useProjectStore.getState()
  const { setEditorMode } = useEditorStore.getState()

  if (contextId.startsWith('code-editor:')) {
    const projectId = contextId.slice('code-editor:'.length)
    if (projects.some((p) => p.id === projectId)) setActiveProject(projectId)
    setEditorMode(true)
    focusTab(contextId, tab)
    return
  }

  const { sessions, setActiveSession, openPR } = useSessionStore.getState()
  if (contextId.startsWith('__pr__:')) {
    const prNumber = Number(contextId.slice('__pr__:'.length))
    const pr = usePRStore.getState().pullRequests.find((p) => p.number === prNumber)
    const project = projects.find((p) => p.id === activeProjectId)
    if (!pr || !project) return
    setEditorMode(false)
    await openPR(project.repoPath, pr)
    focusTab(contextId, tab)
    return
  }

  const session = sessions.find((s) => s.id === contextId)
  const project = projects.find((p) => p.id === session?.projectId)
  if (!session || !project) return
  setActiveProject(project.id)
  setEditorMode(false)
  void setActiveSession(session.id, project.repoPath)
  focusTab(contextId, tab)
}

/** Agent status and OS notifications: who they belong to, and what clicking one opens. */
export function useNotificationBootstrap(): void {
  const projects = useProjectStore((s) => s.projects)
  const activeSessionId = useSessionStore((s) => s.activeSessionId)

  // Sessions of every project count towards the badges on the project tabs.
  useEffect(() => {
    if (projects.length === 0) return
    void Promise.all(projects.map((p) => window.api.session.list(p.id))).then((lists) => {
      const sessions = lists.flat()
      useNotificationStore.getState().registerSessions(sessions)
      for (const s of sessions) {
        void window.api.notification.registerSession(s.id, s.name, s.projectId, s.worktreePath, 'session')
      }
      // Terminals that were running before a crash or restart.
      void useTerminalStore
        .getState()
        .recoverTerminals(sessions.map((s) => ({ id: s.id, name: s.name, worktreePath: s.worktreePath })))
    })
  }, [projects])

  useEffect(() => {
    const { notification } = window.api
    const offStatus = notification.onSessionStatus((contextId, tabId, hook) =>
      useNotificationStore.getState().handleHookEvent(contextId, tabId, hook as HookType)
    )
    const offFocus = notification.onFocusRequest(
      (contextId, tabId) => void openContext(contextId, tabId as WorkspaceTab)
    )
    // A cloud session's claude.ai page raised a web notification: replay it on its session.
    const offCloud = notification.onCloudWebNotification((event) => {
      void relayCloudWebNotification(event).catch((err) => console.warn('[cloud-notify]', err))
    })
    return () => {
      offStatus()
      offFocus()
      offCloud()
    }
  }, [])

  // Opening a session marks it as seen. Only on the switch, not as events
  // arrive, and a running agent stays marked as running.
  useEffect(() => {
    if (!activeSessionId) return
    const { getContextStatus, clearContextStatuses } = useNotificationStore.getState()
    const status = getContextStatus(activeSessionId)
    if (status === 'attention' || status === 'completed') clearContextStatuses(activeSessionId)
  }, [activeSessionId])
}
