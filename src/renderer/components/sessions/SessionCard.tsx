import React, { useState } from 'react'
import type { Session, PullRequest, SessionStatus } from '../../../shared/types'
import type { CloudNotice } from '../../../shared/cloud-session'
import { useUsageStore } from '../../stores/usageStore'
import { relativeTime } from '../../lib/time'
import { modelLabel } from '../visual-agent/ModelPicker'
import { DropdownMenu, IconButton, Spinner, StatusDot, type MenuItem } from '../ui'
import { CheckIcon, MoreIcon, TicketIcon, TrashIcon } from '../ui/icons'
import { AssignPRDialog } from './AssignPRDialog'
import { DeleteSessionDialog, RenameSessionDialog } from './SessionDialogs'
import { SessionDetail, sessionHasDetail } from './SessionDetail'
import { SessionRow } from './SessionRow'
import { sessionLabel, sessionTooltip, STATUS_LABEL } from './sessionSummary'

interface Props {
  session: Session
  isActive: boolean
  isOpenedAsMain: boolean
  status: SessionStatus | null
  pr?: PullRequest
  /** The main checkout's branch, which is what a repo-root agent works on. */
  repoBranch?: string | null
  onClick: () => void
  onOpenAsMainBranch: () => void
  /** `deleteRemoteBranch` is only offered for cloud (or teleported) sessions. */
  onDelete: (opts?: { deleteRemoteBranch?: boolean }) => void
  onRename: (newName: string) => Promise<void>
  /** PRs to pick from. Only for a repo-root session: a worktree session's PR comes from its branch. */
  assignablePRs?: PullRequest[]
  /** Assign a PR to the session, or with `null` clear it. */
  onAssignPR?: (prNumber: number | null) => Promise<void>
  /** The latest notification the session's claude.ai page raised (cloud sessions). */
  notice?: CloudNotice | null
}

function StatusIndicator({ status }: { status: SessionStatus | null }) {
  if (!status) return null
  const label = STATUS_LABEL[status]
  if (status === 'running') return <Spinner label={label} className="text-accent" />
  if (status === 'completed') return <CheckIcon size={12} strokeWidth={2.5} aria-label={label} className="text-success" />
  return <StatusDot tone="warning" label={label} className="size-2" />
}

export function SessionCard({
  session,
  isActive,
  isOpenedAsMain,
  status,
  pr,
  repoBranch,
  onClick,
  onOpenAsMainBranch,
  onDelete,
  onRename,
  assignablePRs,
  onAssignPR,
  notice,
}: Props) {
  const [dialog, setDialog] = useState<'rename' | 'assign' | 'delete' | null>(null)
  const close = () => setDialog(null)
  const usage = useUsageStore((s) => s.sessionUsages[session.id])
  const modelId = session.visualAgents?.agent?.model
  const facts = { session, status, pr, notice, repoBranch, isOpenedAsMain, usage, model: modelId && modelLabel(modelId) }

  const items: MenuItem[] = []
  if (!isOpenedAsMain && !session.repoRoot) items.push({ label: 'Open as main branch', onClick: onOpenAsMainBranch })
  if (session.notionTicket) {
    const { url } = session.notionTicket
    items.push({ label: 'Open Notion ticket', icon: TicketIcon, onClick: () => window.api.notion.openTicket(url) })
  }
  if (onAssignPR) {
    const assigned = session.prNumber != null
    items.push({
      label: assigned ? 'Change pull request…' : 'Assign pull request…',
      onClick: () => setDialog('assign'),
    })
    if (assigned) items.push({ label: 'Unassign pull request', onClick: () => void onAssignPR(null) })
  }
  items.push({ label: 'Rename…', onClick: () => setDialog('rename'), separatorAfter: true })
  items.push({ label: 'Delete…', icon: TrashIcon, variant: 'danger', onClick: () => setDialog('delete') })

  const detail = { session, pr, notice, isOpenedAsMain }

  return (
    <>
      <SessionRow
        name={session.name}
        label={sessionLabel(facts)}
        tooltip={sessionTooltip(facts)}
        selected={isActive}
        onClick={onClick}
        indicator={<StatusIndicator status={status} />}
        trailing={relativeTime(session.lastActiveAt ?? session.createdAt)}
        detail={sessionHasDetail(detail) ? <SessionDetail {...detail} /> : null}
        actions={
          <DropdownMenu items={items}>
            <IconButton label={`Actions for ${session.name}`}>
              <MoreIcon />
            </IconButton>
          </DropdownMenu>
        }
      />
      {dialog === 'rename' ? <RenameSessionDialog session={session} onClose={close} onRename={onRename} /> : null}
      {dialog === 'delete' ? <DeleteSessionDialog session={session} onClose={close} onDelete={onDelete} /> : null}
      {dialog === 'assign' && onAssignPR ? (
        <AssignPRDialog
          open
          sessionName={session.name}
          currentPR={session.prNumber}
          pullRequests={assignablePRs ?? []}
          onClose={close}
          onAssign={onAssignPR}
        />
      ) : null}
    </>
  )
}
