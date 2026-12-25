import { useCallback, useEffect, useRef, useState } from 'react'
import type { Project } from '../../shared/types'
import { usePRReviewStore } from '../stores/prReviewStore'
import { usePRStore } from '../stores/prStore'
import { useSessionStore } from '../stores/sessionStore'

export const PR_POLL_INTERVAL = 30_000

async function refreshPullRequests({ id, repoPath }: Project): Promise<void> {
  // An agent that switched its worktree to a branch of its own still finds
  // its PR: the session follows the branch the worktree is really on.
  await useSessionStore.getState().followWorktreeBranches(id).catch(() => {})
  await usePRStore.getState().loadPRs(repoPath)
  // The list includes merged PRs; only open ones keep a leftover PR worktree.
  const { currentRepoPath, pullRequests } = usePRStore.getState()
  if (currentRepoPath !== repoPath) return
  const open = pullRequests.filter((pr) => pr.state === 'OPEN').map((pr) => pr.number)
  await useSessionStore.getState().reconcilePRWorktrees(repoPath, open)
}

/**
 * Keeps the active project's pull requests current: on opening it, every
 * PR_POLL_INTERVAL while the window is visible, and on demand.
 */
export function usePullRequestPolling(project: Project | undefined) {
  const [refreshing, setRefreshing] = useState(false)
  const timer = useRef<ReturnType<typeof setInterval> | null>(null)
  const current = useRef(project)
  current.current = project

  const startTimer = useCallback(() => {
    if (timer.current) clearInterval(timer.current)
    timer.current = setInterval(() => {
      if (document.hidden || !current.current) return
      refreshPullRequests(current.current).catch(() => {})
    }, PR_POLL_INTERVAL)
  }, [])

  useEffect(() => {
    if (!project) {
      usePRStore.getState().clear()
      return
    }
    refreshPullRequests(project).catch(() => {})
    void usePRStore.getState().loadSeenPRs(project.id)
    void usePRStore.getState().loadCurrentUser(project.repoPath)
    startTimer()
    return () => {
      if (timer.current) clearInterval(timer.current)
    }
  }, [project?.id])

  /** Now, along with the PR open in the review panel; the next poll is a full interval away. */
  const refresh = useCallback(async () => {
    const target = current.current
    if (!target) return
    setRefreshing(true)
    startTimer()
    const review = usePRReviewStore.getState()
    await Promise.allSettled([
      refreshPullRequests(target),
      review.prNumber != null ? review.loadPR(target.repoPath, review.prNumber, target.id, true) : null,
    ])
    setRefreshing(false)
  }, [startTimer])

  return { refresh, refreshing }
}
