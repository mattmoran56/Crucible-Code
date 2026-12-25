import { useEffect, useRef, type RefObject } from 'react'

interface ReviewKeys {
  stepFile: (step: 1 | -1) => void
  stepCommit: (step: 1 | -1) => void
}

const TYPING = 'input, textarea, select, [contenteditable]:not([contenteditable="false"])'

/**
 * `[` and `]` move between files, `<` and `>` between commits. The panel stays
 * mounted behind other tabs, so the keys only count while `root` can be seen.
 */
export function useReviewKeys(root: RefObject<HTMLElement | null>, keys: ReviewKeys) {
  const latest = useRef(keys)
  latest.current = keys

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented) return
      const file = e.key === '[' ? -1 : e.key === ']' ? 1 : null
      const commit = e.key === '<' ? -1 : e.key === '>' ? 1 : null
      if (file === null && commit === null) return
      if (e.target instanceof Element && e.target.closest(TYPING)) return
      if (!root.current || !isShown(root.current) || document.querySelector('[aria-modal="true"]')) return
      e.preventDefault()
      if (file !== null) latest.current.stepFile(file)
      else if (commit !== null) latest.current.stepCommit(commit)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [root])
}

function isShown(el: HTMLElement): boolean {
  if (typeof el.checkVisibility === 'function') return el.checkVisibility({ visibilityProperty: true })
  return getComputedStyle(el).visibility !== 'hidden'
}
