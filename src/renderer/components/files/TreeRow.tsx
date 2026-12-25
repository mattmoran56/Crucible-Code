import React from 'react'
import { cn } from '../../lib/cn'
import { ChevronRightIcon } from '../ui/icons'

/** Left padding of a row; `text` lines up with the icon after the chevron. */
export const treeIndent = (depth: number, at: 'row' | 'text' = 'row') => (at === 'text' ? 26 : 8) + depth * 12

interface TreeRowProps extends React.HTMLAttributes<HTMLDivElement> {
  depth: number
  selected?: boolean
  /** Folders only: whether the children are showing. */
  expanded?: boolean
  /** Right-aligned: a count, a button. */
  trailing?: React.ReactNode
}

/** One line of a file tree. Put it in a `role="tree"` element that uses `onTreeKeyDown`. */
export function TreeRow({
  depth,
  selected = false,
  expanded,
  trailing,
  className,
  style,
  children,
  ...rest
}: TreeRowProps) {
  return (
    <div
      role="treeitem"
      aria-level={depth + 1}
      aria-expanded={expanded}
      aria-selected={selected}
      className={cn(
        'group flex h-7 select-none items-center gap-1.5 pr-2 text-sm text-text transition-colors focus-ring-inset',
        selected ? 'bg-accent-subtle' : 'hover:bg-hover',
        className
      )}
      style={{ paddingLeft: treeIndent(depth), ...style }}
      {...rest}
    >
      {expanded === undefined ? (
        <span className="w-3 shrink-0" />
      ) : (
        <ChevronRightIcon
          size={12}
          className={cn('text-text-muted transition-transform', expanded && 'rotate-90')}
        />
      )}
      {children}
      {trailing ? <span className="ml-auto flex shrink-0 items-center gap-1.5">{trailing}</span> : null}
    </div>
  )
}

/** Arrows move and open or close folders, Enter and Space activate. */
export function onTreeKeyDown(e: React.KeyboardEvent<HTMLElement>) {
  const row = e.target as HTMLElement
  if (row.getAttribute('role') !== 'treeitem') return
  const rows = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('[role="treeitem"]'))
  const at = rows.indexOf(row)
  const expanded = row.getAttribute('aria-expanded')
  const level = Number(row.getAttribute('aria-level'))

  if (e.key === 'ArrowDown') rows[at + 1]?.focus()
  else if (e.key === 'ArrowUp') rows[at - 1]?.focus()
  else if (e.key === 'ArrowRight') {
    if (expanded === 'false') row.click()
    else if (expanded === 'true') rows[at + 1]?.focus()
  } else if (e.key === 'ArrowLeft') {
    if (expanded === 'true') row.click()
    else {
      rows
        .slice(0, at)
        .reverse()
        .find((r) => Number(r.getAttribute('aria-level')) < level)
        ?.focus()
    }
  } else if (e.key === 'Enter' || e.key === ' ') row.click()
  else return
  e.preventDefault()
}
