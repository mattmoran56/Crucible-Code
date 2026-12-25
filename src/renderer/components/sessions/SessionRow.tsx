import React from 'react'
import { cn } from '../../lib/cn'
import { Pressable } from '../ui'

interface SessionRowProps extends Omit<React.HTMLAttributes<HTMLDivElement>, 'onClick'> {
  name: string
  /** What a screen reader hears: the name first, then what matters about it. */
  label: string
  tooltip?: string
  /** The 14px slot before the name: a status, a clock, a spinner. */
  indicator?: React.ReactNode
  /** One fact, right-aligned. Gives way to the actions on hover and focus. */
  trailing?: React.ReactNode
  /** Second line. Left out, the row is a single line. */
  detail?: React.ReactNode
  /** Buttons shown on hover and keyboard focus, or always with `pinActions`. */
  actions?: React.ReactNode
  pinActions?: boolean
  selected?: boolean
  onClick?: () => void
}

/** The one row shape in the Sessions list: started, starting and scheduled sessions all use it. */
export function SessionRow({
  name,
  label,
  tooltip,
  indicator,
  trailing,
  detail,
  actions,
  pinActions = false,
  selected = false,
  onClick,
  ...rest
}: SessionRowProps) {
  const reveals = !!actions && !pinActions
  const body = (
    <>
      <span className="flex h-5 items-center gap-2">
        <span className="flex w-3.5 shrink-0 justify-center">{indicator}</span>
        <span className="min-w-0 flex-1 truncate font-medium text-text">{name}</span>
        {trailing != null ? (
          <span
            className={cn(
              'shrink-0 text-xs tabular-nums text-text-muted',
              reveals && 'group-hover:invisible group-has-focus-visible:invisible'
            )}
          >
            {trailing}
          </span>
        ) : null}
        {pinActions ? <span className="w-5 shrink-0" /> : null}
      </span>
      {detail ? (
        <span className="flex min-h-4 min-w-0 items-center gap-1.5 pl-5.5 text-xs text-text-muted">{detail}</span>
      ) : null}
    </>
  )
  const shape = 'block w-full rounded-md px-2 py-1 text-sm'
  return (
    <div className="group relative" {...rest}>
      {onClick ? (
        <Pressable
          onClick={onClick}
          title={tooltip}
          aria-label={label}
          aria-current={selected || undefined}
          className={cn(shape, selected ? 'bg-accent-subtle' : 'hover:bg-hover')}
        >
          {body}
        </Pressable>
      ) : (
        <div title={tooltip} className={cn(shape, 'hover:bg-hover')}>
          {body}
        </div>
      )}
      {actions ? (
        <div
          className={cn(
            'absolute right-1 top-0.5 flex',
            reveals && 'opacity-0 group-hover:opacity-100 group-has-focus-visible:opacity-100'
          )}
        >
          {actions}
        </div>
      ) : null}
    </div>
  )
}
