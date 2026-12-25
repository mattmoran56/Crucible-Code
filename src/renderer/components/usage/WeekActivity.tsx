import React from 'react'
import type { DailyActivity } from '../../../shared/types'
import { Tooltip } from '../ui'
import { UsageSection } from './UsageSection'

const DAY_MS = 24 * 60 * 60_000
/** Claude Code dates its daily totals in UTC. */
const label = (date: string, options: Intl.DateTimeFormatOptions) =>
  new Date(date).toLocaleDateString(undefined, { ...options, timeZone: 'UTC' })

const plural = (n: number, one: string) => `${n.toLocaleString()} ${one}${n === 1 ? '' : 's'}`

/** The seven days up to today, with the quiet ones filled in. */
export function lastSevenDays(days: DailyActivity[], now: number): DailyActivity[] {
  const byDate = new Map(days.map((d) => [d.date, d]))
  return Array.from({ length: 7 }, (_, i) => {
    const date = new Date(now - (6 - i) * DAY_MS).toISOString().slice(0, 10)
    return byDate.get(date) ?? { date, messageCount: 0, sessionCount: 0, toolCallCount: 0 }
  })
}

export function WeekActivity({ days, now }: { days: DailyActivity[]; now: number }) {
  const week = lastSevenDays(days, now)
  const total = (key: 'messageCount' | 'sessionCount' | 'toolCallCount') =>
    week.reduce((sum, d) => sum + d[key], 0)
  if (total('messageCount') === 0) return null

  const busiest = Math.max(...week.map((d) => d.messageCount))
  const summary = (d: DailyActivity) =>
    `${label(d.date, { weekday: 'short', day: 'numeric', month: 'short' })}: ${plural(d.messageCount, 'message')}`
  return (
    <UsageSection title="Last 7 days" note="Messages a day">
      <div role="img" aria-label={week.map(summary).join(', ')} className="flex">
        {week.map((d) => (
          <Tooltip key={d.date} content={summary(d)} side="top" className="group flex-1 flex-col items-center gap-1">
            <div className="flex h-10 w-full items-end justify-center border-b border-border px-0.5">
              <div
                className="min-h-px w-full max-w-6 rounded-t-sm bg-accent group-hover:bg-accent-hover"
                style={{ height: `${(d.messageCount / busiest) * 100}%` }}
              />
            </div>
            <span className="text-xs text-text-muted">{label(d.date, { weekday: 'narrow' })}</span>
          </Tooltip>
        ))}
      </div>
      <p className="text-xs tabular-nums text-text-muted">
        {[
          plural(total('messageCount'), 'message'),
          plural(total('sessionCount'), 'session'),
          plural(total('toolCallCount'), 'tool call'),
        ].join(' · ')}
      </p>
    </UsageSection>
  )
}
