import { create } from 'zustand'

export type DiffMode = 'unified' | 'split'

const KEY = 'codecrucible-diff-mode'

function saved(): DiffMode | null {
  const value = localStorage.getItem(KEY)
  return value === 'unified' || value === 'split' ? value : null
}

/** The layout last chosen, for every diff in the app. Null until someone chooses. */
export const useDiffModeStore = create<{ mode: DiffMode | null; setMode: (mode: DiffMode) => void }>((set) => ({
  mode: saved(),
  setMode: (mode) => {
    localStorage.setItem(KEY, mode)
    set({ mode })
  },
}))
