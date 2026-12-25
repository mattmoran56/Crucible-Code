import React from 'react'
import { cn } from '../../lib/cn'

interface ResizeHandleProps {
  direction: 'horizontal' | 'vertical'
  onMouseDown: (e: React.MouseEvent) => void
}

/** A 1px divider with a wider invisible grab area around it. */
export function ResizeHandle({ direction, onMouseDown }: ResizeHandleProps) {
  const horizontal = direction === 'horizontal'
  return (
    <div
      role="separator"
      aria-orientation={horizontal ? 'vertical' : 'horizontal'}
      onMouseDown={onMouseDown}
      className={cn(
        'relative z-sticky shrink-0 bg-border transition-colors hover:bg-accent active:bg-accent',
        'after:absolute after:content-[""]',
        horizontal
          ? 'w-px cursor-col-resize after:-inset-x-1 after:inset-y-0'
          : 'h-px cursor-row-resize after:inset-x-0 after:-inset-y-1'
      )}
    />
  )
}
