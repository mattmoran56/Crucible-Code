import { useMemo } from 'react'
import { sessionPullRequest } from '../../../shared/session-pr'
import { usePRReviewStore } from '../../stores/prReviewStore'
import { usePRStore } from '../../stores/prStore'
import { useProjectStore } from '../../stores/projectStore'
import { useSessionStore } from '../../stores/sessionStore'

const useActiveProject = () => useProjectStore((s) => s.projects.find((p) => p.id === s.activeProjectId))

/** The pull request the PR tab is about: the one picked in the sidebar, else the open session's own. */
export function useActivePR() {
  const project = useActiveProject()
  const activePRNumber = useSessionStore((s) => s.activePRNumber)
  const session = useSessionStore((s) => s.sessions.find((x) => x.id === s.activeSessionId))
  const pullRequests = usePRStore((s) => s.pullRequests)
  const prNumber = activePRNumber ?? sessionPullRequest(session, pullRequests)?.number ?? null
  const pr = prNumber == null ? undefined : pullRequests.find((p) => p.number === prNumber)
  return { project, prNumber, pr }
}

/** The review store's writes, bound to the pull request on screen. */
export function usePRActions() {
  const project = useActiveProject()
  const prNumber = usePRReviewStore((s) => s.prNumber)
  const projectId = project?.id
  const repoPath = project?.repoPath

  return useMemo(() => {
    if (!projectId || !repoPath || prNumber == null) return null
    const store = usePRReviewStore.getState
    return {
      // These two reject when GitHub refuses, so the form keeps what was typed.
      addComment: async (path: string, startLine: number, endLine: number, side: 'LEFT' | 'RIGHT', body: string) => {
        const result = await store().addComment(repoPath, prNumber, body, path, startLine, endLine, side)
        if (!result.ok) throw new Error(result.error)
      },
      reply: async (rootCommentId: number, body: string) => {
        const result = await store().replyToThread(repoPath, prNumber, rootCommentId, body)
        if (!result.ok) throw new Error(result.error)
      },
      resolve: (threadId: string) => store().resolveThread(repoPath, prNumber, threadId),
      unresolve: (threadId: string) => store().unresolveThread(repoPath, prNumber, threadId),
      toggleViewed: (path: string) => store().toggleFileViewed(projectId, prNumber, path),
    }
  }, [projectId, repoPath, prNumber])
}

/** Files with a comment thread nobody has resolved. */
export function useUnresolvedFiles(): Set<string> {
  const threads = usePRReviewStore((s) => s.reviewThreads)
  return useMemo(() => new Set(threads.filter((t) => !t.isResolved).map((t) => t.path)), [threads])
}
