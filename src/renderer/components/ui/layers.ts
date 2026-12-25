import { useEffect, useRef, type RefObject } from 'react'

interface Layer {
  element: () => HTMLElement | null
  /** The trigger: a click on it toggles, so it doesn't dismiss. */
  anchor: () => HTMLElement | null | undefined
  /** A click outside dismisses it: popovers, not dialogs (their backdrop does that). */
  light: boolean
  close: () => void
}

// Everything floating that is open, oldest first. Escape belongs to the last.
const stack: Layer[] = []

function onKeyDown(e: KeyboardEvent) {
  if (e.key !== 'Escape') return
  // Captured and stopped here, so the page behind, which may close itself on
  // Escape, stays open.
  e.stopPropagation()
  stack[stack.length - 1]?.close()
}

function onMouseDown(e: MouseEvent) {
  const target = e.target as Node
  // From the top down, as far as the layer that was clicked in.
  for (const layer of [...stack].reverse()) {
    if (layer.element()?.contains(target) || layer.anchor()?.contains(target)) return
    if (layer.light) layer.close()
  }
}

/**
 * Registers a dialog or popover while it is open, so that Escape closes only
 * the topmost and a click in a nested one leaves its parent alone.
 */
export function useLayer(
  open: boolean,
  onClose: () => void,
  ref: RefObject<HTMLElement | null>,
  { light = false, anchorRef }: { light?: boolean; anchorRef?: RefObject<HTMLElement | null> } = {}
) {
  const close = useRef(onClose)
  close.current = onClose

  useEffect(() => {
    if (!open) return
    const layer: Layer = {
      element: () => ref.current,
      anchor: () => anchorRef?.current,
      light,
      close: () => close.current(),
    }
    if (stack.length === 0) {
      document.addEventListener('keydown', onKeyDown, true)
      document.addEventListener('mousedown', onMouseDown)
    }
    stack.push(layer)
    return () => {
      stack.splice(stack.indexOf(layer), 1)
      if (stack.length === 0) {
        document.removeEventListener('keydown', onKeyDown, true)
        document.removeEventListener('mousedown', onMouseDown)
      }
    }
  }, [open, light, ref, anchorRef])
}
