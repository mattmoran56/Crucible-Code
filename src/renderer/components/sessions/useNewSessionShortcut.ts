import { useEffect, useRef } from 'react'

/** Whether a keystroke belongs to a text field or dialog, not to the app. */
function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  if (target.closest('[role="dialog"]')) return true
  // xterm catches keys in a hidden textarea; that is a terminal, not a text field.
  if (target.closest('.xterm')) return false
  return ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable
}

/** Cmd/Ctrl+N, and custom buttons with the create-session action. */
export function useNewSessionShortcut(open: () => void): void {
  const handler = useRef(open)
  handler.current = open
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.shiftKey || e.altKey || e.key.toLowerCase() !== 'n') return
      if (isTyping(e.target)) return
      e.preventDefault()
      handler.current()
    }
    const onAction = () => handler.current()
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('app:create-session', onAction)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('app:create-session', onAction)
    }
  }, [])
}
