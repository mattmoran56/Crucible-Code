import type { PlanLimit, PlanUsage, RateLimitWindow, SessionUsage } from '../../shared/types'
import { SESSION_LIMIT, WEEK_LIMIT, modelLimit } from '../../shared/planLimits'
import { clockTime, formatDuration } from './time'

interface Reading {
  limit: PlanLimit
  /** When the percentage was observed, epoch ms. */
  at: number
}

/**
 * Which session's live limits to trust. Limits belong to an account and other
 * sessions may run on a different one, so once we have the account's own answer
 * only the active session may override it. Without one, fall back to the
 * freshest limits any session has seen.
 */
function liveSource(
  planUsage: PlanUsage | null,
  sessionUsages: Record<string, SessionUsage>,
  activeSessionId: string | null
): SessionUsage | null {
  const active = activeSessionId ? sessionUsages[activeSessionId] : undefined
  if (active?.rateLimits) return active
  if (planUsage) return null
  let best: SessionUsage | null = null
  for (const usage of Object.values(sessionUsages)) {
    if (usage.rateLimits && (!best || usage.updatedAt > best.updatedAt)) best = usage
  }
  return best
}

function liveReadings(usage: SessionUsage | null): Reading[] {
  const limits = usage?.rateLimits
  if (!usage || !limits) return []
  const read = (
    key: Pick<PlanLimit, 'id' | 'label' | 'scope'>,
    window: RateLimitWindow | undefined
  ): Reading[] =>
    window
      ? [
          {
            limit: { ...key, usedPercentage: window.usedPercentage, resetsAt: window.resetsAt || null },
            at: window.observedAt ?? usage.updatedAt,
          },
        ]
      : []
  return [
    ...read(SESSION_LIMIT, limits.fiveHour),
    ...read(WEEK_LIMIT, limits.sevenDay),
    ...read(modelLimit('Opus'), limits.sevenDayOpus),
    ...read(modelLimit('Sonnet'), limits.sevenDaySonnet),
  ]
}

const SCOPE_ORDER: Record<PlanLimit['scope'], number> = { session: 0, week: 1, model: 2 }

/**
 * One list of plan limits for the UI: the account's own answer combined with
 * what the live session reports, taking the fresher reading of each window. A
 * reading whose window has already reset loses to one that hasn't, and reads as
 * unused when it is all we have. Ordered session, week, then models.
 */
export function mergedPlanLimits(
  planUsage: PlanUsage | null,
  sessionUsages: Record<string, SessionUsage>,
  activeSessionId: string | null,
  now: number = Date.now()
): PlanLimit[] {
  const hasReset = ({ limit }: Reading): boolean =>
    limit.resetsAt !== null && limit.resetsAt * 1000 <= now

  const best = new Map<string, Reading>()
  for (const limit of planUsage?.limits ?? []) {
    best.set(limit.id, { limit, at: planUsage?.fetchedAt ?? 0 })
  }
  for (const live of liveReadings(liveSource(planUsage, sessionUsages, activeSessionId))) {
    const held = best.get(live.limit.id)
    const liveWins =
      !held || (hasReset(held) === hasReset(live) ? live.at > held.at : hasReset(held))
    if (liveWins) {
      best.set(live.limit.id, {
        // Keep the server's own spelling of the label.
        limit: held ? { ...live.limit, label: held.limit.label } : live.limit,
        at: live.at,
      })
    }
  }
  return [...best.values()]
    .map((r) => (hasReset(r) ? { ...r.limit, usedPercentage: 0, resetsAt: null } : r.limit))
    .sort((a, b) => SCOPE_ORDER[a.scope] - SCOPE_ORDER[b.scope])
}

/** The limit closest to stopping work, or null when none are known. */
export function tightestLimit(limits: PlanLimit[]): PlanLimit | null {
  return limits.reduce<PlanLimit | null>(
    (worst, limit) => (!worst || limit.usedPercentage > worst.usedPercentage ? limit : worst),
    null
  )
}

const DAY_MS = 24 * 60 * 60_000

/** "Resets in 3h 20m" within a day, "Resets Tue 14:00" within the week, then "Resets 3 Mar". */
export function formatReset(resetsAt: number, now: number = Date.now()): string {
  const at = new Date(resetsAt * 1000)
  const left = at.getTime() - now
  if (left < DAY_MS) return `Resets in ${formatDuration(Math.max(60_000, left))}`
  if (left > 6 * DAY_MS) {
    return `Resets ${at.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}`
  }
  const day = at.toLocaleDateString(undefined, { weekday: 'short' })
  return `Resets ${day} ${clockTime(resetsAt)}`
}
