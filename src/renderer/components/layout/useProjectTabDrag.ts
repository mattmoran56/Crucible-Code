import type React from 'react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  DEFAULT_TAB_STRIP,
  DRAG_START_DISTANCE,
  insertionIndex,
  placeAt,
  type TabStripGeometry,
} from '../../../shared/tab-drag'

/** A press on a tab, which becomes a drag once the pointer moves a few px. */
interface Press {
  pointerId: number
  projectId: string
  startX: number
  startY: number
  /** Where in the tab the pointer pressed. */
  grabX: number
  grabY: number
  dragging: boolean
}

/**
 * Where this window's tabs sit, in window (client) coordinates. Sizes, not the
 * tabs' own positions, so the dragged tab's transform doesn't skew it. When
 * the strip is scrolled, `left` is off to the left with the first tab.
 */
function measureStrip(tablist: HTMLElement): TabStripGeometry {
  const list = tablist.getBoundingClientRect()
  const strip = (tablist.parentElement ?? tablist).getBoundingClientRect()
  const tabWidth =
    tablist.querySelector('[role="tab"]')?.getBoundingClientRect().width || DEFAULT_TAB_STRIP.tabWidth
  const gap = parseFloat(getComputedStyle(tablist).columnGap) || 0
  return {
    left: list.left - tablist.scrollLeft,
    top: strip.top,
    height: strip.height || DEFAULT_TAB_STRIP.height,
    tabWidth,
    slot: tabWidth + gap,
  }
}

interface Options {
  /** The title bar; the tab list is found inside it. */
  bar: React.RefObject<HTMLElement | null>
  /** Tabs in order. */
  ids: string[]
  multiWindow: boolean
  onActivate: (id: string) => void
  onReorder: (ids: string[]) => void
}

/**
 * Pointer-driven tab dragging, like Chrome. With a window manager the drag is
 * handed to main once it starts (it reorders, tears the tab off into a new
 * window and moves it between windows); this window only holds pointer capture
 * on the tab list, which stays mounted even when the tab leaves, and reports
 * release / Escape. Without one (mock app, tests) tabs reorder locally.
 */
export function useProjectTabDrag({ bar, ids, multiWindow, onActivate, onReorder }: Options) {
  const press = useRef<Press | null>(null)
  const stopPress = useRef<(() => void) | null>(null)
  const suppressClick = useRef(false)
  /** The tab being dragged and its left edge (client x), for following the pointer. */
  const [dragging, setDragging] = useState<{ projectId: string; left: number } | null>(null)
  /** The order shown while reordering locally. */
  const [preview, setPreview] = useState<string[] | null>(null)
  const previewRef = useRef<string[] | null>(null)
  const idsRef = useRef(ids)
  idsRef.current = ids

  const getTablist = () => bar.current?.querySelector<HTMLElement>('[role="tablist"]') ?? null
  const order = preview ?? ids

  // Tell main where this window's tabs are, so it can hit-test drags.
  const idsKey = ids.join('\n')
  useLayoutEffect(() => {
    const el = getTablist()
    if (!multiWindow || !el) return
    const report = () => void window.api.windows.reportTabStrip?.(measureStrip(el))?.catch?.(() => {})
    report()
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(report) : null
    ro?.observe(el)
    el.addEventListener('scroll', report)
    window.addEventListener('resize', report)
    return () => {
      ro?.disconnect()
      el.removeEventListener('scroll', report)
      window.removeEventListener('resize', report)
    }
  }, [multiWindow, idsKey])

  // Unmounting mid-drag: let go cleanly.
  useEffect(() => () => stopPress.current?.(), [])

  const onPointerDown = (e: React.PointerEvent<HTMLElement>, projectId: string) => {
    if (e.button !== 0 || press.current) return
    if ((e.target as HTMLElement).closest('[role="button"]')) return // the close (×) control
    const rect = e.currentTarget.getBoundingClientRect()
    press.current = {
      pointerId: e.pointerId,
      projectId,
      startX: e.clientX,
      startY: e.clientY,
      grabX: e.clientX - rect.left,
      grabY: e.clientY - rect.top,
      dragging: false,
    }
    const tablist = getTablist()

    const onMove = (ev: PointerEvent) => {
      const p = press.current
      if (!p || ev.pointerId !== p.pointerId) return
      if (!p.dragging) {
        if (Math.hypot(ev.clientX - p.startX, ev.clientY - p.startY) < DRAG_START_DISTANCE) return
        p.dragging = true
        // Keep getting the pointer, and its release, even outside the window.
        try { tablist?.setPointerCapture(ev.pointerId) } catch { /* pointer already gone */ }
        if (multiWindow) {
          void window.api.windows.tabDragStart(p.projectId, { x: p.grabX, y: p.grabY })?.catch?.(() => {})
        } else {
          previewRef.current = idsRef.current
          setPreview(idsRef.current)
          onActivate(p.projectId)
        }
      }
      setDragging({ projectId: p.projectId, left: ev.clientX - p.grabX })
      if (!multiWindow && tablist) {
        const now = previewRef.current ?? idsRef.current
        const index = insertionIndex(ev.clientX - p.grabX, now.length - 1, measureStrip(tablist))
        const next = placeAt(now, p.projectId, index)
        if (next.join() !== now.join()) {
          previewRef.current = next
          setPreview(next)
        }
      }
    }
    const onUp = (ev: PointerEvent) => {
      if (ev.pointerId === press.current?.pointerId) stop(false, ev.altKey)
    }
    const onCancel = (ev: PointerEvent) => {
      if (ev.pointerId === press.current?.pointerId) stop(true, false)
    }
    // Capture lost without a pointerup (e.g. the OS took the mouse): treat as a drop.
    const onLostCapture = () => stop(false, false)
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key !== 'Escape' || !press.current?.dragging) return
      ev.preventDefault()
      ev.stopPropagation()
      stop(true, false)
    }

    const stop = (cancel: boolean, copy: boolean) => {
      const p = press.current
      press.current = null
      stopPress.current = null
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onCancel)
      window.removeEventListener('keydown', onKey, true)
      tablist?.removeEventListener('lostpointercapture', onLostCapture)
      if (!p?.dragging) return
      // The click that follows a drag must not re-select a tab.
      suppressClick.current = true
      setTimeout(() => { suppressClick.current = false }, 0)
      try { tablist?.releasePointerCapture(p.pointerId) } catch { /* already released */ }
      setDragging(null)
      if (multiWindow) {
        void window.api.windows.tabDragEnd({ cancel, copy })?.catch?.(() => {})
        return
      }
      const next = previewRef.current
      previewRef.current = null
      setPreview(null)
      if (!cancel && next && next.join() !== idsRef.current.join()) onReorder(next)
    }
    stopPress.current = () => stop(true, false)

    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onCancel)
    window.addEventListener('keydown', onKey, true)
    tablist?.addEventListener('lostpointercapture', onLostCapture)
  }

  /** Horizontal offset that keeps the dragged tab under the pointer, clamped to the strip. */
  const dragOffset = (projectId: string): number | null => {
    const el = getTablist()
    if (dragging?.projectId !== projectId) return null
    if (!el) return 0
    const { left, slot } = measureStrip(el)
    const last = left + Math.max(0, order.length - 1) * slot
    return Math.max(left, Math.min(last, dragging.left)) - (left + order.indexOf(projectId) * slot)
  }

  return { order, onPointerDown, dragOffset, wasDragged: () => suppressClick.current }
}
