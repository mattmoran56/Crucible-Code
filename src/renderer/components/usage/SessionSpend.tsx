import React, { useState } from 'react'
import { useUsageStore } from '../../stores/usageStore'
import { useSessionStore } from '../../stores/sessionStore'
import { useProjectStore } from '../../stores/projectStore'
import { formatMoney } from '../../lib/money'
import { formatDuration } from '../../lib/time'
import { cn } from '../../lib/cn'
import type { SessionUsage } from '../../../shared/types'
import { Button, Pressable, Stat } from '../ui'
import { UsageSection } from './UsageSection'

/** Sessions listed before "Show all". */
const TOP = 5

export function SessionSpend({ usage: { cost, source } }: { usage: SessionUsage }) {
  // Agent tabs don't report line counts, so a zero there would be a lie.
  const hasLines = source !== 'stream'
  return (
    <UsageSection title="This session">
      <div className={cn('grid gap-3', hasLines ? 'grid-cols-3' : 'grid-cols-2')}>
        <Stat label="Cost" value={formatMoney(cost.totalCostUsd)} />
        <Stat label="Time" value={formatDuration(cost.totalDurationMs)} />
        {hasLines ? (
          <Stat
            label="Lines"
            value={
              <>
                <span className="text-success">+{cost.totalLinesAdded}</span>{' '}
                <span className="text-danger">-{cost.totalLinesRemoved}</span>
              </>
            }
          />
        ) : null}
      </div>
    </UsageSection>
  )
}

/** Where this project's money went. Hidden until two sessions can be compared. */
export function SessionCosts() {
  const sessionUsages = useUsageStore((s) => s.sessionUsages)
  const { sessions, activeSessionId, setActiveSession } = useSessionStore()
  const repoPath = useProjectStore((s) => s.projects.find((p) => p.id === s.activeProjectId)?.repoPath)
  const [showAll, setShowAll] = useState(false)

  const ranked = sessions
    .map((session) => ({ session, cost: sessionUsages[session.id]?.cost.totalCostUsd ?? 0 }))
    .filter(({ cost }) => cost > 0)
    .sort((a, b) => b.cost - a.cost)
  if (ranked.length < 2) return null

  const total = ranked.reduce((sum, { cost }) => sum + cost, 0)
  return (
    <UsageSection title="Cost by session" note={`${formatMoney(total)} total`}>
      <ul className="-mx-2 flex flex-col">
        {(showAll ? ranked : ranked.slice(0, TOP)).map(({ session, cost }) => {
          const active = session.id === activeSessionId
          return (
            <li key={session.id}>
              <Pressable
                aria-current={active || undefined}
                className={cn(
                  'flex w-full items-baseline gap-2 px-2 py-1 text-sm',
                  active ? 'bg-accent-subtle' : 'hover:bg-hover'
                )}
                onClick={() => void setActiveSession(session.id, repoPath)}
              >
                <span className="min-w-0 flex-1 truncate">{session.name}</span>
                <span className="shrink-0 tabular-nums text-text-muted">{formatMoney(cost)}</span>
              </Pressable>
            </li>
          )
        })}
      </ul>
      {ranked.length > TOP ? (
        <Button variant="ghost" size="sm" className="self-start" onClick={() => setShowAll(!showAll)}>
          {showAll ? 'Show fewer' : `Show all ${ranked.length}`}
        </Button>
      ) : null}
    </UsageSection>
  )
}
