import React from 'react'
import type { ReviewLoopPhase, ReviewLoopState, ReviewLoopStatus, ReviewLoopStopReason } from '../../../shared/types'
import { formatDuration } from '../../lib/time'
import { useNow } from '../../hooks/useNow'
import { Badge, Banner, Button, PanelHeader, type Tone } from '../ui'
import { findingsText, loopFindings } from './findings'

const PHASE_NOW: Record<ReviewLoopPhase, string> = {
  idle: 'Starting',
  review: 'Reviewing',
  triage: 'Triaging',
  fix: 'Fixing',
  'pr-update': 'Updating pull request',
  cooldown: 'Between rounds',
}

const STATUS_TONE: Record<ReviewLoopStatus, Tone> = {
  idle: 'neutral',
  running: 'accent',
  completed: 'success',
  cancelled: 'neutral',
  error: 'danger',
}

const STOPPED: Record<ReviewLoopStopReason, string> = {
  converged: 'Nothing left to fix',
  maxIterations: 'Round limit reached',
  cancelled: 'Cancelled',
  error: 'Failed',
}

const STATUS_WORD: Record<Exclude<ReviewLoopStatus, 'running'>, string> = {
  idle: 'Not started',
  completed: 'Finished',
  cancelled: 'Cancelled',
  error: 'Failed',
}

/** How the loop is going, in one line. */
export function LoopSummary({
  state,
  maxRounds,
  onStart,
  onCancel,
}: {
  state: ReviewLoopState
  maxRounds: number
  /** Absent when the loop is turned off for the project. */
  onStart?: () => void
  onCancel: () => void
}) {
  const running = state.status === 'running'
  const now = useNow(1000, running)
  const end = state.endedAt ? Date.parse(state.endedAt) : running ? now : null

  // The cap may have been lowered in settings since this run started.
  const round = Math.max(1, state.iteration)
  const rounds = running
    ? `Round ${round} of ${Math.max(round, maxRounds)}`
    : `${state.rounds.length} ${state.rounds.length === 1 ? 'round' : 'rounds'}`
  const facts = [
    rounds,
    state.startedAt && end !== null ? formatDuration(end - Date.parse(state.startedAt)) : '',
    findingsText(loopFindings(state.rounds)),
  ].filter(Boolean)

  // Running out of rounds isn't success: there may be more to fix.
  const tone = state.stopReason === 'maxIterations' ? 'warning' : STATUS_TONE[state.status]
  const word = running
    ? PHASE_NOW[state.currentPhase]
    : state.stopReason
      ? STOPPED[state.stopReason]
      : STATUS_WORD[state.status as Exclude<ReviewLoopStatus, 'running'>]

  return (
    <>
      <PanelHeader
        className="bg-bg-secondary"
        title="Review loop"
        meta={
          <span className="flex items-center gap-2 tabular-nums">
            <Badge tone={tone}>{word}</Badge>
            <span className="truncate">{facts.join(' · ')}</span>
          </span>
        }
        actions={
          running ? (
            <Button variant="secondary" size="sm" onClick={onCancel}>
              Cancel
            </Button>
          ) : onStart ? (
            <Button variant="secondary" size="sm" onClick={onStart}>
              Start again
            </Button>
          ) : null
        }
      />
      {state.errorMessage ? (
        <Banner tone="danger" edge role="alert">
          {state.errorMessage}
        </Banner>
      ) : null}
    </>
  )
}
