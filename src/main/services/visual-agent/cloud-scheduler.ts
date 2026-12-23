/**
 * When each cloud agent is polled. One scheduler serves every cloud agent in
 * the app, so the request rate to claude.ai stays bounded however many cloud
 * sessions there are: about one request a second overall, with jitter. Pure:
 * the clock and randomness are passed in.
 */

/** How often an agent is polled, by whether it is on screen and whether it is working. */
export const CADENCE_MS = {
  focusedRunning: 2_000,
  focusedIdle: 6_000,
  backgroundRunning: 15_000,
  backgroundIdle: 45_000,
} as const

/** An ended or archived session's status is still checked this often (no event polling). */
export const ENDED_CHECK_MS = 10 * 60_000
/** Look at the session's status every this many polls, to catch a session that ended. */
export const STATUS_EVERY_POLLS = 20
/** Fraction of an interval added or taken off at random. */
export const JITTER = 0.2

export interface CadenceInput {
  focused: boolean
  /** Running or waiting on a person. */
  busy: boolean
  ended: boolean
}

export function cadenceMs(a: CadenceInput): number {
  if (a.ended) return ENDED_CHECK_MS
  if (a.focused) return a.busy ? CADENCE_MS.focusedRunning : CADENCE_MS.focusedIdle
  return a.busy ? CADENCE_MS.backgroundRunning : CADENCE_MS.backgroundIdle
}

/** `ms` moved up or down by up to JITTER of itself. */
export const withJitter = (ms: number, random: () => number = Math.random): number =>
  Math.round(ms * (1 - JITTER + 2 * JITTER * random()))

/** Exponential backoff for failed polls: 2s, 4s, 8s… up to `maxMs`, or Retry-After when it is longer. */
export function backoffMs(failures: number, retryAfter: number | null = null, baseMs = 2_000, maxMs = 120_000): number {
  const exp = Math.min(maxMs, baseMs * 2 ** Math.max(0, failures - 1))
  return Math.max(exp, retryAfter ?? 0)
}

/** Probing a challenged or signed-out link: 5s, 10s, 20s, then every 30s. */
export const probeBackoffMs = (attempt: number): number => Math.min(30_000, 5_000 * 2 ** Math.max(0, attempt))

/**
 * The app-wide request budget: a token bucket refilling at `perSecond`, so
 * a short burst (a session's first load) goes out quickly while the average
 * stays at about one request a second.
 */
export class RequestBudget {
  private tokens: number
  private last: number

  constructor(
    private readonly now: () => number = Date.now,
    private readonly capacity = 5,
    private readonly perSecond = 1
  ) {
    this.tokens = capacity
    this.last = now()
  }

  private refill(): void {
    const t = this.now()
    this.tokens = Math.min(this.capacity, this.tokens + ((t - this.last) / 1000) * this.perSecond)
    this.last = t
  }

  /** Milliseconds until a token is free (0: one is free now). */
  waitMs(): number {
    this.refill()
    return this.tokens >= 1 ? 0 : Math.ceil(((1 - this.tokens) / this.perSecond) * 1000)
  }

  /** Spend a token. `force` (a person's own action) may run the bucket into debt rather than wait. */
  take(force = false): boolean {
    this.refill()
    if (this.tokens >= 1 || force) {
      this.tokens -= 1
      return true
    }
    return false
  }
}

export interface Pollable {
  agentId: string
  focused: boolean
  /** When it is next due (epoch ms). */
  dueAt: number
  /** When it was last looked at by the person (for picking among equals). */
  lastFocusedAt: number
}

/** The agent to poll next: the earliest due, focused ones first when several are due. */
export function pickNext<T extends Pollable>(agents: Iterable<T>, now: number): T | null {
  let best: T | null = null
  for (const a of agents) {
    if (!best) {
      best = a
      continue
    }
    const aDue = a.dueAt <= now
    const bDue = best.dueAt <= now
    if (aDue && bDue) {
      if (a.focused !== best.focused) {
        if (a.focused) best = a
        continue
      }
      if (a.dueAt < best.dueAt) best = a
    } else if (a.dueAt < best.dueAt) {
      best = a
    }
  }
  return best
}
