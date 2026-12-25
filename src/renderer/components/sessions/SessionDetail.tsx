import React from 'react'
import type { PullRequest, Session } from '../../../shared/types'
import type { CloudNotice } from '../../../shared/cloud-session'
import { cn } from '../../lib/cn'
import { usePRStore } from '../../stores/prStore'
import { CIIndicator } from '../pullrequests/CIIndicator'
import { PRStateIcon } from '../pullrequests/PRStateIcon'
import { reviewWord } from '../pullrequests/reviewSummary'
import { Badge, TONE_TEXT } from '../ui'
import {
  BellIcon,
  CloudIcon,
  CommentIcon,
  DispatchIcon,
  OrchestratorIcon,
  PullRequestIcon,
  RepoIcon,
  TicketIcon,
  type IconComponent,
} from '../ui/icons'
import { branchSaysMore, cloudNoticeText } from './sessionSummary'

interface DetailProps {
  session: Session
  pr?: PullRequest
  notice?: CloudNotice | null
  isOpenedAsMain: boolean
}

interface Trait {
  Icon: IconComponent
  /** Drawn beside the icon when the line has nothing else to say. */
  word: string
  label: string
}

/** What sets this session apart from a plain local one. */
function traits(session: Session): Trait[] {
  const found: Trait[] = []
  if (session.location === 'cloud') {
    found.push({ Icon: CloudIcon, word: 'Cloud', label: 'Running in Claude Code on the web' })
  }
  if (session.repoRoot) {
    found.push({
      Icon: RepoIcon,
      word: 'No worktree',
      label: 'Runs in the main checkout, with no worktree or branch of its own',
    })
  }
  if (session.mode === 'orchestrator' || session.cloudPending?.mode === 'orchestrator') {
    found.push({ Icon: OrchestratorIcon, word: 'Orchestrator', label: 'Orchestrator: works across branches' })
  }
  if (session.notionTicket) {
    const title = session.notionTicket.title || 'Untitled'
    found.push({ Icon: TicketIcon, word: title, label: `Notion ticket: ${title}` })
  }
  if (session.dispatchedBy) {
    const { name } = session.dispatchedBy
    found.push({ Icon: DispatchIcon, word: `From ${name}`, label: `Started by the agent in "${name}"` })
  }
  return found
}

function PRSummary({ pr }: { pr: PullRequest }) {
  const me = usePRStore((s) => s.currentUser)
  const number = (
    <span className="flex shrink-0 items-center gap-1 tabular-nums">
      <PRStateIcon pr={pr} size={12} />#{pr.number}
    </span>
  )
  if (pr.state === 'MERGED') {
    return (
      <>
        {number}
        <span className={TONE_TEXT.merged}>Merged</span>
      </>
    )
  }
  const review = reviewWord(pr, me)
  return (
    <>
      {number}
      <CIIndicator status={pr.ciStatus} />
      {review?.short ? (
        <span title={review.who} className={cn('truncate', TONE_TEXT[review.tone])}>
          {review.short}
        </span>
      ) : null}
      {pr.commentsCount > 0 ? (
        <span
          title={`${pr.commentsCount} ${pr.commentsCount === 1 ? 'comment' : 'comments'}`}
          className="flex shrink-0 items-center gap-0.5 tabular-nums"
        >
          <CommentIcon size={12} />
          {pr.commentsCount}
        </span>
      ) : null}
    </>
  )
}

export const sessionHasDetail = ({ session, pr, notice, isOpenedAsMain }: DetailProps): boolean =>
  !!notice ||
  isOpenedAsMain ||
  !!pr ||
  session.prNumber != null ||
  branchSaysMore(session) ||
  traits(session).length > 0

/**
 * A session row's second line: what claude.ai last said, or the pull request
 * (or the branch, before there is one) and what kind of session it is.
 */
export function SessionDetail({ session, pr, notice, isOpenedAsMain }: DetailProps) {
  if (notice) {
    return (
      <span
        data-testid="session-cloud-notice"
        title={`From Claude Code on the web: ${cloudNoticeText(notice)}`}
        className={cn('flex min-w-0 items-center gap-1', TONE_TEXT[notice.kind === 'completed' ? 'success' : 'warning'])}
      >
        <BellIcon size={12} />
        <span className="truncate">{cloudNoticeText(notice)}</span>
      </span>
    )
  }
  const showBranch = !pr && branchSaysMore(session)
  const alone = !isOpenedAsMain && !pr && session.prNumber == null && !showBranch
  return (
    <>
      {isOpenedAsMain ? (
        <Badge tone="accent" title="This session's branch is checked out in the main repository">
          Main checkout
        </Badge>
      ) : null}
      {pr ? <PRSummary pr={pr} /> : null}
      {!pr && session.prNumber != null ? (
        <span
          title="Assigned pull request, not among the open or recently merged ones"
          className="flex shrink-0 items-center gap-1 tabular-nums"
        >
          <PullRequestIcon size={12} />#{session.prNumber}
        </span>
      ) : null}
      {showBranch ? <span className="truncate font-mono">{session.branchName}</span> : null}
      {traits(session).map(({ Icon, word, label }, i) => {
        const spelled = alone && i === 0
        return (
          <span
            key={label}
            role="img"
            aria-label={label}
            title={label}
            className={cn('flex items-center gap-1', spelled ? 'min-w-0' : 'shrink-0')}
          >
            <Icon size={12} />
            {spelled ? <span className="truncate">{word}</span> : null}
          </span>
        )
      })}
    </>
  )
}
