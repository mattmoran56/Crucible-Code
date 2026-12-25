// What the two app-root webview layers (CloudWebPool, AgentBrowserLayer) share:
// following each page's placeholder around the window, and drawing the page
// over it without ever moving the <webview> in the DOM (that reloads it).

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'

/** Above the workspace (z-sticky and under), below everything portalled (z-dialog and up). */
export const CLOUD_WEB_LAYER_Z = 45

/** Chromium's "aborted": a navigation replaced by another, not a failure. */
export const ERR_ABORTED = -3

interface Rect {
  top: number
  left: number
  width: number
  height: number
}

export interface Slot {
  rect: Rect | null
  shown: boolean
}

export const EMPTY_SLOT: Slot = { rect: null, shown: false }

/** A placeholder in the app that a page wants to be drawn over. */
interface Claim {
  el: HTMLElement
  visible: boolean
}

const sameRect = (a: Rect | null, b: Rect | null) =>
  a === b || (!!a && !!b && a.top === b.top && a.left === b.left && a.width === b.width && a.height === b.height)

/**
 * Whether `el` is rendered visibly: not inside a `visibility:hidden` ancestor
 * (the workspace hides inactive tabs' portal targets that way) or `display:none`.
 */
function isRendered(el: HTMLElement): boolean {
  const check = (el as HTMLElement & { checkVisibility?: (opts?: Record<string, boolean>) => boolean }).checkVisibility
  if (typeof check === 'function') return check.call(el, { visibilityProperty: true, checkVisibilityCSS: true })
  // Fallback: the nearest ancestor that sets visibility inline decides.
  for (let node: HTMLElement | null = el; node; node = node.parentElement) {
    const own = node.style.visibility
    if (own === 'hidden' || own === 'collapse') return false
    if (own === 'visible') break
  }
  return getComputedStyle(el).visibility !== 'hidden'
}

/** Measure every page's placeholder; null when nothing changed. */
function measureSlots(ids: readonly string[], claims: Record<string, Claim>, prev: Record<string, Slot>): Record<string, Slot> | null {
  const next: Record<string, Slot> = {}
  let changed = Object.keys(prev).some((id) => !ids.includes(id))
  for (const id of ids) {
    const before = prev[id] ?? EMPTY_SLOT
    const claim = claims[id]
    let { rect } = before
    let shown = false
    if (claim?.visible && claim.el.isConnected) {
      const r = claim.el.getBoundingClientRect()
      if (r.width > 0 && r.height > 0 && isRendered(claim.el)) {
        shown = true
        rect = { top: r.top, left: r.left, width: r.width, height: r.height }
      }
    }
    // Hidden pages keep their last size (layout and scroll survive).
    const slot = shown === before.shown && sameRect(rect, before.rect) ? before : { rect, shown }
    if (slot !== before || !(id in prev)) changed = true
    next[id] = slot
  }
  return changed ? next : null
}

/**
 * Where each page goes. Measured whenever a claim or page changes, and every
 * frame while one may be on screen: columns move, panels slide and dividers
 * drag without resizing anything that could be observed.
 */
export function useWebviewSlots(
  ids: readonly string[],
  claims: Record<string, Claim>,
  /** A page was just shown or hidden: its idle clock starts over. */
  onToggled: (id: string) => void
): Record<string, Slot> {
  const [slots, setSlots] = useState<Record<string, Slot>>({})
  const slotsRef = useRef(slots)

  const measure = useCallback(() => {
    const before = slotsRef.current
    const next = measureSlots(ids, claims, before)
    if (!next) return
    slotsRef.current = next
    for (const id of Object.keys(next)) if (next[id].shown !== !!before[id]?.shown) onToggled(id)
    setSlots(next)
  }, [ids, claims, onToggled])

  useLayoutEffect(measure, [measure])

  useEffect(() => {
    if (!Object.values(claims).some((c) => c.visible)) return
    window.addEventListener('resize', measure)
    window.addEventListener('scroll', measure, true)
    let raf = requestAnimationFrame(function tick() {
      measure()
      raf = requestAnimationFrame(tick)
    })
    return () => {
      window.removeEventListener('resize', measure)
      window.removeEventListener('scroll', measure, true)
      cancelAnimationFrame(raf)
    }
  }, [claims, measure])

  return slots
}

/** The window-sized layer the pages are laid out in. Mounted once, for the life of the window. */
export function WebviewLayer({ testId, children }: { testId: string; children: React.ReactNode }) {
  return (
    <div className="pointer-events-none fixed inset-0 overflow-hidden" style={{ zIndex: CLOUD_WEB_LAYER_Z }} data-testid={testId}>
      {children}
    </div>
  )
}

export function WebviewSlot({ slot, sessionId, testId, children }: { slot: Slot; sessionId: string; testId: string; children: React.ReactNode }) {
  // Never shown yet: lay out at window size so the page has a sensible width.
  const rect = slot.rect ?? { top: 0, left: 0, width: window.innerWidth, height: window.innerHeight }
  return (
    <div
      className="absolute"
      style={{ ...rect, visibility: slot.shown ? 'visible' : 'hidden', pointerEvents: slot.shown ? 'auto' : 'none' }}
      data-testid={testId}
      data-session-id={sessionId}
      data-shown={slot.shown ? 'true' : 'false'}
    >
      {children}
    </div>
  )
}

/** Covers everything while a divider is dragged: webviews swallow pointer events. */
export function DragShield() {
  return <div className="fixed inset-0 cursor-col-resize" style={{ zIndex: CLOUD_WEB_LAYER_Z + 3 }} aria-hidden="true" />
}
