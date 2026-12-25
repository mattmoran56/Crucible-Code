import React from 'react'
import { cn } from '../../lib/cn'
import type { IconComponent } from './icons'

/** What a colour means, everywhere: see "Colour" in DESIGN.md. */
export type Tone = 'neutral' | 'accent' | 'success' | 'warning' | 'danger' | 'merged'

const BADGE: Record<Tone, string> = {
  neutral: 'bg-bg-tertiary text-text-muted',
  accent: 'bg-accent-subtle text-accent',
  success: 'bg-success-subtle text-success',
  warning: 'bg-warning-subtle text-warning',
  danger: 'bg-danger-subtle text-danger',
  merged: 'bg-merged-subtle text-merged',
}

const DOT: Record<Tone, string> = {
  neutral: 'bg-text-muted',
  accent: 'bg-accent',
  success: 'bg-success',
  warning: 'bg-warning',
  danger: 'bg-danger',
  merged: 'bg-merged',
}

export const TONE_TEXT: Record<Tone, string> = {
  neutral: 'text-text-muted',
  accent: 'text-accent',
  success: 'text-success',
  warning: 'text-warning',
  danger: 'text-danger',
  merged: 'text-merged',
}

interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  tone?: Tone
  icon?: IconComponent
}

/** A short word or count about the thing beside it. */
export function Badge({ tone = 'neutral', icon: Icon, className, children, ...rest }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex h-4 max-w-full shrink-0 items-center gap-1 whitespace-nowrap rounded-sm px-1.5 text-xs font-medium',
        BADGE[tone],
        className
      )}
      {...rest}
    >
      {Icon ? <Icon size={10} /> : null}
      {children}
    </span>
  )
}

/** A number on a header or icon. Hidden at zero. */
export function CountBadge({
  count,
  tone = 'neutral',
  className,
  label,
}: {
  count: number
  tone?: Tone
  className?: string
  label?: string
}) {
  if (count <= 0) return null
  return (
    <span
      aria-label={label}
      className={cn(
        'inline-flex h-4 min-w-4 shrink-0 items-center justify-center rounded-full px-1 text-2xs font-semibold tabular-nums',
        BADGE[tone],
        className
      )}
    >
      {count > 99 ? '99+' : count}
    </span>
  )
}

/** Status at a glance. Give it a label unless the word is right beside it. */
export function StatusDot({
  tone = 'neutral',
  pulse = false,
  label,
  className,
}: {
  tone?: Tone
  pulse?: boolean
  label?: string
  className?: string
}) {
  return (
    <span
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      title={label}
      className={cn('inline-block size-1.5 shrink-0 rounded-full', DOT[tone], pulse && 'animate-pulse', className)}
    />
  )
}
