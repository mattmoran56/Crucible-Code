import { useSyncExternalStore } from 'react'

const current = () => document.documentElement.dataset.theme ?? 'dark'

function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange)
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
  return () => observer.disconnect()
}

/** The theme on screen, for what CSS can't restyle: syntax highlighting, the code editor. */
export const useThemeName = (): string => useSyncExternalStore(subscribe, current)
