import React, { useEffect } from 'react'
import { useReviewLoopStore } from '../../stores/reviewLoopStore'
import { useSessionStore } from '../../stores/sessionStore'
import { useProjectStore } from '../../stores/projectStore'
import { usePRStore } from '../../stores/prStore'
import type { ReviewLoopVariant } from '../../../shared/types'
import { sessionPullRequest } from '../../../shared/session-pr'
import { Button, EmptyState } from '../ui'
import { ReviewLoopIcon } from '../ui/icons'
import { LoopSummary } from './LoopSummary'
import { RoundList } from './RoundList'
import { EfficientLoop } from './EfficientLoop'

const INTRO: Record<ReviewLoopVariant, string> = {
  lite: 'Claude reviews this branch, decides what is worth fixing, then fixes, commits and pushes.',
  pro: 'Claude reviews this branch, triages each finding, then fixes, commits and pushes. What it skips is posted to the pull request.',
  efficient: 'A fresh Claude reviews this branch each round. One worker keeps its context and fixes, commits and pushes.',
}

export function ReviewLoopPanel({ visible = true }: { visible?: boolean }) {
  const { activeSessionId, sessions } = useSessionStore()
  const { projects, activeProjectId } = useProjectStore()
  const { pullRequests } = usePRStore()
  const { states, effectiveConfig, start, cancel, refreshState } = useReviewLoopStore()

  const session = sessions.find((s) => s.id === activeSessionId)
  const project = projects.find((p) => p.id === activeProjectId)
  const config = effectiveConfig(activeProjectId)
  const state = activeSessionId ? states[activeSessionId] : undefined

  useEffect(() => {
    if (activeSessionId) void refreshState(activeSessionId)
  }, [activeSessionId, refreshState])

  if (!visible) return null

  if (!session || !project) {
    return (
      <EmptyState
        icon={ReviewLoopIcon}
        title="No session selected"
        description="The review loop runs on a session's branch."
      />
    )
  }

  const sessionPR = sessionPullRequest(session, pullRequests)
  const baseBranch = session.baseBranch ?? sessionPR?.baseRefName ?? 'main'

  const handleStart = () =>
    void start({
      sessionId: session.id,
      worktreePath: session.worktreePath,
      branch: session.branchName,
      baseBranch,
      projectId: project.id,
      prNumber: sessionPR?.number ?? session.prNumber,
    })

  if (!state) {
    return config.enabled ? (
      <EmptyState
        icon={ReviewLoopIcon}
        title="Review and fix this branch"
        description={
          <>
            {INTRO[config.variant]} It repeats until {config.consecutiveCleanRounds} rounds in a row change nothing,
            or after {config.maxIterations} rounds.
          </>
        }
        action={<Button onClick={handleStart}>Start review loop</Button>}
      />
    ) : (
      <EmptyState
        icon={ReviewLoopIcon}
        title="The review loop is off for this project"
        description="Turn it on in Settings, under Review Loop."
      />
    )
  }

  const View = (state.variant ?? 'pro') === 'efficient' ? EfficientLoop : RoundList
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <LoopSummary
        state={state}
        maxRounds={config.maxIterations}
        onStart={config.enabled ? handleStart : undefined}
        onCancel={() => void cancel(session.id)}
      />
      {/* A new run starts with nothing expanded by hand. */}
      <View key={`${state.sessionId}:${state.startedAt}`} state={state} sessionName={session.name} />
    </div>
  )
}
