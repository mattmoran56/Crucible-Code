/**
 * The one set of time formatters for the UI. Accepts epoch ms, an ISO string
 * or a Date; anything unparseable formats as an empty string.
 */
export type TimeInput = number | string | Date

const toMs = (value: TimeInput): number =>
  value instanceof Date ? value.getTime() : typeof value === 'number' ? value : Date.parse(value)

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

/** "now", "4m", "3h", "2d", then "12 Mar" (with the year once it differs). For dense rows. */
export function relativeTime(value: TimeInput, now: number = Date.now()): string {
  const ms = toMs(value)
  if (!Number.isFinite(ms)) return ''
  const age = Math.max(0, now - ms)
  if (age < MINUTE) return 'now'
  if (age < HOUR) return `${Math.floor(age / MINUTE)}m`
  if (age < DAY) return `${Math.floor(age / HOUR)}h`
  if (age < 7 * DAY) return `${Math.floor(age / DAY)}d`
  const date = new Date(ms)
  const sameYear = date.getFullYear() === new Date(now).getFullYear()
  return date.toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    ...(sameYear ? {} : { year: 'numeric' }),
  })
}

/** "just now", "4m ago", or a date. For sentences. */
export function timeAgo(value: TimeInput, now: number = Date.now()): string {
  const short = relativeTime(value, now)
  if (short === '') return ''
  if (short === 'now') return 'just now'
  return /^\d+[mhd]$/.test(short) ? `${short} ago` : short
}

/** Full local date and time, for tooltips. */
export function absoluteTime(value: TimeInput): string {
  const ms = toMs(value)
  return Number.isFinite(ms)
    ? new Date(ms).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
    : ''
}

/** A length of time: "45s", "12m", "1h 5m". */
export function formatDuration(ms: number): string {
  const seconds = Math.max(0, Math.round(ms / 1000))
  if (seconds < 60) return `${seconds}s`
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes}m`
  const rest = minutes % 60
  return rest === 0 ? `${Math.floor(minutes / 60)}h` : `${Math.floor(minutes / 60)}h ${rest}m`
}

/** How far off a time is: "in 23m", "in 4h 12m", "5m ago", or "now" within a minute. */
export function timeUntil(value: TimeInput, now: number = Date.now()): string {
  const diff = toMs(value) - now
  if (!Number.isFinite(diff)) return ''
  if (Math.abs(diff) < MINUTE) return 'now'
  const span = formatDuration(Math.round(Math.abs(diff) / MINUTE) * MINUTE)
  return diff < 0 ? `${span} ago` : `in ${span}`
}

/** The local time of day: "17:32" or "5:32 PM". */
export function clockTime(value: TimeInput): string {
  const ms = toMs(value)
  return Number.isFinite(ms) ? new Date(ms).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) : ''
}
