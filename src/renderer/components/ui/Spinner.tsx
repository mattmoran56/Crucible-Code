import React from 'react'
import { cn } from '../../lib/cn'

interface SpinnerProps {
  size?: number
  className?: string
  /** Announced to screen readers. Omit when nearby text already says it. */
  label?: string
}

/** The one busy indicator. Takes its colour from the text around it. */
export function Spinner({ size = 12, className, label }: SpinnerProps) {
  return (
    <span
      role={label ? 'status' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={cn(
        'inline-block shrink-0 animate-spin rounded-full border-[1.5px] border-current border-t-transparent',
        className
      )}
      style={{ width: size, height: size }}
    />
  )
}
