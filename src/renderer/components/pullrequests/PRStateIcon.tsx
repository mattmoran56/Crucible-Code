import React from 'react'
import type { PullRequest } from '../../../shared/types'
import { cn } from '../../lib/cn'
import { TONE_TEXT, type Tone } from '../ui'
import {
  MergeIcon,
  PullRequestClosedIcon,
  PullRequestDraftIcon,
  PullRequestIcon,
  type IconComponent,
} from '../ui/icons'

export interface PRStateInfo {
  label: 'Open' | 'Draft' | 'Merged' | 'Closed'
  tone: Tone
  Icon: IconComponent
}

interface PRStateInput {
  state?: PullRequest['state'] | 'CLOSED'
  isDraft: boolean
}

export function prStateInfo({ state = 'OPEN', isDraft }: PRStateInput): PRStateInfo {
  if (state === 'MERGED') return { label: 'Merged', tone: 'merged', Icon: MergeIcon }
  if (state === 'CLOSED') return { label: 'Closed', tone: 'danger', Icon: PullRequestClosedIcon }
  if (isDraft) return { label: 'Draft', tone: 'neutral', Icon: PullRequestDraftIcon }
  return { label: 'Open', tone: 'success', Icon: PullRequestIcon }
}

/** Open, draft, merged or closed: the one mark that stands for a pull request. */
export function PRStateIcon({
  pr,
  size = 14,
  className,
}: {
  pr: PRStateInput
  size?: number
  className?: string
}) {
  const { label, tone, Icon } = prStateInfo(pr)
  return (
    <span role="img" aria-label={label} title={label} className={cn('inline-flex shrink-0', TONE_TEXT[tone], className)}>
      <Icon size={size} />
    </span>
  )
}
