import React, { useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { cn } from '../../lib/cn'

export type TooltipSide = 'top' | 'bottom' | 'left'

interface TooltipProps {
  content: React.ReactNode
  children: React.ReactNode
  side?: TooltipSide
  /** Classes for the wrapper around the trigger. */
  className?: string
}

const GAP = 6
const EDGE = 4

/** The name of an icon button, or what a truncated or terse thing means. */
export function Tooltip({ content, children, side = 'bottom', className }: TooltipProps) {
  const [open, setOpen] = useState(false)
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null)
  const trigger = useRef<HTMLDivElement>(null)
  const bubble = useRef<HTMLSpanElement>(null)
  const show = () => setOpen(true)
  const hide = () => setOpen(false)

  useLayoutEffect(() => {
    const el = bubble.current
    const rect = trigger.current?.getBoundingClientRect()
    if (!open || !el || !rect) return
    const { offsetWidth: width, offsetHeight: height } = el
    const above = rect.top - GAP - height
    const below = rect.bottom + GAP
    const useAbove =
      side === 'top' ? above >= EDGE : below + height > window.innerHeight - EDGE && above >= EDGE
    const top = side === 'left' ? rect.top + (rect.height - height) / 2 : useAbove ? above : below
    const left = side === 'left' ? rect.left - GAP - width : rect.left + (rect.width - width) / 2
    setPos({
      top,
      left: Math.max(EDGE, Math.min(left, window.innerWidth - width - EDGE)),
    })
  }, [open, side, content])

  return (
    <div
      ref={trigger}
      className={cn('relative inline-flex', className)}
      onMouseEnter={show}
      onMouseLeave={hide}
      // A click opens a menu or panel; the tooltip must not sit on top of it.
      onMouseDown={hide}
      onFocus={(e) => {
        if (e.target.matches(':focus-visible')) show()
      }}
      onBlur={hide}
      onKeyDown={hide}
    >
      {children}
      {open && content
        ? createPortal(
            <span
              ref={bubble}
              role="tooltip"
              style={{ top: pos?.top ?? 0, left: pos?.left ?? 0 }}
              className="pointer-events-none fixed z-tooltip w-max max-w-80 animate-tooltip rounded-sm border border-border bg-bg-tertiary px-2 py-1 text-xs text-text shadow-popover"
            >
              {content}
            </span>,
            document.body
          )
        : null}
    </div>
  )
}
