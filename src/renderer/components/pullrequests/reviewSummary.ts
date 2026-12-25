import type { PRReviewSummary } from '../../../shared/types'
import type { Tone } from '../ui'

interface Reviewed {
  reviews: PRReviewSummary[]
  requestedReviewers: string[]
}

export interface ReviewWord {
  text: string
  /** For narrow rows. Null when it is only the usual state of things. */
  short: string | null
  tone: Tone
  /** Who, for the tooltip. */
  who: string
}

const by = (reviews: PRReviewSummary[], state: PRReviewSummary['state']) =>
  reviews.filter((r) => r.state === state).map((r) => r.author)

/** Requested, and hasn't reviewed since. */
export function awaitingReview({ reviews, requestedReviewers }: Reviewed): string[] {
  const done = new Set(reviews.map((r) => r.author))
  return requestedReviewers.filter((login) => !done.has(login))
}

/** Where the review stands, in the words that decide what happens next. */
export function reviewWord(pr: Reviewed, me?: string | null): ReviewWord | null {
  const changes = by(pr.reviews, 'CHANGES_REQUESTED')
  if (changes.length) {
    return { text: 'Changes requested', short: 'Changes', tone: 'danger', who: `Changes requested by ${changes.join(', ')}` }
  }
  const awaiting = awaitingReview(pr)
  if (me && awaiting.includes(me)) {
    return { text: 'Review requested', short: 'Your review', tone: 'warning', who: 'Your review is requested' }
  }
  const approved = by(pr.reviews, 'APPROVED')
  if (approved.length) {
    return { text: 'Approved', short: 'Approved', tone: 'success', who: `Approved by ${approved.join(', ')}` }
  }
  if (awaiting.length) {
    return { text: 'Awaiting review', short: null, tone: 'neutral', who: `Waiting for ${awaiting.join(', ')}` }
  }
  return null
}
