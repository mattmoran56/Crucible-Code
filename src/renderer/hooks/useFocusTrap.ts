import { useEffect, useRef } from 'react'

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]'

/** Keeps Tab inside the element while active, and puts focus back afterwards. */
export function useFocusTrap(active: boolean) {
  const containerRef = useRef<HTMLDivElement>(null)
  const focusBefore = useRef<HTMLElement | null>(null)
  const wasActive = useRef(false)

  // Read while rendering: by the time the effect runs, an autoFocus child has
  // already taken focus.
  if (active && !wasActive.current) focusBefore.current = document.activeElement as HTMLElement | null
  wasActive.current = active

  useEffect(() => {
    const container = containerRef.current
    if (!active || !container) return

    const focusables = () =>
      Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
        (el) => el.tabIndex >= 0
      )

    if (!container.contains(document.activeElement)) {
      // A menu that opened this has just closed and handed focus back.
      if (document.activeElement !== document.body) {
        focusBefore.current = document.activeElement as HTMLElement | null
      }
      const first = container.querySelector<HTMLElement>('[data-autofocus]') ?? focusables()[0]
      ;(first ?? container).focus()
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return
      const items = focusables()
      if (items.length === 0) {
        e.preventDefault()
        return
      }
      const first = items[0]
      const last = items[items.length - 1]
      const at = document.activeElement
      if (e.shiftKey && (at === first || at === container)) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && at === last) {
        e.preventDefault()
        first.focus()
      }
    }

    container.addEventListener('keydown', onKeyDown)
    return () => {
      container.removeEventListener('keydown', onKeyDown)
      if (focusBefore.current?.isConnected) focusBefore.current.focus()
    }
  }, [active])

  return containerRef
}
