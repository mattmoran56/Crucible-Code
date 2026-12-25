import React from 'react'
import type { ReviewLoopRound } from '../../../shared/types'
import { formatDuration } from '../../lib/time'
import { Badge } from '../ui'
import { findingsText, roundFindings } from './findings'

function outcome(round: ReviewLoopRound): string {
  const findings = findingsText(roundFindings(round))
  if (findings || !round.endedAt) return findings
  // Without a fix phase the round changed nothing; that's what ends the loop.
  return round.phaseSlots.some((s) => s.phase === 'fix' && s.status === 'completed') ? '' : 'Nothing to fix'
}

/** A round in one line: which, what came of it, how long it took. */
export function RoundHeading({ round, active }: { round: ReviewLoopRound; active: boolean }) {
  return (
    <>
      <span className="shrink-0 text-sm font-medium text-text">Round {round.index}</span>
      {round.errorMessage ? <Badge tone="danger">Failed</Badge> : null}
      {active ? null : <span className="min-w-0 truncate text-xs text-text-muted">{outcome(round)}</span>}
      {round.endedAt ? (
        <span className="ml-auto shrink-0 text-xs tabular-nums text-text-muted">
          {formatDuration(Date.parse(round.endedAt) - Date.parse(round.startedAt))}
        </span>
      ) : null}
    </>
  )
}
