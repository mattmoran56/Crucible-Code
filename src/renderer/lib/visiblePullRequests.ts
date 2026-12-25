import type { PullRequest } from '../../shared/types'
import type { PersonFilter, PRRepoView } from '../stores/prViewStore'

/** The PRs a repo's sort and filter settings let through, in order. */
export function visiblePullRequests(
  pullRequests: PullRequest[],
  view: PRRepoView,
  me: string | null,
  seen: number[]
): PullRequest[] {
  const matches = (filter: PersonFilter, logins: string[]): boolean => {
    if (filter.kind === 'anyone') return true
    if (filter.kind === 'me') return me != null && logins.includes(me)
    return logins.includes(filter.login)
  }
  const compare: Record<PRRepoView['sortBy'], (a: PullRequest, b: PullRequest) => number> = {
    number: (a, b) => b.number - a.number,
    updated: (a, b) => b.updatedAt.localeCompare(a.updatedAt),
    created: (a, b) => b.createdAt.localeCompare(a.createdAt),
  }
  return pullRequests
    .filter(
      (pr) =>
        (pr.isDraft ? view.status.draft : view.status.ready) &&
        view.ci[pr.ciStatus] &&
        !(view.unseenOnly && seen.includes(pr.number)) &&
        matches(view.assignee, pr.assignees) &&
        matches(view.author, [pr.author]) &&
        matches(view.reviewer, pr.requestedReviewers)
    )
    .sort(compare[view.sortBy])
}
