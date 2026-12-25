import type { SessionUsage } from '../../shared/types'

/**
 * Pick the earliest 5-hour reset across all sessions, in epoch ms. Returns
 * null if no session has reported a reset time. Used to pre-fill the
 * "Schedule for later" picker and the auto-continue toast.
 */
export function nextResetEpochMs(usages: SessionUsage[]): number | null {
  let earliest: number | null = null
  for (const u of usages) {
    const r = u.rateLimits?.fiveHour?.resetsAt
    if (!r) continue
    const ms = r * 1000
    if (ms < Date.now()) continue
    if (earliest == null || ms < earliest) earliest = ms
  }
  return earliest
}

/**
 * Convert epoch ms → the value an `<input type="datetime-local">` expects:
 * a local-timezone string like "2026-05-04T17:30". The browser does NOT
 * accept a UTC ISO string here.
 */
export function toLocalDateTimeInputValue(epochMs: number): string {
  const d = new Date(epochMs)
  const pad = (n: number) => n.toString().padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/**
 * Inverse of toLocalDateTimeInputValue. The Date constructor parses
 * "YYYY-MM-DDTHH:mm" as local time, which is what we want.
 */
export function fromLocalDateTimeInputValue(value: string): number | null {
  if (!value) return null
  const ms = new Date(value).getTime()
  return Number.isFinite(ms) ? ms : null
}
