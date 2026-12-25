import React from 'react'
import type { CIStatus } from '../../../shared/types'
import { cn } from '../../lib/cn'
import { Spinner, TONE_TEXT, type Tone } from '../ui'
import { ErrorIcon, SuccessIcon } from '../ui/icons'

const STATUS: Record<Exclude<CIStatus, 'none'>, { label: string; tone: Tone }> = {
  success: { label: 'CI passed', tone: 'success' },
  failure: { label: 'CI failed', tone: 'danger' },
  pending: { label: 'CI running', tone: 'accent' },
}

/** Whether a pull request's checks passed. Draws nothing when it has none. */
export function CIIndicator({
  status,
  showLabel = false,
  className,
}: {
  status: CIStatus
  /** Write the words after the icon. */
  showLabel?: boolean
  className?: string
}) {
  if (status === 'none') return null
  const { label, tone } = STATUS[status]
  return (
    <span
      role={showLabel ? undefined : 'img'}
      aria-label={showLabel ? undefined : label}
      title={showLabel ? undefined : label}
      className={cn('inline-flex shrink-0 items-center gap-1', TONE_TEXT[tone], className)}
    >
      {status === 'success' ? <SuccessIcon size={12} /> : status === 'failure' ? <ErrorIcon size={12} /> : <Spinner size={10} />}
      {showLabel ? label : null}
    </span>
  )
}
