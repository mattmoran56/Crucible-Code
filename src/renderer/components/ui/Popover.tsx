import React, { useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { cn } from '../../lib/cn'
import { useLayer } from './layers'

const EDGE = 4
const GAP = 4

interface PopoverProps extends Omit<React.HTMLAttributes<HTMLDivElement>, 'title'> {
  open: boolean
  onClose: () => void
  /** The trigger. Clicks on it don't count as outside, so it can toggle. */
  anchorRef?: React.RefObject<HTMLElement | null>
  /** Open at a point (context menus) instead of an anchor. */
  at?: { x: number; y: number }
  align?: 'start' | 'end'
  /** Which side to prefer; flips when there is no room. */
  side?: 'bottom' | 'top'
  /** At least as wide as the anchor. */
  matchWidth?: boolean
  /** Move focus into the panel, so Tab reaches its first control. */
  autoFocus?: boolean
}

/**
 * The one floating surface: positioned, kept inside the window, closed by
 * Escape or a click elsewhere. Menus, pickers and small panels are built on it.
 */
export function Popover({
  open,
  onClose,
  anchorRef,
  at,
  align = 'start',
  side = 'bottom',
  matchWidth = false,
  autoFocus = false,
  className,
  style,
  children,
  ...rest
}: PopoverProps) {
  const panel = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState<{ top: number; left: number; minWidth?: number } | null>(null)
  useLayer(open, onClose, panel, { light: true, anchorRef })

  useLayoutEffect(() => {
    if (!open) {
      setPos(null)
      return
    }
    const place = () => {
      const el = panel.current
      if (!el) return
      const width = el.offsetWidth
      const height = el.offsetHeight
      const anchor = anchorRef?.current?.getBoundingClientRect()
      const top0 = anchor ? anchor.bottom + GAP : (at?.y ?? 0)
      const above = anchor ? anchor.top - GAP - height : (at?.y ?? 0) - height
      const left0 = anchor ? (align === 'end' ? anchor.right - width : anchor.left) : (at?.x ?? 0)
      const fitsBelow = top0 + height <= window.innerHeight - EDGE
      const useAbove = side === 'top' ? above >= EDGE : !fitsBelow && above >= EDGE
      const top = useAbove ? above : top0
      setPos({
        top: Math.max(EDGE, Math.min(top, window.innerHeight - height - EDGE)),
        left: Math.max(EDGE, Math.min(left0, window.innerWidth - width - EDGE)),
        minWidth: matchWidth && anchor ? anchor.width : undefined,
      })
    }
    place()
    window.addEventListener('resize', place)
    window.addEventListener('scroll', place, true)
    // Content that loads or filters after opening changes the height.
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(place)
    if (panel.current) observer?.observe(panel.current)
    return () => {
      window.removeEventListener('resize', place)
      window.removeEventListener('scroll', place, true)
      observer?.disconnect()
    }
  }, [open, anchorRef, at?.x, at?.y, align, side, matchWidth])

  // Closing takes the focused item with it; give focus back to where it was.
  useLayoutEffect(() => {
    if (!open) return
    const el = panel.current
    const active = document.activeElement
    const before = el?.contains(active) ? anchorRef?.current?.querySelector('button') : active
    if (autoFocus && !el?.contains(active)) el?.focus()
    return () => {
      const now = document.activeElement
      const lost = !now || now === document.body || el?.contains(now)
      if (lost && before instanceof HTMLElement && before.isConnected) before.focus()
    }
  }, [open, autoFocus, anchorRef])

  if (!open) return null
  return createPortal(
    <div
      ref={panel}
      data-popover=""
      tabIndex={-1}
      // React events bubble through the portal to the row that rendered this.
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => e.stopPropagation()}
      className={cn(
        'fixed z-popover animate-pop outline-none max-h-[calc(100vh-8px)] overflow-y-auto rounded-md border border-border bg-raised text-sm text-text shadow-popover',
        className
      )}
      style={{ top: pos?.top ?? 0, left: pos?.left ?? 0, minWidth: pos?.minWidth, ...style }}
      {...rest}
    >
      {children}
    </div>,
    document.body
  )
}
