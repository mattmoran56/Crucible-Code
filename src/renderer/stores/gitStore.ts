import { create } from 'zustand'
import type { Commit, FileDiff } from '../../shared/types'
import { keepIfEqual } from '../lib/keepIfEqual'

/** Stands in for a commit hash where the uncommitted changes are meant. */
export const WORKING_CHANGES_HASH = 'WORKING_CHANGES'

interface CommitStatuses {
  unpushedHashes: string[]
  newBranchHashes: string[]
}

interface GitState {
  /** The worktree everything below was read from. */
  repoPath: string | null
  commits: Commit[]
  selectedCommitHash: string | null
  changedFiles: FileDiff[]
  selectedFilePath: string | null
  filePatch: string | null
  loading: boolean
  workingFiles: FileDiff[]
  commitStatuses: CommitStatuses
  /** Show another worktree: drops what belonged to the last one. */
  open: (repoPath: string) => void
  /** Reload everything, and select something if nothing (valid) is selected. */
  refresh: (repoPath: string) => Promise<void>
  loadCommits: (repoPath: string) => Promise<void>
  loadWorkingFiles: (repoPath: string) => Promise<void>
  loadCommitStatuses: (repoPath: string) => Promise<void>
  selectCommit: (repoPath: string, hash: string) => Promise<void>
  selectFile: (repoPath: string, commitHash: string, filePath: string) => Promise<void>
}

const EMPTY = {
  repoPath: null,
  commits: [],
  selectedCommitHash: null,
  changedFiles: [],
  selectedFilePath: null,
  filePatch: null,
  workingFiles: [],
  commitStatuses: { unpushedHashes: [], newBranchHashes: [] },
} satisfies Partial<GitState>

const loadPatch = (repoPath: string, commitHash: string, filePath: string): Promise<string> =>
  commitHash === WORKING_CHANGES_HASH
    ? window.api.git.workingFileDiff(repoPath, filePath)
    : window.api.git.fileDiff(repoPath, commitHash, filePath)

export const useGitStore = create<GitState>((set, get) => {
  /** The user has moved to another worktree since this load began. */
  const moved = (repoPath: string) => {
    const current = get().repoPath
    return current !== null && current !== repoPath
  }
  const isSelected = (commitHash: string, filePath: string) =>
    get().selectedCommitHash === commitHash && get().selectedFilePath === filePath

  return {
    ...EMPTY,
    loading: false,

    open: (repoPath) => {
      if (get().repoPath !== repoPath) set({ ...EMPTY, repoPath })
    },

    refresh: async (repoPath) => {
      const { loadCommits, loadWorkingFiles, loadCommitStatuses } = get()
      // One failing (no commits yet, no remote) must not hide the others.
      await Promise.allSettled([
        loadCommits(repoPath),
        loadWorkingFiles(repoPath),
        loadCommitStatuses(repoPath),
      ])
      if (moved(repoPath)) return
      const { selectedCommitHash, commits, workingFiles, selectCommit } = get()
      const valid =
        selectedCommitHash === WORKING_CHANGES_HASH || commits.some((c) => c.hash === selectedCommitHash)
      if (valid) return
      const hash = workingFiles.length > 0 ? WORKING_CHANGES_HASH : commits[0]?.hash
      if (hash) await selectCommit(repoPath, hash)
    },

    loadCommits: async (repoPath) => {
      if (get().commits.length === 0) set({ loading: true })
      try {
        const commits = await window.api.git.log(repoPath)
        if (!moved(repoPath)) set((s) => ({ commits: keepIfEqual(s.commits, commits) }))
      } finally {
        if (get().loading) set({ loading: false })
      }
    },

    loadWorkingFiles: async (repoPath) => {
      const next = await window.api.git.workingFiles(repoPath)
      if (moved(repoPath)) return
      const workingFiles = keepIfEqual(get().workingFiles, next)
      set({ workingFiles })
      if (get().selectedCommitHash !== WORKING_CHANGES_HASH) return

      set({ changedFiles: workingFiles })
      const { selectedFilePath, selectFile } = get()
      if (selectedFilePath && workingFiles.some((f) => f.filePath === selectedFilePath)) {
        const patch = await loadPatch(repoPath, WORKING_CHANGES_HASH, selectedFilePath)
        // The same text again leaves the diff on screen untouched.
        if (isSelected(WORKING_CHANGES_HASH, selectedFilePath)) set({ filePatch: patch })
      } else if (workingFiles.length > 0) {
        await selectFile(repoPath, WORKING_CHANGES_HASH, workingFiles[0].filePath)
      } else {
        set({ selectedFilePath: null, filePatch: null })
      }
    },

    loadCommitStatuses: async (repoPath) => {
      const commitStatuses = await window.api.git.commitStatuses(repoPath)
      if (!moved(repoPath)) set((s) => ({ commitStatuses: keepIfEqual(s.commitStatuses, commitStatuses) }))
    },

    selectCommit: async (repoPath, hash) => {
      const working = hash === WORKING_CHANGES_HASH
      set({
        selectedCommitHash: hash,
        changedFiles: working ? get().workingFiles : [],
        selectedFilePath: null,
        filePatch: null,
      })
      if (!working) {
        const changedFiles = await window.api.git.diff(repoPath, hash)
        // A slow answer must not land under a commit picked since.
        if (get().selectedCommitHash !== hash) return
        set({ changedFiles })
      }
      const first = get().changedFiles[0]
      if (first && !get().selectedFilePath) await get().selectFile(repoPath, hash, first.filePath)
    },

    selectFile: async (repoPath, commitHash, filePath) => {
      set({ selectedCommitHash: commitHash, selectedFilePath: filePath, filePatch: null })
      const filePatch = await loadPatch(repoPath, commitHash, filePath)
      if (isSelected(commitHash, filePath)) set({ filePatch })
    },
  }
})
