import React, { useEffect, useState } from 'react'
import { useTerminalStore } from '../../stores/terminalStore'
import { useSessionStore } from '../../stores/sessionStore'
import { useProjectStore } from '../../stores/projectStore'
import { usePRStore } from '../../stores/prStore'
import { sessionPullRequest } from '../../../shared/session-pr'
import { Button, EmptyState, Spinner } from '../ui'
import { ReviewIcon } from '../ui/icons'
import { TerminalView } from './TerminalView'

/** `<session key>:<PR number>` of every review started. Outlives the panel, so none runs twice. */
const launched = new Set<string>()

/** Each review is a whole xterm kept until the app quits; past this many the oldest go. */
const MAX_REVIEW_TERMINALS = 5

/** How long to wait for a prompt before typing anyway. */
const PROMPT_TIMEOUT_MS = 10_000

interface Review {
  /** The session, or a stand-in for a PR opened on its own. */
  key: string
  name: string
  cwd: string
  /** Where its status is reported. */
  contextId: string
  prNumber: number
}

/** Opens a terminal for the review and types `/review` once Claude is listening. */
async function launchReview({ key, name, cwd, contextId, prNumber }: Review): Promise<void> {
  const { spawnTerminal, enforceReviewCap } = useTerminalStore.getState()
  const terminalId = await spawnTerminal(key, name, cwd, 'review', false, contextId, 'review')

  // An evicted review may be opened again, and then has to start over.
  void enforceReviewCap(MAX_REVIEW_TERMINALS, key).then((evicted) => {
    for (const run of [...launched]) {
      if (evicted.some((gone) => run.startsWith(`${gone}:`))) launched.delete(run)
    }
  })

  // Not tied to the panel: leaving the tab before the prompt must not lose the command.
  const send = () => {
    unsubscribe()
    clearTimeout(timeout)
    window.api.terminal.write(terminalId, `/review ${prNumber}\r`)
  }
  const timeout = setTimeout(send, PROMPT_TIMEOUT_MS)
  const unsubscribe = window.api.terminal.onData((id, data) => {
    if (id !== terminalId || !/[>$]/.test(data)) return
    unsubscribe()
    clearTimeout(timeout)
    setTimeout(send, 100)
  })
}

/**
 * A `/review` of the open pull request. Opening the tab starts it: reviews
 * cost money, so nothing may run while `visible` is false.
 */
export function ReviewTerminalPanel({ visible }: { visible: boolean }) {
  const { activeSessionId, activePRNumber, sessions } = useSessionStore()
  const { projects, activeProjectId } = useProjectStore()
  const { terminals, getTerminal } = useTerminalStore()
  const { pullRequests } = usePRStore()

  const session = sessions.find((s) => s.id === activeSessionId)
  const prNumber = activePRNumber ?? sessionPullRequest(session, pullRequests)?.number ?? null
  // A PR opened on its own has no checkout: it is reviewed from the main repo, through gh.
  const cwd = session?.worktreePath ?? projects.find((p) => p.id === activeProjectId)?.repoPath
  const key = activeSessionId ?? (prNumber != null ? `pr-review-${prNumber}` : null)

  const run = key && prNumber != null ? `${key}:${prNumber}` : null
  const [failed, setFailed] = useState<string | null>(null)

  useEffect(() => {
    if (!visible || !cwd || !key || prNumber == null || !run) return
    if (launched.has(run) || failed === run) return
    launched.add(run)
    if (getTerminal(key, 'review')) return
    void launchReview({
      key,
      name: session?.name ?? `PR #${prNumber}`,
      cwd,
      contextId: activeSessionId ?? `__pr__:${prNumber}`,
      prNumber,
    }).catch(() => {
      launched.delete(run)
      setFailed(run)
    })
  }, [visible, cwd, key, prNumber, run, failed, session?.name, activeSessionId, getTerminal])

  if (prNumber == null) {
    return (
      <EmptyState
        icon={ReviewIcon}
        title="No pull request to review"
        description="Once this branch has a pull request, opening this tab has Claude review it."
      />
    )
  }

  if (failed === run) {
    return (
      <EmptyState
        icon={ReviewIcon}
        title="The review didn't start"
        description="Its terminal couldn't be opened."
        action={
          <Button variant="secondary" onClick={() => setFailed(null)}>
            Try again
          </Button>
        }
      />
    )
  }

  const reviews = Object.values(terminals).filter((t) => t.mode === 'review')
  return (
    <div className="relative min-h-0 flex-1">
      {reviews.some((t) => t.sessionId === key) ? null : (
        <div className="flex h-full items-center justify-center gap-2 text-sm text-text-muted">
          <Spinner /> Starting the review
        </div>
      )}
      {reviews.map((t) => (
        <TerminalView
          key={t.terminalId}
          terminalId={t.terminalId}
          sessionId={t.sessionId}
          sessionName={t.sessionName}
          visible={visible && t.sessionId === key}
        />
      ))}
    </div>
  )
}
