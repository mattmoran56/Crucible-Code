import React, { useMemo, useState } from 'react'
import type { PullRequest } from '../../../shared/types'
import { usePRReviewStore } from '../../stores/prReviewStore'
import { usePRStore } from '../../stores/prStore'
import { cn } from '../../lib/cn'
import { DiffStat } from '../files'
import { Badge, Button, Pressable, TONE_TEXT } from '../ui'
import { ArrowRightIcon, CommentIcon, MergeIcon } from '../ui/icons'
import { checksStatus } from './checks'
import { CIIndicator } from './CIIndicator'
import { mergeReadiness } from './mergeReadiness'
import { MergeDialog, ReviewDialog } from './PRActionDialogs'
import { prStateInfo } from './PRStateIcon'
import { reviewWord } from './reviewSummary'

type OpenDialog = 'APPROVE' | 'REQUEST_CHANGES' | 'merge' | null

/** What the pull request is and what stands between it and being merged, over every inner tab. */
export function PRHeader({
  repoPath,
  prNumber,
  pr,
}: {
  repoPath: string
  prNumber: number
  pr: PullRequest | undefined
}) {
  const { files, detail, checks, mergeable, reviewThreads, setActiveTab, setCommentFilter } = usePRReviewStore()
  const me = usePRStore((s) => s.currentUser)
  const [dialog, setDialog] = useState<OpenDialog>(null)
  const close = () => setDialog(null)

  const readiness = useMemo(
    () => mergeReadiness({ pr, detail, checks, mergeable }),
    [pr, detail, checks, mergeable]
  )
  const state = pr ? prStateInfo(pr) : null
  const title = detail?.title ?? pr?.title
  const head = detail?.headRefName ?? pr?.headRefName
  const base = detail?.baseRefName ?? pr?.baseRefName
  const review = detail ? reviewWord(detail, me) : null
  const unresolved = reviewThreads.filter((t) => !t.isResolved).length
  const open = pr?.state !== 'MERGED'
  // GitHub doesn't let you review your own pull request.
  const canReview = open && (detail?.author ?? pr?.author) !== me
  const why = readiness.blockers.map((b) => b.text).join(', ')

  return (
    <section aria-label={`Pull request #${prNumber}`} className="flex shrink-0 flex-col gap-1 border-b border-border bg-bg-secondary px-3 py-2">
      <div className="flex min-h-6 items-center gap-2">
        {state ? (
          <Badge tone={state.tone} icon={state.Icon}>
            {state.label}
          </Badge>
        ) : null}
        <h2 className="min-w-0 truncate text-base font-semibold text-text" title={title}>
          {title}
        </h2>
        <span className="shrink-0 text-base text-text-muted">#{prNumber}</span>
        {open ? (
          <div className="ml-auto flex shrink-0 items-center gap-2 pl-2">
            {canReview ? (
              <>
                <Button variant="secondary" size="sm" onClick={() => setDialog('REQUEST_CHANGES')}>
                  Request changes
                </Button>
                <Button
                  variant={readiness.ready ? 'secondary' : 'primary'}
                  size="sm"
                  onClick={() => setDialog('APPROVE')}
                >
                  Approve
                </Button>
              </>
            ) : null}
            <Button
              variant={readiness.ready ? 'primary' : 'secondary'}
              size="sm"
              icon={MergeIcon}
              disabled={!readiness.canMerge}
              title={why ? `Not ready to merge: ${why}` : undefined}
              onClick={() => setDialog('merge')}
            >
              Merge
            </Button>
          </div>
        ) : null}
      </div>

      <div className="flex min-h-4 items-center gap-3 text-xs text-text-muted">
        {head ? (
          <span className="flex min-w-0 items-center gap-1 font-mono" title={`${head} → ${base}`}>
            <span className="truncate">{head}</span>
            <ArrowRightIcon size={12} />
            <span className="shrink-0">{base}</span>
          </span>
        ) : null}
        <CIIndicator status={checksStatus(checks)} showLabel />
        {review ? (
          <span className={cn('shrink-0', TONE_TEXT[review.tone])} title={review.who}>
            {review.text}
          </span>
        ) : null}
        {open && mergeable !== 'MERGEABLE' && detail ? (
          <span className={cn('shrink-0', mergeable === 'CONFLICTING' && 'text-danger')}>
            {mergeable === 'CONFLICTING' ? `Conflicts with ${base}` : 'Checking for conflicts'}
          </span>
        ) : null}
        {unresolved > 0 ? (
          <Pressable
            className="flex shrink-0 items-center gap-1 text-warning hover:underline"
            title="Show the files with unresolved comments"
            onClick={() => {
              setCommentFilter('unresolved')
              setActiveTab('files')
            }}
          >
            <CommentIcon size={12} />
            {unresolved} unresolved
          </Pressable>
        ) : null}
        <DiffStat
          additions={files.reduce((n, f) => n + f.additions, 0)}
          deletions={files.reduce((n, f) => n + f.deletions, 0)}
        />
      </div>

      {dialog === 'merge' ? (
        <MergeDialog
          repoPath={repoPath}
          prNumber={prNumber}
          baseBranch={base}
          readiness={readiness}
          onClose={close}
        />
      ) : dialog ? (
        <ReviewDialog event={dialog} repoPath={repoPath} prNumber={prNumber} onClose={close} />
      ) : null}
    </section>
  )
}
