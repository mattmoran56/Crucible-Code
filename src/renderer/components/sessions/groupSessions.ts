import type { PullRequest, Session } from '../../../shared/types'
import { sessionPullRequest } from '../../../shared/session-pr'
import type { SessionSortKey } from '../../stores/sessionViewStore'

export function sortSessions(sessions: Session[], sortBy: SessionSortKey): Session[] {
  const time = (iso: string | undefined) => (iso ? Date.parse(iso) || 0 : 0)
  const compare: Record<SessionSortKey, (a: Session, b: Session) => number> = {
    recent: (a, b) => time(b.lastActiveAt ?? b.createdAt) - time(a.lastActiveAt ?? a.createdAt),
    created: (a, b) => time(b.createdAt) - time(a.createdAt),
    name: (a, b) => a.name.localeCompare(b.name),
  }
  return [...sessions].sort(compare[sortBy])
}

export const MERGED_GROUP = 'Merged PR'

/** Sessions by what their pull request is up to; empty groups are left out. */
export function groupByPRStatus(sessions: Session[], pullRequests: PullRequest[]): { label: string; sessions: Session[] }[] {
  const groups: Record<string, Session[]> = { 'No PR': [], 'Draft PR': [], 'Open PR': [], [MERGED_GROUP]: [] }
  for (const session of sessions) {
    const pr = sessionPullRequest(session, pullRequests)
    const label = !pr ? 'No PR' : pr.state === 'MERGED' ? MERGED_GROUP : pr.isDraft ? 'Draft PR' : 'Open PR'
    groups[label].push(session)
  }
  return Object.entries(groups)
    .filter(([, members]) => members.length > 0)
    .map(([label, members]) => ({ label, sessions: members }))
}

/**
 * Sessions whose pull request has merged, so nothing is left to do in them. A
 * repo-root session isn't tied to its PR's branch: it stays after the merge.
 */
export function mergedSessions(sessions: Session[], pullRequests: PullRequest[]): { session: Session; pr: PullRequest }[] {
  return sessions.flatMap((session) => {
    const pr = session.repoRoot ? undefined : sessionPullRequest(session, pullRequests)
    return pr?.state === 'MERGED' ? [{ session, pr }] : []
  })
}
