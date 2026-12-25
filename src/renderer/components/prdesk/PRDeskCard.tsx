import React from 'react'
import { DESK_RULES, type DeskPR } from '../../../shared/prDesk'
import { cn } from '../../lib/cn'
import { absoluteTime, relativeTime } from '../../lib/time'
import { Avatar, Badge, IconButton, Pressable, type Tone } from '../ui'
import { BellIcon, ExternalLinkIcon, PauseIcon, PlayIcon, TicketIcon } from '../ui/icons'
import { CIIndicator } from '../pullrequests/CIIndicator'
import { PRLabelChip } from '../pullrequests/PRLabelChip'
import { PRStateIcon } from '../pullrequests/PRStateIcon'
import type { PlacedPR } from './placePRs'

/** Already said by the review badge. */
const HIDDEN_LABELS = new Set([DESK_RULES.humanRequiredLabel, DESK_RULES.autoOkLabel])
const MAX_LABELS = 4

function reviewBadges(pr: DeskPR): Array<{ text: string; tone: Tone; title?: string }> {
  const badges: Array<{ text: string; tone: Tone; title?: string }> = []
  if (pr.mergeable === 'conflicting') badges.push({ text: 'Conflicts', tone: 'danger' })
  switch (pr.review.approved) {
    case 'human':
      badges.push({ text: 'Approved', tone: 'success', title: `Approved by ${pr.review.humanApprovers.join(', ')}` })
      break
    case 'auto':
      badges.push({ text: 'Auto-approved', tone: 'success' })
      break
    case 'changes':
      badges.push({ text: 'Changes requested', tone: 'danger' })
      break
    case 'stale':
      badges.push({ text: 'Approval stale', tone: 'warning', title: 'The auto-review approved an older commit' })
      break
  }
  if (pr.review.requirement === 'human') badges.push({ text: 'Human review', tone: 'neutral' })
  return badges
}

export interface PRDeskCardProps {
  placed: PlacedPR
  active: boolean
  attention: boolean
  isParkedByMe: boolean
  onOpen: () => void
  onOpenExternal: (url: string) => void
  onTogglePark: () => void
}

const surface = (active: boolean) => (active ? 'bg-accent-subtle' : 'hover:bg-hover')

function Attention() {
  return (
    <Badge tone="warning" icon={BellIcon} role="img" aria-label="Agent waiting for attention" title="Agent waiting for attention">
      Needs you
    </Badge>
  )
}

export function CompactCard({ placed: { pr, ticket }, active, attention, onOpen }: PRDeskCardProps) {
  return (
    <Pressable
      data-testid={`pr-desk-card-${pr.number}`}
      onClick={onOpen}
      aria-current={active || undefined}
      title={[`#${pr.number} ${pr.title}`, [ticket?.ticketId, ticket?.status].filter(Boolean).join(' '), `by ${pr.author}`]
        .filter(Boolean)
        .join('\n')}
      className={cn('flex h-7 w-full shrink-0 items-center gap-2 rounded-md px-2 text-sm', surface(active))}
    >
      <PRStateIcon pr={pr} />
      <span className="min-w-0 flex-1 truncate text-text">{pr.title}</span>
      {attention ? <Attention /> : null}
      {/* In a narrow column the title needs the room; the tooltip has the rest. */}
      <span className="hidden shrink-0 text-xs tabular-nums text-text-muted @3xs:inline">#{pr.number}</span>
      <CIIndicator status={pr.ciStatus} />
      <span className="hidden shrink-0 @3xs:inline-flex">
        <Avatar login={pr.author} size={16} />
      </span>
    </Pressable>
  )
}

export function ExpandedCard({
  placed: { pr, ticket, parkedWhy },
  active,
  attention,
  isParkedByMe,
  onOpen,
  onOpenExternal,
  onTogglePark,
}: PRDeskCardProps) {
  const ticketUrl = ticket?.url || pr.ticket?.url || null
  const ticketId = ticket?.ticketId ?? pr.ticket?.ticketId ?? null
  const labels = pr.labels.filter((l) => !HIDDEN_LABELS.has(l.name)).slice(0, MAX_LABELS)
  const badges = reviewBadges(pr)

  return (
    <div data-testid={`pr-desk-card-${pr.number}`} className="group relative min-w-0">
      <Pressable
        onClick={onOpen}
        aria-current={active || undefined}
        title={`${pr.title}\n${pr.headRefName} → ${pr.baseRefName}\nUpdated ${absoluteTime(pr.updatedAt)}`}
        className={cn(
          'flex w-full items-start gap-2 rounded-md border px-2 py-1.5 text-sm',
          active ? 'border-accent-border' : 'border-border',
          surface(active)
        )}
      >
        <PRStateIcon pr={pr} className="mt-0.5" />
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="flex items-start gap-2">
            <span className="line-clamp-2 min-w-0 flex-1 break-words text-text">{pr.title}</span>
            <CIIndicator status={pr.ciStatus} className="mt-1" />
          </span>
          <span className="truncate text-xs text-text-muted">
            #{pr.number} · {pr.author} · {relativeTime(pr.updatedAt)}
          </span>
          {ticketId || ticket ? (
            <span className="flex min-w-0 items-center gap-1.5 text-xs text-text-muted" title={ticket?.title}>
              <TicketIcon size={12} />
              {ticketId ? <span className="shrink-0">{ticketId}</span> : null}
              {ticket?.status ? <span className="truncate text-text">{ticket.status}</span> : null}
            </span>
          ) : null}
          {parkedWhy ? <span className="text-xs text-text-muted">{parkedWhy}</span> : null}
          {attention || badges.length + labels.length > 0 ? (
            <span className="flex flex-wrap gap-1">
              {attention ? <Attention /> : null}
              {badges.map(({ text, ...badge }) => (
                <Badge key={text} {...badge}>
                  {text}
                </Badge>
              ))}
              {labels.map((l) => (
                <PRLabelChip key={l.name} label={l} />
              ))}
            </span>
          ) : null}
        </span>
      </Pressable>

      <div className="pointer-events-none absolute bottom-1 right-1 flex rounded-md border border-border bg-bg-secondary opacity-0 transition-opacity group-focus-within:pointer-events-auto group-focus-within:opacity-100 group-hover:pointer-events-auto group-hover:opacity-100">
        {ticketUrl ? (
          <IconButton label="Open the ticket in Notion" tooltipSide="top" onClick={() => onOpenExternal(ticketUrl)}>
            <TicketIcon size={12} />
          </IconButton>
        ) : null}
        <IconButton label="Open on GitHub" tooltipSide="top" onClick={() => onOpenExternal(pr.url)}>
          <ExternalLinkIcon size={12} />
        </IconButton>
        <IconButton label={isParkedByMe ? 'Unpark' : 'Park'} tooltipSide="top" onClick={onTogglePark}>
          {isParkedByMe ? <PlayIcon size={12} /> : <PauseIcon size={12} />}
        </IconButton>
      </div>
    </div>
  )
}
