import { create } from 'zustand'
import type { PRFile, Commit } from '../../shared/types'
import { keepIfEqual } from '../lib/keepIfEqual'
import { parseDiffFiles } from '../lib/parseDiffFiles'
import { WORKING_CHANGES_HASH } from './gitStore'
import { useToastStore } from './toastStore'

export { WORKING_CHANGES_HASH }

interface PRPreviewState {
  active: boolean
  baseBranch: string | null
  /** Session ID this preview is associated with (for persistence) */
  sessionId: string | null
  /** All files: committed changes + uncommitted working changes (deduped) */
  files: PRFile[]
  /** Full diff: committed diff + working diff appended */
  fullDiff: string | null
  /** Working diff only (staged + unstaged) */
  workingDiff: string | null
  /** Working files as PRFile[] */
  workingFiles: PRFile[]
  /** Oldest first. */
  commits: Commit[]
  selectedFilePath: string | null
  selectedCommitHash: string | null
  commitDiff: string | null
  /** The files of the selected commit. */
  commitFiles: PRFile[]
  viewMode: 'single' | 'scroll'
  loading: boolean
  /** True while a non-blocking refresh is in flight (preserves selection). */
  refreshing: boolean

  activate: (repoPath: string, branch: string, sessionId?: string) => Promise<void>
  deactivate: (sessionId?: string) => void
  setBaseBranch: (repoPath: string, branch: string) => Promise<void>
  selectFile: (filePath: string) => void
  selectCommit: (repoPath: string, hash: string | null) => Promise<void>
  nextCommit: (repoPath: string) => Promise<void>
  prevCommit: (repoPath: string) => Promise<void>
  setViewMode: (mode: 'single' | 'scroll') => void
  refresh: (repoPath: string) => Promise<void>
}

/** Committed and uncommitted files as one list; a file in both has the lines of both. */
function mergeFiles(committed: PRFile[], working: PRFile[]): PRFile[] {
  const files = new Map(committed.map((f) => [f.path, f]))
  for (const f of working) {
    const before = files.get(f.path)
    files.set(
      f.path,
      before
        ? {
            path: f.path,
            status: before.status === 'added' && f.status !== 'deleted' ? 'added' : f.status,
            additions: before.additions + f.additions,
            deletions: before.deletions + f.deletions,
          }
        : f
    )
  }
  return [...files.values()].sort((a, b) => a.path.localeCompare(b.path))
}

/** The files of what is being looked at: everything, one commit, or the uncommitted changes. */
export function listedFiles(state: Pick<PRPreviewState, 'files' | 'workingFiles' | 'commitFiles' | 'selectedCommitHash'>): PRFile[] {
  if (state.selectedCommitHash === null) return state.files
  return state.selectedCommitHash === WORKING_CHANGES_HASH ? state.workingFiles : state.commitFiles
}

/** What there is to step through: the commits, oldest first, then the uncommitted changes. */
export function previewSteps(state: Pick<PRPreviewState, 'commits' | 'workingFiles'>): string[] {
  const hashes = state.commits.map((c) => c.hash)
  return state.workingFiles.length > 0 ? [...hashes, WORKING_CHANGES_HASH] : hashes
}

async function loadComparison(repoPath: string, branch: string) {
  const [committedFiles, compareDiff, commits, workingFiles, workingDiff] = await Promise.all([
    window.api.git.compareFiles(repoPath, branch),
    window.api.git.compareDiff(repoPath, branch),
    window.api.git.compareCommits(repoPath, branch),
    window.api.git.workingFilesPR(repoPath),
    window.api.git.workingDiff(repoPath),
  ])
  return {
    files: mergeFiles(committedFiles, workingFiles),
    fullDiff: [compareDiff, workingDiff].filter(Boolean).join('\n'),
    workingDiff: workingDiff || null,
    workingFiles,
    // Git lists the newest first; a review reads from the start.
    commits: [...commits].reverse(),
  }
}

const NOTHING_LOADED = {
  files: [],
  fullDiff: null,
  workingDiff: null,
  workingFiles: [],
  commits: [],
  selectedFilePath: null,
  selectedCommitHash: null,
  commitDiff: null,
  commitFiles: [],
} satisfies Partial<PRPreviewState>

const SAVED_BRANCHES_KEY = 'codecrucible-pr-preview-branches'

function loadSavedBranches(): Record<string, string> {
  try {
    const raw = localStorage.getItem(SAVED_BRANCHES_KEY)
    return raw ? JSON.parse(raw) : {}
  } catch {
    return {}
  }
}

function saveBranchForSession(sessionId: string, branch: string) {
  const all = loadSavedBranches()
  all[sessionId] = branch
  localStorage.setItem(SAVED_BRANCHES_KEY, JSON.stringify(all))
}

function clearBranchForSession(sessionId: string) {
  const all = loadSavedBranches()
  delete all[sessionId]
  localStorage.setItem(SAVED_BRANCHES_KEY, JSON.stringify(all))
}

export function getSavedBranchForSession(sessionId: string): string | null {
  return loadSavedBranches()[sessionId] ?? null
}

export const usePRPreviewStore = create<PRPreviewState>((set, get) => {
  const toastError = (err: unknown) => {
    const message = err instanceof Error ? err.message : String(err)
    const { toasts, addToast } = useToastStore.getState()
    // Errors stay up, and a poll that keeps failing would stack them.
    if (!toasts.some((t) => t.message === message)) addToast('error', message)
  }

  const step = async (repoPath: string, by: 1 | -1) => {
    const { selectedCommitHash, selectCommit } = get()
    const steps = previewSteps(get())
    const to = (selectedCommitHash ? steps.indexOf(selectedCommitHash) : -1) + by
    if (to >= 0 && to < steps.length) await selectCommit(repoPath, steps[to])
    // Back from the first commit is the whole comparison.
    else if (to === -1 && selectedCommitHash) await selectCommit(repoPath, null)
  }

  return {
    active: false,
    baseBranch: null,
    sessionId: null,
    ...NOTHING_LOADED,
    viewMode: 'single',
    loading: false,
    refreshing: false,

    activate: async (repoPath, branch, sessionId) => {
      set({ active: true, loading: true, sessionId: sessionId ?? null })
      if (sessionId) saveBranchForSession(sessionId, branch)
      await get().setBaseBranch(repoPath, branch)
    },

    deactivate: (sessionId) => {
      if (sessionId) clearBranchForSession(sessionId)
      set({ active: false, baseBranch: null, sessionId: null, ...NOTHING_LOADED, loading: false })
    },

    setBaseBranch: async (repoPath, branch) => {
      const { sessionId } = get()
      if (sessionId) saveBranchForSession(sessionId, branch)
      set({ baseBranch: branch, loading: true, ...NOTHING_LOADED })
      // The user can pick another branch, or another session, before this ends.
      const current = () => get().baseBranch === branch && get().sessionId === sessionId
      try {
        const loaded = await loadComparison(repoPath, branch)
        if (current()) set({ ...loaded, selectedFilePath: loaded.files[0]?.path ?? null, loading: false })
      } catch (err) {
        if (!current()) return
        toastError(err)
        set({ loading: false })
      }
    },

    selectFile: (filePath) => set({ selectedFilePath: filePath }),

    selectCommit: async (repoPath, hash) => {
      if (hash === null || hash === WORKING_CHANGES_HASH) {
        const { workingDiff } = get()
        set({ selectedCommitHash: hash, commitDiff: hash === null ? null : workingDiff, commitFiles: [] })
        set({ selectedFilePath: listedFiles(get())[0]?.path ?? null })
        return
      }
      set({ selectedCommitHash: hash, commitDiff: null, commitFiles: [], selectedFilePath: null })
      try {
        const commitDiff = await window.api.git.commitFullDiff(repoPath, hash)
        if (get().selectedCommitHash !== hash) return
        const commitFiles = parseDiffFiles(commitDiff)
        set({ commitDiff, commitFiles, selectedFilePath: commitFiles[0]?.path ?? null })
      } catch (err) {
        toastError(err)
      }
    },

    nextCommit: (repoPath) => step(repoPath, 1),
    prevCommit: (repoPath) => step(repoPath, -1),

    setViewMode: (mode) => set({ viewMode: mode }),

    refresh: async (repoPath) => {
      const { baseBranch, sessionId } = get()
      if (!baseBranch) return
      set({ refreshing: true })
      try {
        const loaded = await loadComparison(repoPath, baseBranch)
        const state = get()
        if (state.baseBranch !== baseBranch || state.sessionId !== sessionId) return
        set({
          ...loaded,
          files: keepIfEqual(state.files, loaded.files),
          workingFiles: keepIfEqual(state.workingFiles, loaded.workingFiles),
          commits: keepIfEqual(state.commits, loaded.commits),
          commitDiff:
            state.selectedCommitHash === WORKING_CHANGES_HASH ? loaded.workingDiff : state.commitDiff,
        })
      } catch (err) {
        toastError(err)
      } finally {
        set({ refreshing: false })
      }
    },
  }
})
