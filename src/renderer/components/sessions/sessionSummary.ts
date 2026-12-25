import { EFFORT_LABELS, type PullRequest, type Session, type SessionStatus, type SessionUsage } from '../../../shared/types'
import type { CloudNotice } from '../../../shared/cloud-session'
import { sessionNameSlug } from '../../../shared/branch-name'
import { formatMoney } from '../../lib/money'
import { absoluteTime } from '../../lib/time'
import { prStateInfo } from '../pullrequests/PRStateIcon'

export const STATUS_LABEL: Record<SessionStatus, string> = {
  running: 'Working',
  attention: 'Needs you',
  completed: 'Finished',
}

/** One line: "Title — body", or whichever of the two there is. */
export const cloudNoticeText = (n: Pick<CloudNotice, 'title' | 'body'>): string =>
  n.title && n.body ? `${n.title} — ${n.body}` : n.title || n.body

/** Whether the branch says anything the name doesn't: `session/fix-x` for "fix-x" doesn't. */
export function branchSaysMore(session: Pick<Session, 'name' | 'branchName'>): boolean {
  if (!session.branchName) return false
  const slug = sessionNameSlug(session.name)
  return session.branchName !== slug && session.branchName.replace(/^[^/]+\//, '') !== slug
}

const CI_LABEL: Record<PullRequest['ciStatus'], string | null> = {
  success: 'checks passed',
  failure: 'checks failed',
  pending: 'checks running',
  none: null,
}

interface SummaryInput {
  session: Session
  status: SessionStatus | null
  pr?: PullRequest
  notice?: CloudNotice | null
  repoBranch?: string | null
  isOpenedAsMain?: boolean
  /** The model's display name. */
  model?: string
  usage?: SessionUsage
}

/** The row as a sentence, for screen readers. */
export function sessionLabel({ session, status, pr, notice, isOpenedAsMain }: SummaryInput): string {
  return [
    session.name,
    status && STATUS_LABEL[status].toLowerCase(),
    notice && cloudNoticeText(notice),
    pr && `pull request #${pr.number} ${prStateInfo(pr).label.toLowerCase()}`,
    pr && pr.state !== 'MERGED' && CI_LABEL[pr.ciStatus],
    session.location === 'cloud' && 'cloud',
    session.repoRoot && 'no worktree',
    isOpenedAsMain && 'open in the main checkout',
  ]
    .filter(Boolean)
    .join(', ')
}

/** Everything the row leaves out, one fact a line. */
export function sessionTooltip({ session, status, pr, repoBranch, model, usage }: SummaryInput): string {
  const effort = session.visualAgents?.agent?.effort ?? session.effort
  const cost = usage?.cost.totalCostUsd
  const agent = [model, effort && `${EFFORT_LABELS[effort]} effort`, cost ? `${formatMoney(cost)} so far` : null]
    .filter(Boolean)
    .join(' · ')
  const active = session.lastActiveAt ? absoluteTime(session.lastActiveAt) : ''
  return [
    status && STATUS_LABEL[status],
    pr && `#${pr.number} ${pr.title}`,
    session.branchName ? `Branch: ${session.branchName}` : session.repoRoot && repoBranch ? `Main checkout, on ${repoBranch}` : null,
    agent,
    session.notionTicket && `Ticket: ${session.notionTicket.title}`,
    session.dispatchedBy && `Started by ${session.dispatchedBy.name}`,
    active && `Last active ${active}`,
  ]
    .filter(Boolean)
    .join('\n')
}
