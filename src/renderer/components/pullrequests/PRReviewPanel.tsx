import React, { useEffect } from 'react'
import { usePRReviewStore, type PRTab } from '../../stores/prReviewStore'
import { useSessionStore } from '../../stores/sessionStore'
import { Banner, Button, CountBadge, EmptyState, Spinner, Tab, Tabs } from '../ui'
import { ErrorIcon, PullRequestIcon } from '../ui/icons'
import { PRCommitsTab } from './PRCommitsTab'
import { PRConversationTab } from './PRConversationTab'
import { PRFilesTab } from './PRFilesTab'
import { PRHeader } from './PRHeader'
import { useActivePR } from './useActivePR'

/** The PR tab: one pull request's conversation, files and commits. */
export function PRReviewPanel() {
  const { project, prNumber, pr } = useActivePR()
  const didStash = useSessionStore((s) => s.didStash)
  const { loading, loadError, detail, files, commits, activeTab, setActiveTab, loadPR } = usePRReviewStore()
  const projectId = project?.id
  const repoPath = project?.repoPath

  useEffect(() => {
    if (prNumber != null && repoPath) void loadPR(repoPath, prNumber, projectId)
  }, [prNumber, projectId, repoPath, loadPR])

  if (prNumber == null || !repoPath) {
    return (
      <EmptyState
        icon={PullRequestIcon}
        title="No pull request open"
        description="Pick one from the sidebar to review it here."
      />
    )
  }

  // A refresh keeps what is on screen; only the first load has nothing to show.
  if (loading && !detail) {
    return (
      <div className="flex flex-1 items-center justify-center gap-2 text-sm text-text-muted" role="status">
        <Spinner />
        Loading #{prNumber}
      </div>
    )
  }

  if (loadError) {
    return (
      <EmptyState
        icon={ErrorIcon}
        title={`Couldn’t load #${prNumber}`}
        description={loadError}
        action={
          <Button variant="secondary" onClick={() => void loadPR(repoPath, prNumber, projectId)}>
            Try again
          </Button>
        }
      />
    )
  }

  const tab = (id: PRTab, label: string, count?: number) => (
    <Tab
      active={activeTab === id}
      aria-label={count === undefined ? undefined : `${label} (${count})`}
      trailing={count === undefined ? undefined : <CountBadge count={count} />}
      onClick={() => setActiveTab(id)}
    >
      {label}
    </Tab>
  )

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <PRHeader repoPath={repoPath} prNumber={prNumber} pr={pr} />
      {didStash ? (
        <Banner tone="warning" edge>
          Your uncommitted changes were stashed. Run <code className="font-mono">git stash pop</code> to get them back.
        </Banner>
      ) : null}
      <Tabs label="Pull request" className="shrink-0 border-b border-border bg-bg-secondary px-1">
        {tab('conversation', 'Conversation')}
        {tab('files', 'Files', files.length)}
        {tab('commits', 'Commits', commits.length)}
      </Tabs>
      {activeTab === 'conversation' ? (
        <PRConversationTab />
      ) : activeTab === 'files' ? (
        <PRFilesTab />
      ) : (
        <PRCommitsTab />
      )}
    </div>
  )
}
