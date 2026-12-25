import React, { useMemo } from 'react'
import { DESK_STAGES, type DeskPR, type DeskProject, type DeskStage, type DeskTicket } from '../../../shared/prDesk'
import type { PRDeskScope, PRDeskView } from '../../stores/prDeskStore'
import { EmptyState, IconButton, SectionLabel } from '../ui'
import { ExternalLinkIcon, PullRequestIcon } from '../ui/icons'
import { groupByProject, placePRs, type PlacedPR } from './placePRs'
import { CompactCard, ExpandedCard } from './PRDeskCard'

export interface PRDeskBoardProps {
  prs: DeskPR[]
  tickets: Record<string, DeskTicket>
  /** Notion projects by id: the expanded view has a row per project. */
  projects?: Record<string, DeskProject>
  parked: number[]
  me: string | null
  view: PRDeskView
  scope: PRDeskScope
  activePRNumber: number | null
  attention?: (prNumber: number) => boolean
  onOpen: (pr: DeskPR) => void
  onOpenExternal: (url: string) => void
  onTogglePark: (prNumber: number) => void
}

export function PRDeskBoard({
  prs,
  tickets,
  projects = {},
  parked,
  me,
  view,
  scope,
  activePRNumber,
  attention,
  onOpen,
  onOpenExternal,
  onTogglePark,
}: PRDeskBoardProps) {
  const placed = useMemo(() => placePRs(prs, { tickets, parked, me, scope }), [prs, tickets, parked, me, scope])
  const rows = useMemo(
    () => (view === 'expanded' ? groupByProject(placed, projects) : []),
    [view, placed, projects]
  )

  // A stage with nothing in it keeps only the width of its name.
  const gridTemplateColumns = DESK_STAGES.map((s) => (placed[s.id].length ? 'minmax(0, 1fr)' : 'max-content')).join(' ')

  const cards = (list: PlacedPR[]) => {
    const Card = view === 'compact' ? CompactCard : ExpandedCard
    return list.map((p) => (
      <Card
        key={p.pr.number}
        placed={p}
        active={activePRNumber === p.pr.number}
        attention={!!attention?.(p.pr.number)}
        isParkedByMe={parked.includes(p.pr.number)}
        onOpen={() => onOpen(p.pr)}
        onOpenExternal={onOpenExternal}
        onTogglePark={() => onTogglePark(p.pr.number)}
      />
    ))
  }

  const heading = ({ id, label }: { id: DeskStage; label: string }) => (
    <div key={id} className="flex h-7 min-w-0 items-center gap-1.5 border-b border-border px-3">
      <SectionLabel className="truncate">{label}</SectionLabel>
      <span className="text-xs tabular-nums text-text-muted">{placed[id].length}</span>
    </div>
  )

  if (DESK_STAGES.every((s) => placed[s.id].length === 0)) {
    return (
      <EmptyState
        compact
        className="flex-1"
        icon={PullRequestIcon}
        title={scope === 'mine' && prs.length > 0 ? 'None of the open pull requests involve you' : 'No open pull requests'}
      />
    )
  }

  if (view === 'compact') {
    return (
      <div className="grid min-h-0 flex-1 divide-x divide-border" style={{ gridTemplateColumns }} data-testid="pr-desk-board">
        {DESK_STAGES.map((stage) => (
          <section key={stage.id} className="flex min-h-0 min-w-0 flex-col" aria-label={stage.label}>
            {heading(stage)}
            <div className="@container flex min-h-0 flex-1 flex-col overflow-y-auto p-1">{cards(placed[stage.id])}</div>
          </section>
        ))}
      </div>
    )
  }

  // One grid for every row, so the stage columns line up down the whole board.
  return (
    <div className="min-h-0 flex-1 overflow-y-auto" data-testid="pr-desk-board">
      <div className="grid divide-x divide-border" style={{ gridTemplateColumns }}>
        <div className="sticky top-0 z-sticky col-span-full grid grid-cols-subgrid divide-x divide-border bg-bg-secondary">
          {DESK_STAGES.map(heading)}
        </div>
        {rows.map((row) => {
          const name = row.project?.title ?? 'No project'
          return (
            <section
              key={row.id ?? 'none'}
              aria-label={name}
              className="col-span-full grid grid-cols-subgrid border-b border-border last:border-b-0"
            >
              <div className="col-span-full flex h-7 items-center gap-1.5 bg-bg px-3">
                <h4 className="truncate text-sm font-medium text-text">{name}</h4>
                <span className="text-xs tabular-nums text-text-muted">{row.count}</span>
                {row.project?.url ? (
                  <IconButton label={`Open ${name} in Notion`} onClick={() => onOpenExternal(row.project!.url)}>
                    <ExternalLinkIcon size={12} />
                  </IconButton>
                ) : null}
              </div>
              <div className="col-span-full grid grid-cols-subgrid divide-x divide-border">
                {DESK_STAGES.map((stage) => (
                  <div
                    key={stage.id}
                    role="group"
                    aria-label={`${name}: ${stage.label}`}
                    className="flex min-w-0 flex-col gap-1.5 p-1.5"
                  >
                    {cards(row.stages[stage.id])}
                  </div>
                ))}
              </div>
            </section>
          )
        })}
      </div>
    </div>
  )
}
