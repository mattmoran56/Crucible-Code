import type { ReviewLoopRound } from '../../../shared/types'

export interface Findings {
  found: number
  fixed: number
  skipped: number
}

/** What a round's review turned up. A finding counts as fixed once the fix phase has finished. */
export function roundFindings(round: ReviewLoopRound): Findings {
  const fixDone = round.phaseSlots.some((s) => s.phase === 'fix' && s.status === 'completed')
  return {
    found: round.rawIssues.length,
    fixed: fixDone ? round.triaged.filter((t) => t.decision === 'fix').length : 0,
    skipped: round.triaged.filter((t) => t.decision === 'skip' || t.decision === 'defer').length,
  }
}

export function loopFindings(rounds: ReviewLoopRound[]): Findings {
  return rounds.map(roundFindings).reduce(
    (a, b) => ({ found: a.found + b.found, fixed: a.fixed + b.fixed, skipped: a.skipped + b.skipped }),
    { found: 0, fixed: 0, skipped: 0 }
  )
}

/** "3 found, 2 fixed, 1 skipped". Empty when nothing was: only Pro reports structured findings. */
export function findingsText({ found, fixed, skipped }: Findings): string {
  if (found === 0) return ''
  return [`${found} found`, fixed > 0 && `${fixed} fixed`, skipped > 0 && `${skipped} skipped`]
    .filter(Boolean)
    .join(', ')
}
