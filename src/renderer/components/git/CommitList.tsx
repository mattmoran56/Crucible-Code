import React, { useMemo } from 'react'
import { useGitStore, WORKING_CHANGES_HASH } from '../../stores/gitStore'
import { cn } from '../../lib/cn'
import { absoluteTime, relativeTime } from '../../lib/time'
import { CountBadge, ListBox, ListItem, PanelHeader } from '../ui'
import { ArrowUpIcon } from '../ui/icons'

export function CommitList({ repoPath }: { repoPath: string }) {
  const { commits, selectedCommitHash, selectCommit, loading, workingFiles, commitStatuses } = useGitStore()
  const unpushed = useMemo(() => new Set(commitStatuses.unpushedHashes), [commitStatuses])
  const ownCommits = useMemo(() => new Set(commitStatuses.newBranchHashes), [commitStatuses])
  const select = (hash: string) => void selectCommit(repoPath, hash)

  return (
    <>
      <PanelHeader title="Commits" meta={unpushed.size > 0 ? `${unpushed.size} unpushed` : undefined} />
      <ListBox
        label="Commits"
        className="min-h-0 flex-1 overflow-y-auto"
        onSelect={(index) => select(index === 0 ? WORKING_CHANGES_HASH : commits[index - 1].hash)}
      >
        <ListItem
          key={WORKING_CHANGES_HASH}
          selected={selectedCommitHash === WORKING_CHANGES_HASH}
          onClick={() => select(WORKING_CHANGES_HASH)}
          className="flex h-9 items-center gap-2 border-b border-border px-3 text-sm"
        >
          {workingFiles.length > 0 ? (
            <>
              <span className="truncate font-medium">Uncommitted changes</span>
              <CountBadge count={workingFiles.length} className="ml-auto" />
            </>
          ) : (
            <span className="truncate text-text-muted">No uncommitted changes</span>
          )}
        </ListItem>
        {commits.map((commit) => {
          // Once the branch has commits of its own, the ones it started from step back.
          const inherited = ownCommits.size > 0 && !ownCommits.has(commit.hash)
          return (
            <ListItem
              key={commit.hash}
              selected={commit.hash === selectedCommitHash}
              onClick={() => select(commit.hash)}
              title={inherited ? `${commit.message}\n\nAlready on the base branch` : commit.message}
              className="px-3 py-1.5 text-sm"
            >
              <div className="flex items-center gap-2">
                <span className={cn('min-w-0 flex-1 truncate', inherited && 'text-text-muted')}>{commit.message}</span>
                {unpushed.has(commit.hash) ? (
                  <ArrowUpIcon size={12} className="text-text-muted" aria-label="Not pushed" />
                ) : null}
                <span title={absoluteTime(commit.date)} className="shrink-0 text-xs tabular-nums text-text-muted">
                  {relativeTime(commit.date)}
                </span>
              </div>
              <div className="flex items-baseline gap-2 text-xs text-text-muted">
                <span className="font-mono">{commit.hash.slice(0, 7)}</span>
                <span className="truncate">{commit.author}</span>
              </div>
            </ListItem>
          )
        })}
      </ListBox>
      {commits.length === 0 ? (
        <p className="px-3 py-1.5 text-sm text-text-muted">{loading ? 'Loading commits...' : 'No commits yet'}</p>
      ) : null}
    </>
  )
}
