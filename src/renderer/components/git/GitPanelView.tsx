import React, { useEffect, useState } from 'react'
import type { PullRequest } from '../../../shared/types'
import { useGitStore, WORKING_CHANGES_HASH } from '../../stores/gitStore'
import { useToastStore } from '../../stores/toastStore'
import { getSavedBranchForSession, usePRPreviewStore } from '../../stores/prPreviewStore'
import { useResizable } from '../../hooks/useResizable'
import { CIIndicator } from '../pullrequests/CIIndicator'
import { PRStateIcon } from '../pullrequests/PRStateIcon'
import { Button, CountBadge, EmptyState, IconButton, ResizeHandle } from '../ui'
import { CloseIcon, CompareIcon, MergeIcon, PullRequestNewIcon, SuccessIcon, UploadIcon, WorktreeIcon } from '../ui/icons'
import { BranchPicker } from './BranchPicker'
import { ChangedFiles } from './ChangedFiles'
import { CommitList } from './CommitList'
import { DiffViewer } from './DiffViewer'
import { MergeDialog } from './MergeDialog'
import { PRPreviewPanel } from './PRPreviewPanel'

const POLL_INTERVAL = 3_000

export interface GitPanelViewProps {
  /** The repository or worktree. */
  repoPath: string
  /** Offered near the top of the compare picker. */
  baseBranch?: string
  /** Remembers which branch this session is compared with. */
  sessionId?: string
  /** The pull request already open for this branch. */
  pullRequest?: PullRequest
  onOpenPullRequest?: () => void
  /** Whether this is the tab in front; polling pauses when it isn't. */
  visible: boolean
}

export function GitPanelView(props: GitPanelViewProps) {
  if (!props.repoPath) {
    return <EmptyState icon={WorktreeIcon} title="No worktree" description="This has no files on this computer to show." />
  }
  return <Worktree {...props} />
}

function Worktree({ repoPath, baseBranch, sessionId, pullRequest, onOpenPullRequest, visible }: GitPanelViewProps) {
  const comparing = usePRPreviewStore((s) => s.active)

  // Once even when out of sight: the tab shows how many changes there are.
  useEffect(() => {
    const { open, loadWorkingFiles } = useGitStore.getState()
    open(repoPath)
    loadWorkingFiles(repoPath).catch(() => {})
  }, [repoPath])

  useEffect(() => {
    const { activate, deactivate } = usePRPreviewStore.getState()
    const branch = sessionId ? getSavedBranchForSession(sessionId) : null
    if (branch) void activate(repoPath, branch, sessionId)
    else deactivate()
  }, [sessionId, repoPath])

  // The store is shared by every mounted panel, so only the one in front loads into it.
  useEffect(() => {
    if (!visible) return
    const refresh = () => void useGitStore.getState().refresh(repoPath)
    refresh()
    const id = setInterval(() => {
      if (!document.hidden) refresh()
    }, POLL_INTERVAL)
    return () => clearInterval(id)
  }, [repoPath, visible])

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <Toolbar
        repoPath={repoPath}
        baseBranch={baseBranch}
        sessionId={sessionId}
        pullRequest={pullRequest}
        onOpenPullRequest={onOpenPullRequest}
      />
      {comparing ? <PRPreviewPanel repoPath={repoPath} visible={visible} /> : <History repoPath={repoPath} />}
    </div>
  )
}

/** Commits, the files of one, and the diff of a file. */
function History({ repoPath }: { repoPath: string }) {
  const commitCol = useResizable({ direction: 'horizontal', initialSize: 280, minSize: 160, maxSize: 500 })
  const filesCol = useResizable({ direction: 'horizontal', initialSize: 260, minSize: 160, maxSize: 400 })
  const clean = useGitStore((s) => s.selectedCommitHash === WORKING_CHANGES_HASH && s.workingFiles.length === 0)

  return (
    <div className="flex min-h-0 min-w-0 flex-1">
      <div style={{ width: commitCol.size }} className="flex min-h-0 min-w-36 flex-col">
        <CommitList repoPath={repoPath} />
      </div>
      <ResizeHandle direction="horizontal" onMouseDown={commitCol.onMouseDown} />
      {clean ? (
        <EmptyState
          icon={SuccessIcon}
          title="Nothing to commit"
          description="Every change in this worktree is committed. Pick a commit to see what it changed."
        />
      ) : (
        <>
          <div style={{ width: filesCol.size }} className="flex min-h-0 min-w-36 flex-col">
            <ChangedFiles repoPath={repoPath} />
          </div>
          <ResizeHandle direction="horizontal" onMouseDown={filesCol.onMouseDown} />
          <div className="flex min-h-0 min-w-80 flex-1 flex-col">
            <DiffViewer repoPath={repoPath} />
          </div>
        </>
      )}
    </div>
  )
}

function Toolbar({
  repoPath,
  baseBranch,
  sessionId,
  pullRequest,
  onOpenPullRequest,
}: Omit<GitPanelViewProps, 'visible'>) {
  const unpushed = useGitStore((s) => s.commitStatuses.unpushedHashes.length)
  const compareBranch = usePRPreviewStore((s) => s.baseBranch)
  const [busy, setBusy] = useState<'push' | 'pr' | null>(null)
  const [merging, setMerging] = useState(false)

  const run = async (what: 'push' | 'pr', action: () => Promise<void>, done?: string) => {
    const { addToast } = useToastStore.getState()
    setBusy(what)
    try {
      await action()
      if (done) addToast('success', done)
      void useGitStore.getState().loadCommitStatuses(repoPath)
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(null)
    }
  }

  return (
    <div
      role="toolbar"
      aria-label="Worktree"
      className="flex h-9 shrink-0 items-center gap-1 border-b border-border bg-bg-secondary px-2"
    >
      <Button
        variant={unpushed > 0 ? 'secondary' : 'ghost'}
        size="sm"
        icon={UploadIcon}
        loading={busy === 'push'}
        onClick={() => void run('push', () => window.api.git.push(repoPath), 'Pushed to remote')}
      >
        Push
        <CountBadge count={unpushed} label={`${unpushed} unpushed`} />
      </Button>
      {pullRequest ? (
        <Button variant="ghost" size="sm" title={pullRequest.title} onClick={onOpenPullRequest}>
          <PRStateIcon pr={pullRequest} size={12} />
          PR #{pullRequest.number}
          <CIIndicator status={pullRequest.ciStatus} />
        </Button>
      ) : (
        <Button
          variant="ghost"
          size="sm"
          icon={PullRequestNewIcon}
          loading={busy === 'pr'}
          onClick={() => void run('pr', () => window.api.git.openPR(repoPath))}
        >
          Create PR
        </Button>
      )}
      <span className="ml-auto flex items-center gap-1">
        <Button variant="ghost" size="sm" icon={MergeIcon} onClick={() => setMerging(true)}>
          Merge in
        </Button>
        <BranchPicker
          repoPath={repoPath}
          value={compareBranch}
          baseBranch={baseBranch}
          onSelect={(branch) => void usePRPreviewStore.getState().activate(repoPath, branch, sessionId)}
          button={{
            variant: 'ghost',
            size: 'sm',
            icon: CompareIcon,
            className: compareBranch ? 'bg-accent-subtle text-accent' : undefined,
          }}
        >
          <span className="max-w-48 truncate">{compareBranch ? `Compared with ${compareBranch}` : 'Compare'}</span>
        </BranchPicker>
        {compareBranch ? (
          <IconButton label="Stop comparing" onClick={() => usePRPreviewStore.getState().deactivate(sessionId)}>
            <CloseIcon />
          </IconButton>
        ) : null}
      </span>
      {merging ? <MergeDialog repoPath={repoPath} onClose={() => setMerging(false)} /> : null}
    </div>
  )
}
