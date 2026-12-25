import React, { useEffect, useRef, useState } from 'react'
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

const TRANSFORM: Record<TooltipSide, string> = {
  left: 'translate(-100%, -50%)',
  top: 'translate(-50%, -100%)',
  bottom: 'translate(-50%, 0)',
}

export function Tooltip({ content, children, side = 'bottom', className }: TooltipProps) {
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null)
  const trigger = useRef<HTMLDivElement>(null)
  const bubble = useRef<HTMLSpanElement>(null)

  const show = () => {
    const rect = trigger.current?.getBoundingClientRect()
    if (!rect) return
    if (side === 'left') setPos({ top: rect.top + rect.height / 2, left: rect.left - 6 })
    else if (side === 'top') setPos({ top: rect.top - 6, left: rect.left + rect.width / 2 })
    else setPos({ top: rect.bottom + 6, left: rect.left + rect.width / 2 })
  }
  const hide = () => setPos(null)

  // Keep the bubble inside the window.
  useEffect(() => {
    const el = bubble.current
    if (!pos || !el || side === 'left') return
    const half = el.offsetWidth / 2
    const left = Math.min(Math.max(pos.left, half + 4), window.innerWidth - half - 4)
    if (Math.abs(left - pos.left) > 0.5 && half > 0) setPos({ ...pos, left })
  }, [pos, side])

  return (
    <div
      ref={trigger}
      className={cn('relative inline-flex', className)}
      onMouseEnter={show}
      onMouseLeave={hide}
      // A click opens a menu or panel; the tooltip must not sit on top of it.
      onMouseDown={hide}
    >
      {children}
      {pos && content
        ? createPortal(
            <span
              ref={bubble}
              role="tooltip"
              style={{ top: pos.top, left: pos.left, transform: TRANSFORM[side] }}
              className="pointer-events-none fixed z-tooltip max-w-80 rounded-sm border border-border bg-bg-tertiary px-2 py-1 text-xs text-text shadow-popover"
            >
              {content}
            </span>,
            document.body
          )
        : null}
    </div>
  )
}
