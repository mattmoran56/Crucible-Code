import React from 'react'
import { cn } from '../../lib/cn'

/**
 * A button with no look of its own, for things that are clickable but aren't
 * shaped like one: a list row, a card, a file path. If it looks like a button,
 * use Button or IconButton.
 */
export const Pressable = React.forwardRef<
  HTMLButtonElement,
  React.ButtonHTMLAttributes<HTMLButtonElement>
>(function Pressable({ className, ...rest }, ref) {
  return (
    <button
      ref={ref}
      type="button"
      className={cn('rounded-sm text-left transition-colors focus-ring-inset disabled:opacity-50', className)}
      {...rest}
    />
  )
})
