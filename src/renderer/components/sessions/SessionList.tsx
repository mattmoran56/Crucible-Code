import React, { useMemo, useState } from 'react'
import type { Project, Session } from '../../../shared/types'
import { canAssignSessionPR, sessionPullRequest } from '../../../shared/session-pr'
import { useCloudNoticeStore } from '../../stores/cloudNoticeStore'
import { useEditorStore } from '../../stores/editorStore'
import { useNotificationStore } from '../../stores/notificationStore'
import { usePRStore } from '../../stores/prStore'
import { useSchedulerStore } from '../../stores/schedulerStore'
import { useSessionStore } from '../../stores/sessionStore'
import { useSessionViewStore } from '../../stores/sessionViewStore'
import { useToastStore } from '../../stores/toastStore'
import { useNow } from '../../hooks/useNow'
import { Button, DropdownMenu, EmptyState, IconButton, SidebarSection } from '../ui'
import { MoreIcon, PlusIcon, RepoNewIcon } from '../ui/icons'
import { CreateSessionDialog } from './CreateSessionDialog'
import { CreatingSessionCard } from './CreatingSessionCard'
import { groupByPRStatus, MERGED_GROUP, mergedSessions, sortSessions } from './groupSessions'
import { ImportWorktreeDialog } from './ImportWorktreeDialog'
import { OpenBranchDialog } from './OpenBranchDialog'
import { ScheduledSessionCard } from './ScheduledSessionCard'
import { SessionCard } from './SessionCard'
import { CleanUpMergedDialog } from './SessionDialogs'
import { SessionGroup } from './SessionGroup'
import { SessionSortMenu } from './SessionSortMenu'
import { useNewSessionShortcut } from './useNewSessionShortcut'

/** The Sessions section of the sidebar: every session of the project, and every way to start one. */
export function SessionList({ project }: { project: Project }) {
  const sessions = useSessionStore((s) => s.sessions)
  const allCreating = useSessionStore((s) => s.creatingSessions)
  const activeSessionId = useSessionStore((s) => s.activeSessionId)
  const openedAsMainBranch = useSessionStore((s) => s.openedAsMainBranch)
  const pullRequests = usePRStore((s) => s.pullRequests)
  const notices = useCloudNoticeStore((s) => s.notices)
  const editorMode = useEditorStore((s) => s.editorMode)
  const currentBranch = useEditorStore((s) => s.currentBranch)
  const { sortBy, groupBy } = useSessionViewStore()
  const { getContextStatus, clearContextStatuses } = useNotificationStore()
  useNow(30_000)

  const [dialog, setDialog] = useState<'create' | 'branch' | 'import' | 'cleanUp' | null>(null)
  const closeDialog = () => setDialog(null)
  useNewSessionShortcut(() => setDialog('create'))

  const creating = allCreating.filter((c) => c.projectId === project.id)
  const sorted = useMemo(() => sortSessions(sessions, sortBy), [sessions, sortBy])
  const groups = useMemo(
    () => (groupBy === 'prStatus' ? groupByPRStatus(sorted, pullRequests) : null),
    [sorted, groupBy, pullRequests]
  )
  const cleanable = useMemo(() => mergedSessions(sorted, pullRequests), [sorted, pullRequests])

  const { setActiveSession, removeSession, renameSession, assignSessionPR, openAsMainBranch, createRepoAgent } =
    useSessionStore.getState()
  const leaveEditor = () => useEditorStore.getState().setEditorMode(false)

  // One click starts one: the button is busy until the agent is on the list.
  const [startingAgent, setStartingAgent] = useState(false)
  const startRepoAgent = async () => {
    leaveEditor()
    setStartingAgent(true)
    try {
      await createRepoAgent(project.id, project.repoPath)
    } catch (err) {
      useToastStore.getState().addToast('error', err instanceof Error ? err.message : String(err))
    } finally {
      setStartingAgent(false)
    }
  }

  const cleanUp = async () => {
    closeDialog()
    for (const { session } of cleanable) await removeSession(project.id, project.repoPath, session.id)
  }

  const renderSession = (session: Session) => (
    <SessionCard
      key={session.id}
      session={session}
      isActive={!editorMode && session.id === activeSessionId}
      isOpenedAsMain={session.id === openedAsMainBranch}
      status={getContextStatus(session.id)}
      notice={notices[session.id] ?? null}
      pr={sessionPullRequest(session, pullRequests)}
      repoBranch={currentBranch}
      onClick={() => {
        leaveEditor()
        void setActiveSession(session.id, project.repoPath)
        clearContextStatuses(session.id)
      }}
      onOpenAsMainBranch={() => openAsMainBranch(project.repoPath, session.id)}
      onDelete={(opts) => removeSession(project.id, project.repoPath, session.id, opts)}
      onRename={(name) => renameSession(project.id, project.repoPath, session.id, name)}
      {...(canAssignSessionPR(session)
        ? {
            assignablePRs: pullRequests,
            onAssignPR: (prNumber: number | null) => assignSessionPR(project.id, session.id, prNumber),
          }
        : {})}
    />
  )

  return (
    <>
      <SidebarSection
        title="Sessions"
        action={
          <>
            <SessionSortMenu />
            <DropdownMenu
              items={[
                { label: 'Open existing branch…', onClick: () => setDialog('branch') },
                { label: 'Import existing worktree…', onClick: () => setDialog('import') },
              ]}
            >
              <IconButton label="More ways to start">
                <MoreIcon />
              </IconButton>
            </DropdownMenu>
            <IconButton label="New agent (no worktree)" loading={startingAgent} onClick={startRepoAgent}>
              <RepoNewIcon size={16} />
            </IconButton>
            <IconButton label="New session" onClick={() => setDialog('create')}>
              <PlusIcon size={16} />
            </IconButton>
          </>
        }
      >
        {creating.map((c) => (
          <CreatingSessionCard
            key={c.id}
            creating={c}
            onOpen={() => {
              leaveEditor()
              useSessionStore.getState().openWhenReady(c.id)
            }}
            onDismiss={() => useSessionStore.getState().dismissCreatingSession(c.id)}
          />
        ))}
        {groups
          ? groups.map((group) => (
              <SessionGroup
                key={group.label}
                label={group.label}
                count={group.sessions.length}
                action={
                  group.label === MERGED_GROUP && cleanable.length > 0 ? (
                    <Button variant="ghost" size="sm" className="h-5 px-1.5" onClick={() => setDialog('cleanUp')}>
                      Clean up
                    </Button>
                  ) : null
                }
              >
                {group.sessions.map(renderSession)}
              </SessionGroup>
            ))
          : sorted.map(renderSession)}
        <ScheduledSessions projectId={project.id} />
        {sessions.length === 0 && creating.length === 0 ? (
          <EmptyState
            compact
            title="No sessions yet"
            description="A session is an agent working on its own branch."
            action={
              <Button size="sm" variant="secondary" onClick={() => setDialog('create')}>
                Start a session
              </Button>
            }
          />
        ) : null}
      </SidebarSection>

      <CreateSessionDialog open={dialog === 'create'} project={project} onClose={closeDialog} />
      <OpenBranchDialog open={dialog === 'branch'} project={project} onClose={closeDialog} />
      <ImportWorktreeDialog open={dialog === 'import'} project={project} onClose={closeDialog} />
      {dialog === 'cleanUp' ? <CleanUpMergedDialog items={cleanable} onClose={closeDialog} onConfirm={cleanUp} /> : null}
    </>
  )
}

function ScheduledSessions({ projectId }: { projectId: string }) {
  const { queuedSessions, cancelQueuedSession, rescheduleQueuedSession, fireQueuedSessionNow } = useSchedulerStore()
  const queued = queuedSessions
    .filter((q) => q.projectId === projectId)
    .sort((a, b) => a.scheduledFor - b.scheduledFor)
  if (queued.length === 0) return null
  return (
    <SessionGroup label="Scheduled" count={queued.length}>
      {queued.map((session) => (
        <ScheduledSessionCard
          key={session.id}
          session={session}
          onFireNow={() => fireQueuedSessionNow(session.id)}
          onCancel={() => cancelQueuedSession(session.id)}
          onReschedule={(scheduledFor) => rescheduleQueuedSession(session.id, scheduledFor)}
        />
      ))}
    </SessionGroup>
  )
}
