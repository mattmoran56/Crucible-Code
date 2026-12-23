/**
 * Reading a cloud session's events. The API pages NEWEST first (`next_cursor`
 * goes to OLDER events) and has no forward cursor, so:
 *
 *  - the first load pages back to the start (up to a cap) and sorts the lot
 *    ascending by `sequence_num`;
 *  - a poll fetches a small newest page and, while its oldest event is still
 *    newer than the last one we have, follows the cursor back until it
 *    reaches it.
 *
 * Order is always `sequence_num` (numeric), never timestamps, and nothing is
 * assumed contiguous: "new" means a sequence number above the last one seen.
 * Pure apart from the page fetcher it is handed.
 */
import type { EventsPage, WireEvent } from './cloud-api'

/** Fetch one page: `cursor` null for the newest. Throws CloudApiError. */
export type PageFetcher = (cursor: string | null, limit: number) => Promise<EventsPage>

export const HISTORY_PAGE_SIZE = 100
export const POLL_PAGE_SIZE = 20
/** Most events the first load reads; older ones stay on claude.ai. */
export const HISTORY_CAP = 3000
/** Most pages a poll follows back before giving up on closing the gap. */
export const MAX_CATCH_UP_PAGES = 10

/** Ascending by sequence number, one event per number. */
export function sortUnique(events: readonly WireEvent[]): WireEvent[] {
  const bySeq = new Map<number, WireEvent>()
  for (const event of events) if (!bySeq.has(event.seq)) bySeq.set(event.seq, event)
  return [...bySeq.values()].sort((a, b) => a.seq - b.seq)
}

const oldestSeq = (page: EventsPage): number | null =>
  page.events.length ? Math.min(...page.events.map((e) => e.seq)) : null

export interface HistoryLoad {
  /** Ascending. */
  events: WireEvent[]
  /** True when the cap stopped the load before the start of the session. */
  capped: boolean
}

/** Page back from the newest event to the start, or to the cap. */
export async function loadHistory(
  fetchPage: PageFetcher,
  opts: { pageSize?: number; cap?: number } = {}
): Promise<HistoryLoad> {
  const pageSize = opts.pageSize ?? HISTORY_PAGE_SIZE
  const cap = opts.cap ?? HISTORY_CAP
  const all: WireEvent[] = []
  let cursor: string | null = null
  const seenCursors = new Set<string>()
  for (;;) {
    const page = await fetchPage(cursor, pageSize)
    all.push(...page.events)
    if (!page.nextCursor || page.events.length === 0) return { events: sortUnique(all), capped: false }
    // A cursor that repeats would loop for ever.
    if (seenCursors.has(page.nextCursor)) return { events: sortUnique(all), capped: false }
    seenCursors.add(page.nextCursor)
    if (all.length >= cap) return { events: sortUnique(all), capped: true }
    cursor = page.nextCursor
  }
}

export interface PollResult {
  /** Ascending, every one newer than `afterSeq`. */
  events: WireEvent[]
  /** True when MAX_CATCH_UP_PAGES ran out before reaching `afterSeq`: events in between were skipped. */
  gap: boolean
}

/** Everything newer than `afterSeq` (null: we hold nothing yet, so just the newest page). */
export async function pollNewer(
  fetchPage: PageFetcher,
  afterSeq: number | null,
  opts: { pageSize?: number; maxPages?: number } = {}
): Promise<PollResult> {
  const pageSize = opts.pageSize ?? POLL_PAGE_SIZE
  const maxPages = opts.maxPages ?? MAX_CATCH_UP_PAGES
  const all: WireEvent[] = []
  let cursor: string | null = null
  let gap = false
  for (let pages = 0; ; pages++) {
    const page = await fetchPage(cursor, pageSize)
    all.push(...page.events)
    const oldest = oldestSeq(page)
    if (afterSeq === null || oldest === null || oldest <= afterSeq || !page.nextCursor) break
    if (pages + 1 >= maxPages) {
      gap = true
      break
    }
    cursor = page.nextCursor
  }
  const fresh = afterSeq === null ? all : all.filter((e) => e.seq > afterSeq)
  return { events: sortUnique(fresh), gap }
}
