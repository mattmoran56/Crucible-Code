import React from 'react'
import { cn } from '../../lib/cn'
import { formatCost, formatTokens, type UsageTotal } from '../../lib/tokenUsage'
import { Pressable, SectionLabel } from '../ui'
import { ChevronRightIcon } from '../ui/icons'

const TOKENS = 'w-12 shrink-0 text-right tabular-nums'
const COST = 'w-16 shrink-0 text-right tabular-nums'

/** A titled list of figures with a Tokens and a Cost column. */
export function UsageRows({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-baseline gap-2 text-xs text-text-muted">
        <SectionLabel className="min-w-0 flex-1 truncate">{title}</SectionLabel>
        <span aria-hidden className={TOKENS}>
          Tokens
        </span>
        <span aria-hidden className={COST}>
          Cost
        </span>
      </div>
      {/* Full-bleed, so the figures line up whether or not a row is clickable. */}
      <ul aria-label={title} className="-mx-3 flex flex-col">
        {children}
      </ul>
    </div>
  )
}

interface UsageRowProps {
  label: string
  /** A quiet second line. */
  detail?: string
  /** Null when the usage is missing rather than nothing. */
  total: UsageTotal | null
  /** What `total.tokens` counts, when it isn't tokens. */
  unit?: string
  active?: boolean
  onClick?: () => void
  buttonRef?: React.Ref<HTMLButtonElement>
}

export function UsageRow({ label, detail, total, unit = 'tokens', active, onClick, buttonRef }: UsageRowProps) {
  const body = (
    <>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-text" title={label}>
          {label}
        </span>
        {detail ? (
          <span className="block truncate text-xs text-text-muted" title={detail}>
            {detail}
          </span>
        ) : null}
      </span>
      {total ? (
        <>
          <span className={cn(TOKENS, 'text-text-muted')}>
            {formatTokens(total.tokens)}
            <span className="sr-only"> {unit}, </span>
          </span>
          <span
            className={cn(COST, total.cost === null ? 'text-text-muted' : 'text-text')}
            title={total.unpriced && total.cost !== null ? 'Excludes tokens with no known price' : undefined}
          >
            {formatCost(total.cost)}
          </span>
        </>
      ) : (
        <span className="shrink-0 text-text-muted">Not counted</span>
      )}
    </>
  )
  const layout = 'relative flex w-full items-baseline gap-2 px-3 py-1 text-sm'
  return (
    <li>
      {onClick ? (
        <Pressable
          ref={buttonRef}
          aria-current={active || undefined}
          className={cn(layout, 'group rounded-none', active ? 'bg-accent-subtle' : 'hover:bg-hover')}
          onClick={onClick}
        >
          {body}
          <ChevronRightIcon
            size={12}
            className="absolute right-0 top-2 text-text-muted group-hover:text-text"
          />
        </Pressable>
      ) : (
        <div className={layout}>{body}</div>
      )}
    </li>
  )
}
