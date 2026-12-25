import { useEffect } from 'react'

const EDGE = 24
const THRESHOLD = 50
/** Horizontal has to beat vertical by this much, or it is a scroll. */
const SLOPE = 1.2
const MD = 768

/**
 * Swipe in from the left edge to open the drawer, and left to close it, in
 * place of the browser's back gesture. Only below `md`, where the drawer is.
 */
export function useDrawerSwipe(open: boolean, setOpen: (open: boolean) => void) {
  useEffect(() => {
    let start: { x: number; y: number } | null = null

    const swipe = (touch: Touch) => {
      const dx = touch.clientX - start!.x
      const dy = touch.clientY - start!.y
      return Math.abs(dx) > Math.abs(dy) * SLOPE ? dx : 0
    }
    const onStart = (e: TouchEvent) => {
      const touch = e.touches[0]
      const tracks = window.innerWidth < MD && e.touches.length === 1 && (open || touch.clientX <= EDGE)
      start = tracks ? { x: touch.clientX, y: touch.clientY } : null
    }
    const onMove = (e: TouchEvent) => {
      if (start && Math.abs(swipe(e.touches[0])) > 10 && e.cancelable) e.preventDefault()
    }
    const onEnd = (e: TouchEvent) => {
      if (!start) return
      const dx = swipe(e.changedTouches[0])
      if (open ? dx < -THRESHOLD : dx > THRESHOLD) setOpen(!open)
      start = null
    }

    window.addEventListener('touchstart', onStart, { passive: true })
    window.addEventListener('touchmove', onMove, { passive: false })
    window.addEventListener('touchend', onEnd, { passive: true })
    window.addEventListener('touchcancel', onEnd, { passive: true })
    return () => {
      window.removeEventListener('touchstart', onStart)
      window.removeEventListener('touchmove', onMove)
      window.removeEventListener('touchend', onEnd)
      window.removeEventListener('touchcancel', onEnd)
    }
  }, [open, setOpen])
}
