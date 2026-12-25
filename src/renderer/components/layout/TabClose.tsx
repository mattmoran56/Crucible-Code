import React from 'react'
import { cn } from '../../lib/cn'
import { CloseIcon } from '../ui/icons'

/**
 * The × inside a tab, seen on hover and while the tab has keyboard focus. A
 * span because a tab is already a button; from the keyboard, Delete closes the
 * focused tab instead.
 */
export function TabClose({ label, onClose, className }: { label: string; onClose: () => void; className?: string }) {
  return (
    <span
      role="button"
      aria-label={`Close ${label}`}
      tabIndex={-1}
      onClick={(e) => {
        e.stopPropagation()
        onClose()
      }}
      className={cn(
        'flex size-4 shrink-0 items-center justify-center rounded-sm text-text-muted opacity-0 transition-colors hover:bg-pressed hover:text-text group-hover:opacity-100 group-focus-visible:opacity-100',
        className
      )}
    >
      <CloseIcon size={12} />
    </span>
  )
}

/** Delete or Backspace on a focused tab closes it. */
export function closeOnDelete(onClose: () => void) {
  return (e: React.KeyboardEvent) => {
    if (e.key !== 'Delete' && e.key !== 'Backspace') return
    e.preventDefault()
    onClose()
  }
}
