import { useLayoutEffect, type RefObject } from 'react'

/** What a row gives up as it gets tighter, in order. */
export type FitStep = 'labels' | 'tabs' | 'menu' | 'active' | 'split'

function overflows(row: HTMLElement): boolean {
  if (row.scrollWidth > row.clientWidth) return true
  const tabs = row.querySelector('[role="tablist"]')
  return !!tabs && tabs.scrollWidth > tabs.clientWidth
}

/**
 * Keeps a row of tabs and buttons on one line. The steps it had to take go in
 * the row's `data-fit`, for children to answer with `group-data-[fit~=...]/fit:`
 * (the row needs the class `group/fit`). Set on the element, not in state, so
 * the row is measured and settled before it is painted.
 */
export function useRowFit(row: RefObject<HTMLElement | null>, steps: readonly FitStep[]): void {
  useLayoutEffect(() => {
    const el = row.current
    if (!el) return
    const fit = () => {
      for (let taken = 0; taken <= steps.length; taken++) {
        el.dataset.fit = steps.slice(0, taken).join(' ')
        if (!overflows(el)) return
      }
    }
    fit()
    const resize = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(fit)
    resize?.observe(el)
    const content = new MutationObserver(fit)
    content.observe(el, { childList: true, subtree: true, characterData: true })
    return () => {
      resize?.disconnect()
      content.disconnect()
    }
  }, [row, steps])
}
