import React from 'react'
import { cn } from '../../lib/cn'
import { TONE_TEXT } from '../ui'
import { fileStatusInfo, splitPath } from './fileStatus'

/** A, M, D or R. The word is the tooltip and the accessible name. */
export function FileStatusBadge({ status, className }: { status: string; className?: string }) {
  const { letter, label, tone } = fileStatusInfo(status)
  return (
    <span
      role="img"
      aria-label={label}
      title={label}
      className={cn('w-3 shrink-0 text-center font-mono text-xs font-semibold', TONE_TEXT[tone], className)}
    >
      {letter}
    </span>
  )
}

/**
 * File name first, then its directory, muted and cut from the start when it
 * doesn't fit. With no room for a readable part of it, the directory wraps onto
 * a second line, which is out of sight.
 */
export function FileName({ path, className }: { path: string; className?: string }) {
  const { name, dir } = splitPath(path)
  return (
    <span title={path} className={cn('flex h-[1lh] min-w-0 flex-wrap items-baseline gap-x-1.5 overflow-hidden', className)}>
      <span className="max-w-full shrink-0 truncate text-text">{name}</span>
      {dir ? (
        <span dir="rtl" className="min-w-0 max-w-max grow basis-14 truncate text-xs text-text-muted">
          <bdi dir="ltr">{dir}</bdi>
        </span>
      ) : null}
    </span>
  )
}

/** Lines added and removed. Draws nothing when neither is known. */
export function DiffStat({
  additions,
  deletions,
  className,
}: {
  additions: number
  deletions: number
  className?: string
}) {
  if (additions <= 0 && deletions <= 0) return null
  return (
    <span className={cn('flex shrink-0 gap-1.5 text-xs tabular-nums', className)}>
      {additions > 0 ? <span className="text-success">+{additions}</span> : null}
      {deletions > 0 ? <span className="text-danger">-{deletions}</span> : null}
    </span>
  )
}
