import React from 'react'
import { sessionPullRequest } from '../../../shared/session-pr'
import { usePRStore } from '../../stores/prStore'
import { useSessionStore } from '../../stores/sessionStore'
import { useWorkspaceLayoutStore } from '../../stores/workspaceLayoutStore'
import { EmptyState } from '../ui'
import { WorktreeIcon } from '../ui/icons'
import { GitPanelView } from './GitPanelView'

function openPRTab() {
  const { columns, setActiveTab } = useWorkspaceLayoutStore.getState()
  const column = columns.find((c) => c.tabs.includes('pr'))
  if (column) setActiveTab(column.id, 'pr')
}

export function GitPanel() {
  const { activeSessionId, sessions } = useSessionStore()
  const pullRequests = usePRStore((s) => s.pullRequests)
  const session = sessions.find((s) => s.id === activeSessionId)
  const visible = useWorkspaceLayoutStore((s) => s.columns.some((c) => c.activeTab === 'git'))

  if (!session) {
    return (
      <EmptyState icon={WorktreeIcon} title="No session open" description="Pick a session to see its commits and changes." />
    )
  }

  return (
    <GitPanelView
      repoPath={session.worktreePath}
      baseBranch={session.baseBranch}
      sessionId={session.id}
      pullRequest={sessionPullRequest(session, pullRequests)}
      onOpenPullRequest={openPRTab}
      visible={visible}
    />
  )
}
