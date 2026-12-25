import { useEffect, useLayoutEffect, useRef, useState, type UIEventHandler } from 'react'

const STICK_PX = 40
/** How long after a wheel/touch/key/pointer on the log a scroll counts as the reader's. */
const USER_INTENT_MS = 1000

/**
 * Keeps a log at its newest line while the reader is there, and leaves it
 * alone once they scroll up. `behind`: something arrived while they were up.
 */
export function useStickToBottom(visible: boolean, arrivals: readonly unknown[]) {
  const log = useRef<HTMLDivElement>(null)
  const content = useRef<HTMLDivElement>(null)
  const stick = useRef(true)
  const intentAt = useRef(0)
  const [behind, setBehind] = useState(false)

  useLayoutEffect(() => {
    const el = log.current
    if (!el) return
    if (stick.current) el.scrollTop = el.scrollHeight
    else setBehind(true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, arrivals)

  useLayoutEffect(() => {
    const el = log.current
    if (visible && el && stick.current) el.scrollTop = el.scrollHeight
  }, [visible])

  // Content also grows after it mounts (code highlighting, an ask card) and
  // the log shrinks when the tray or composer grows.
  useEffect(() => {
    const el = log.current
    if (!el || !content.current || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(() => {
      if (stick.current) el.scrollTop = el.scrollHeight
    })
    observer.observe(el)
    observer.observe(content.current)
    return () => observer.disconnect()
  }, [])

  const noteIntent = (): void => {
    intentAt.current = Date.now()
  }

  // Only the reader lets go of the bottom. Scroll events also come from the
  // browser (the log is re-laid out, moved or shown again and its scrollTop
  // resets), and those must not unpin it.
  const onScroll: UIEventHandler = () => {
    const el = log.current
    if (!el) return
    if (el.scrollHeight - el.scrollTop - el.clientHeight <= STICK_PX) {
      stick.current = true
      setBehind(false)
    } else if (stick.current && Date.now() - intentAt.current > USER_INTENT_MS) {
      el.scrollTop = el.scrollHeight
    } else {
      stick.current = false
    }
  }

  return {
    log,
    content,
    behind,
    /** Follow from now on: the person just sent something. */
    follow: (): void => {
      stick.current = true
    },
    jumpToLatest: (): void => {
      if (log.current) log.current.scrollTop = log.current.scrollHeight
      stick.current = true
      setBehind(false)
    },
    logProps: {
      onScroll,
      onWheel: noteIntent,
      onTouchMove: noteIntent,
      onKeyDown: noteIntent,
      onPointerDown: noteIntent,
    },
  }
}
