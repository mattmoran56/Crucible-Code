import type { PRCheck, PRDetail, PullRequest } from '../../../shared/types'
import type { Tone } from '../ui'
import { groupChecks } from './checks'
import { awaitingReview, reviewWord } from './reviewSummary'

export type Mergeable = 'MERGEABLE' | 'CONFLICTING' | 'UNKNOWN'

export interface MergeReadiness {
  /** Approved, passing and mergeable: merging is the next thing to do. */
  ready: boolean
  /** GitHub would accept a merge, ready or not. */
  canMerge: boolean
  /** What is in the way, in words, worst first. */
  blockers: Array<{ text: string; tone: Tone }>
}

const plural = (n: number, noun: string) => `${n} ${noun}${n === 1 ? '' : 's'}`

export function mergeReadiness({
  pr,
  detail,
  checks,
  mergeable,
}: {
  pr: Pick<PullRequest, 'state' | 'isDraft'> | undefined
  detail: PRDetail | null
  checks: PRCheck[]
  mergeable: Mergeable
}): MergeReadiness {
  if (pr?.state === 'MERGED') return { ready: false, canMerge: false, blockers: [] }

  const hard: MergeReadiness['blockers'] = []
  if (pr?.isDraft) hard.push({ text: 'Still a draft', tone: 'neutral' })
  if (mergeable === 'CONFLICTING') {
    hard.push({ text: `Conflicts with ${detail?.baseRefName ?? 'the base branch'}`, tone: 'danger' })
  } else if (mergeable === 'UNKNOWN') {
    hard.push({ text: 'GitHub is checking for conflicts', tone: 'neutral' })
  }

  const soft: MergeReadiness['blockers'] = []
  const { failed, running } = groupChecks(checks)
  if (failed.length) soft.push({ text: `${plural(failed.length, 'check')} didn’t pass`, tone: 'danger' })
  if (running.length) soft.push({ text: `${plural(running.length, 'check')} running`, tone: 'accent' })
  if (detail) {
    const review = reviewWord(detail)
    const awaiting = awaitingReview(detail)
    if (review?.tone === 'danger') soft.push({ text: review.who, tone: 'danger' })
    else if (review?.tone !== 'success') {
      soft.push({
        text: awaiting.length ? `Waiting for ${awaiting.join(', ')} to review` : 'No approval yet',
        tone: 'neutral',
      })
    }
  }

  const blockers = [...hard, ...soft]
  return { ready: blockers.length === 0, canMerge: hard.length === 0, blockers }
}
