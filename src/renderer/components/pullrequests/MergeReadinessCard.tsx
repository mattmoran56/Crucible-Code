import React, { useState } from 'react'
import type { PRCheck, PullRequest } from '../../../shared/types'
import { isWebUrl } from '../../../shared/agent-browser'
import { usePRReviewStore } from '../../stores/prReviewStore'
import { useNow } from '../../hooks/useNow'
import { cn } from '../../lib/cn'
import { formatDuration } from '../../lib/time'
import { Card, Pressable, SectionLabel, Spinner, TONE_TEXT } from '../ui'
import {
  ChevronRightIcon,
  ErrorIcon,
  ExternalLinkIcon,
  MergeIcon,
  PendingIcon,
  SkippedIcon,
  SuccessIcon,
  WarningIcon,
} from '../ui/icons'
import { checkInfo, groupChecks, type CheckInfo } from './checks'
import { mergeReadiness } from './mergeReadiness'
import { openWebUrl } from './PRMarkdown'
import { ReviewersSection } from './ReviewersSection'

function CheckIcon({ info }: { info: CheckInfo }) {
  if (info.label === 'Running') return <Spinner className={TONE_TEXT[info.tone]} />
  const Icon =
    info.outcome === 'passed'
      ? SuccessIcon
      : info.outcome === 'skipped'
        ? SkippedIcon
        : info.outcome === 'running'
          ? PendingIcon
          : info.tone === 'warning'
            ? WarningIcon
            : ErrorIcon
  return <Icon size={12} className={TONE_TEXT[info.tone]} />
}

function CheckRow({ check, now }: { check: PRCheck; now: number }) {
  const info = checkInfo(check, now)
  const url = isWebUrl(check.detailsUrl) ? check.detailsUrl : null
  const content = (
    <>
      <CheckIcon info={info} />
      <span className="min-w-0 flex-1 truncate text-text">{check.name}</span>
      {info.outcome === 'passed' ? null : (
        <span className={cn('shrink-0 text-xs', TONE_TEXT[info.tone])}>{info.label}</span>
      )}
      {info.durationMs === null ? null : (
        <span className="shrink-0 text-xs tabular-nums text-text-muted">{formatDuration(info.durationMs)}</span>
      )}
    </>
  )
  const row = 'flex h-7 items-center gap-2 text-sm'
  if (!url) return <div className={row}>{content}</div>
  return (
    <Pressable
      className={cn(row, 'group -mx-1.5 px-1.5 hover:bg-hover')}
      title={`Open ${check.name} in your browser`}
      onClick={() => openWebUrl(url)}
    >
      {content}
      <ExternalLinkIcon size={12} className="text-text-muted" />
    </Pressable>
  )
}

/** Failures and what is running first; what passed is one line until asked for. */
export function ChecksSection({ checks }: { checks: PRCheck[] }) {
  const [open, setOpen] = useState(false)
  const { failed, running, passed, skipped } = groupChecks(checks)
  const now = useNow(10_000, running.length > 0)
  const quiet = [...passed, ...skipped]
  const summary = [
    passed.length > 0 && `${passed.length} passed`,
    skipped.length > 0 && `${skipped.length} skipped`,
  ]
    .filter(Boolean)
    .join(', ')

  return (
    <section aria-label="Checks" className="flex min-w-0 flex-col">
      <div className="flex h-6 items-center">
        <SectionLabel>Checks</SectionLabel>
      </div>
      {checks.length === 0 ? <p className="py-1 text-sm text-text-muted">None set up for this repository</p> : null}
      {[...failed, ...running].map((check, i) => (
        <CheckRow key={`${check.name}-${i}`} check={check} now={now} />
      ))}
      {quiet.length > 0 ? (
        <Pressable
          aria-expanded={open}
          className="group -mx-1.5 flex h-7 items-center gap-2 px-1.5 text-sm text-text hover:bg-hover"
          onClick={() => setOpen((v) => !v)}
        >
          {passed.length > 0 ? (
            <SuccessIcon size={12} className="text-success" />
          ) : (
            <SkippedIcon size={12} className="text-text-muted" />
          )}
          <span className="flex-1">{summary}</span>
          <ChevronRightIcon size={12} className={cn('text-text-muted transition-transform', open && 'rotate-90')} />
        </Pressable>
      ) : null}
      {open ? quiet.map((check, i) => <CheckRow key={`${check.name}-${i}`} check={check} now={now} />) : null}
    </section>
  )
}

/** Can this merge, and if not, who or what is it waiting for. */
export function MergeReadinessCard({ repoPath, pr }: { repoPath: string; pr: PullRequest | undefined }) {
  const { prNumber, detail, checks, mergeable, collaborators, reviewerLoading, addReviewer, removeReviewer } =
    usePRReviewStore()
  if (!detail || prNumber == null) return null

  const { ready, blockers } = mergeReadiness({ pr, detail, checks, mergeable })
  const merged = pr?.state === 'MERGED'

  return (
    <Card aria-label="Merge readiness" role="group">
      <div className="flex items-center gap-2 border-b border-border px-3 py-2 text-sm">
        <span className={cn('flex shrink-0 items-center gap-2 font-medium', merged ? 'text-merged' : ready ? 'text-success' : 'text-text')}>
          <MergeIcon />
          {merged ? 'Merged' : ready ? 'Ready to merge' : 'Not ready to merge'}
        </span>
        {blockers.length > 0 ? (
          <span className="min-w-0 truncate text-xs text-text-muted" title={blockers.map((b) => b.text).join('\n')}>
            {blockers.map((b, i) => (
              <React.Fragment key={b.text}>
                {i > 0 ? ' · ' : null}
                <span className={TONE_TEXT[b.tone]}>{b.text}</span>
              </React.Fragment>
            ))}
          </span>
        ) : null}
      </div>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(16rem,1fr))] gap-x-8 gap-y-3 px-3 py-2">
        <ReviewersSection
          detail={detail}
          collaborators={collaborators}
          busy={reviewerLoading}
          onAddReviewer={(login) => addReviewer(repoPath, prNumber, login)}
          onRemoveReviewer={(login) => removeReviewer(repoPath, prNumber, login)}
        />
        <ChecksSection checks={checks} />
      </div>
    </Card>
  )
}
