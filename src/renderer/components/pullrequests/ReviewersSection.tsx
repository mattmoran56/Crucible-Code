import React, { useMemo, useRef, useState } from 'react'
import type { GitHubCollaborator, PRDetail, PRReviewSummary } from '../../../shared/types'
import { cn } from '../../lib/cn'
import { absoluteTime, timeAgo } from '../../lib/time'
import { Avatar, Button, IconButton, ListBox, ListItem, Popover, SearchInput, SectionLabel, TONE_TEXT, type Tone } from '../ui'
import { CloseIcon, PlusIcon } from '../ui/icons'
import { awaitingReview } from './reviewSummary'

const STATES: Record<PRReviewSummary['state'], { label: string; tone: Tone; order: number }> = {
  CHANGES_REQUESTED: { label: 'Changes requested', tone: 'danger', order: 0 },
  PENDING: { label: 'Awaiting review', tone: 'neutral', order: 1 },
  APPROVED: { label: 'Approved', tone: 'success', order: 2 },
  COMMENTED: { label: 'Commented', tone: 'neutral', order: 3 },
  DISMISSED: { label: 'Dismissed', tone: 'neutral', order: 4 },
}

interface ReviewersSectionProps {
  detail: PRDetail
  collaborators: GitHubCollaborator[]
  onAddReviewer: (login: string) => void | Promise<void>
  onRemoveReviewer: (login: string) => void | Promise<void>
  busy?: boolean
}

/** Everyone asked to review and what they said, the ones in the way first. */
export function ReviewersSection({
  detail,
  collaborators,
  onAddReviewer,
  onRemoveReviewer,
  busy,
}: ReviewersSectionProps) {
  const rows = useMemo(() => {
    const reviewed = detail.reviews
      .filter((r) => r.state !== 'PENDING')
      .map((r) => ({ login: r.author, state: r.state, at: r.submittedAt as string | null }))
    const awaiting = awaitingReview(detail).map((login) => ({ login, state: 'PENDING' as const, at: null }))
    return [...reviewed, ...awaiting].sort((a, b) => STATES[a.state].order - STATES[b.state].order)
  }, [detail])

  return (
    <section aria-label="Reviewers">
      <div className="flex h-6 items-center justify-between">
        <SectionLabel>Reviewers</SectionLabel>
        <ReviewerPicker
          collaborators={collaborators}
          taken={[detail.author, ...rows.map((r) => r.login)]}
          onPick={onAddReviewer}
          disabled={busy}
        />
      </div>
      {rows.length === 0 ? <p className="py-1 text-sm text-text-muted">Nobody asked yet</p> : null}
      <ul>
        {rows.map(({ login, state, at }) => (
          <li key={login} className="group relative flex h-7 items-center gap-2 text-sm">
            <Avatar login={login} size={18} />
            <span className="min-w-0 truncate text-text">{login}</span>
            <span
              className={cn(
                'ml-auto shrink-0 text-xs',
                TONE_TEXT[STATES[state].tone],
                state === 'PENDING' && 'group-focus-within:invisible group-hover:invisible'
              )}
              title={at ? `${timeAgo(at)}, ${absoluteTime(at)}` : undefined}
            >
              {STATES[state].label}
            </span>
            {state === 'PENDING' ? (
              <span className="absolute -right-1.5 opacity-0 group-focus-within:opacity-100 group-hover:opacity-100">
                <IconButton
                  label={`Remove ${login} as reviewer`}
                  disabled={busy}
                  onClick={() => void onRemoveReviewer(login)}
                >
                  <CloseIcon size={12} />
                </IconButton>
              </span>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  )
}

const MAX_SHOWN = 50

function ReviewerPicker({
  collaborators,
  taken,
  onPick,
  disabled,
}: {
  collaborators: GitHubCollaborator[]
  /** Already on the pull request, its author included. */
  taken: string[]
  onPick: (login: string) => void | Promise<void>
  disabled?: boolean
}) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const trigger = useRef<HTMLButtonElement>(null)

  const typed = query.trim()
  const matches = collaborators
    .map((c) => c.login)
    .filter((login) => !taken.includes(login) && login.toLowerCase().includes(typed.toLowerCase()))
    .slice(0, MAX_SHOWN)
  // GitHub may know someone the list doesn't, such as a team.
  const logins = typed && !matches.some((m) => m.toLowerCase() === typed.toLowerCase()) ? [...matches, typed] : matches

  const close = () => {
    setOpen(false)
    setQuery('')
  }
  const pick = (login: string | undefined) => {
    if (!login) return
    close()
    void onPick(login)
  }

  return (
    <>
      <Button
        ref={trigger}
        variant="ghost"
        size="sm"
        icon={PlusIcon}
        className="-mr-2"
        disabled={disabled}
        aria-expanded={open}
        onClick={() => (open ? close() : setOpen(true))}
      >
        Request review
      </Button>
      <Popover open={open} onClose={close} anchorRef={trigger} align="end" className="w-60" aria-label="Request a review">
        <div className="border-b border-border p-1.5">
          <SearchInput
            autoFocus
            aria-label="GitHub username"
            placeholder="GitHub username"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                pick(logins[0])
              }
            }}
          />
        </div>
        {logins.length === 0 ? (
          <p className="px-3 py-2 text-xs text-text-muted">Everyone is on it already</p>
        ) : (
          <ListBox label="People" className="max-h-52 overflow-y-auto p-1" onSelect={(i) => pick(logins[i])}>
            {logins.map((login) => (
              <ListItem
                key={login}
                className="flex h-7 items-center gap-2 rounded-sm px-2 text-sm"
                onClick={() => pick(login)}
              >
                <Avatar login={login} size={18} />
                <span className="truncate">{login}</span>
              </ListItem>
            ))}
          </ListBox>
        )}
      </Popover>
    </>
  )
}
