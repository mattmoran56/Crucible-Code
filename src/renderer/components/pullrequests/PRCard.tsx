import React from 'react'
import type { PullRequest } from '../../../shared/types'
import { DEFAULT_PR_LIST_DISPLAY, type PRListDisplay } from '../../../shared/prDisplay'
import { isDefaultBranch, usePRStore } from '../../stores/prStore'
import { cn } from '../../lib/cn'
import { absoluteTime, relativeTime } from '../../lib/time'
import { Avatar, Badge, Pressable, TONE_TEXT } from '../ui'
import { BellIcon, CommentIcon } from '../ui/icons'
import { CIIndicator } from './CIIndicator'
import { PRLabelChip } from './PRLabelChip'
import { PRStateIcon } from './PRStateIcon'
import { awaitingReview, reviewWord } from './reviewSummary'

interface Props {
  pr: PullRequest
  isNew: boolean
  isActive: boolean
  needsAttention?: boolean
  display?: PRListDisplay
  onClick: () => void
}

const MAX_PEOPLE = 5

function People({ label, logins }: { label: string; logins: string[] }) {
  if (logins.length === 0) return null
  return (
    <span className="flex items-center gap-1" title={`${label}: ${logins.join(', ')}`}>
      {label}
      {logins.slice(0, MAX_PEOPLE).map((login) => (
        <Avatar key={login} login={login} size={16} />
      ))}
      {logins.length > MAX_PEOPLE ? `+${logins.length - MAX_PEOPLE}` : null}
    </span>
  )
}

/** A pull request in the sidebar. `display` says which facts the user wants. */
export function PRCard({
  pr,
  isNew,
  isActive,
  needsAttention,
  display = DEFAULT_PR_LIST_DISPLAY,
  onClick,
}: Props) {
  const { fields, labelFilter } = display
  const me = usePRStore((s) => s.currentUser)
  const defaultBranch = usePRStore((s) => s.defaultBranch)

  const unseen = fields.unseen && isNew
  const labels = !fields.labels
    ? []
    : labelFilter.mode === 'all'
      ? pr.labels
      : pr.labels.filter((l) => labelFilter.names.includes(l.name))
  const requested = fields.requestedReviewers ? awaitingReview(pr) : []
  const assignees = fields.assignees ? pr.assignees : []
  const review = fields.reviewerStates ? reviewWord(pr, me) : null
  const facts = [
    fields.number && `#${pr.number}`,
    fields.author && pr.author,
    fields.updatedAt && relativeTime(pr.updatedAt),
    fields.branches && !isDefaultBranch(pr.baseRefName, defaultBranch) && `into ${pr.baseRefName}`,
  ].filter(Boolean)

  return (
    <Pressable
      onClick={onClick}
      aria-current={isActive || undefined}
      data-unseen={unseen || undefined}
      title={`${pr.title}\n${pr.headRefName} → ${pr.baseRefName}\nUpdated ${absoluteTime(pr.updatedAt)}`}
      className={cn(
        'flex w-full items-start gap-2 rounded-md px-2 py-1.5 text-sm',
        isActive ? 'bg-accent-subtle' : 'hover:bg-hover'
      )}
    >
      {fields.state ? <PRStateIcon pr={pr} className="mt-0.5" /> : null}
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="flex items-center gap-2">
          <span className={cn('min-w-0 flex-1 truncate text-text', unseen && 'font-semibold')}>
            {pr.title}
            {unseen ? <span className="sr-only"> (new)</span> : null}
          </span>
          {fields.ci ? <CIIndicator status={pr.ciStatus} /> : null}
        </span>

        <span className="flex min-h-4 items-center gap-2 text-xs text-text-muted empty:hidden">
          {facts.length > 0 ? <span className="min-w-0 flex-1 truncate">{facts.join(' · ')}</span> : null}
          {fields.attention && needsAttention ? (
            <Badge tone="warning" icon={BellIcon} role="img" aria-label="Agent waiting for attention" title="Agent waiting for attention">
              Needs you
            </Badge>
          ) : review?.short ? (
            <span className={cn('shrink-0', TONE_TEXT[review.tone])} title={review.who}>
              {review.short}
            </span>
          ) : null}
          {fields.commentsCount && pr.commentsCount > 0 ? (
            <span className="flex shrink-0 items-center gap-0.5 tabular-nums" title={`${pr.commentsCount} comments`}>
              <CommentIcon size={12} />
              {pr.commentsCount}
            </span>
          ) : null}
        </span>

        {requested.length + assignees.length > 0 ? (
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-text-muted">
            <People label="Reviewers" logins={requested} />
            <People label="Assigned" logins={assignees} />
          </span>
        ) : null}

        {labels.length > 0 ? (
          <span className="flex flex-wrap gap-1">
            {labels.map((l) => (
              <PRLabelChip key={l.name} label={l} />
            ))}
          </span>
        ) : null}
      </span>
    </Pressable>
  )
}
