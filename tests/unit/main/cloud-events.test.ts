// @vitest-environment node
// Paging a cloud session's events: newest first, cursor to older, no forward cursor.
import { describe, expect, it } from 'vitest'
import { loadHistory, pollNewer, sortUnique, type PageFetcher } from '../../../src/main/services/visual-agent/cloud-events'
import type { WireEvent } from '../../../src/main/services/visual-agent/cloud-api'

const ev = (seq: number): WireEvent => ({ seq, eventType: 'user', payload: { type: 'user', n: seq }, createdAt: null })

/** A server holding `seqs`, paging newest first; the cursor is the seq to go below. */
function server(seqs: number[]) {
  const calls: Array<{ cursor: string | null; limit: number }> = []
  const fetch: PageFetcher = async (cursor, limit) => {
    calls.push({ cursor, limit })
    const below = cursor === null ? Infinity : Number(cursor)
    const older = [...seqs].sort((a, b) => b - a).filter((s) => s < below)
    const page = older.slice(0, limit)
    return { events: page.map(ev), nextCursor: older.length > limit ? String(page[page.length - 1]) : null }
  }
  return { fetch, calls }
}

describe('cloud events paging', () => {
  it('sorts by sequence number (numeric) and drops repeats', () => {
    expect(sortUnique([ev(10), ev(9), ev(100), ev(9)]).map((e) => e.seq)).toEqual([9, 10, 100])
  })

  it('pages the whole history back to the start, ascending', async () => {
    const s = server(Array.from({ length: 25 }, (_, i) => i + 1))
    const load = await loadHistory(s.fetch, { pageSize: 10 })
    expect(load.capped).toBe(false)
    expect(load.events.map((e) => e.seq)).toEqual(Array.from({ length: 25 }, (_, i) => i + 1))
    expect(s.calls.map((c) => c.cursor)).toEqual([null, '16', '6'])
  })

  it('stops at the cap and says so', async () => {
    const s = server(Array.from({ length: 50 }, (_, i) => i + 1))
    const load = await loadHistory(s.fetch, { pageSize: 10, cap: 20 })
    expect(load.capped).toBe(true)
    expect(load.events[0].seq).toBe(31)
    expect(load.events.at(-1)!.seq).toBe(50)
  })

  it('stops when a cursor repeats', async () => {
    let n = 0
    const fetch: PageFetcher = async () => ({ events: [ev(++n)], nextCursor: 'same' })
    const load = await loadHistory(fetch, { pageSize: 1 })
    expect(load.events).toHaveLength(2)
  })

  it('polls only what is newer, following the cursor back until it reaches what we have', async () => {
    const s = server([1, 2, 3, 5, 8, 9, 12, 13, 14])
    const out = await pollNewer(s.fetch, 3, { pageSize: 2 })
    expect(out.gap).toBe(false)
    expect(out.events.map((e) => e.seq)).toEqual([5, 8, 9, 12, 13, 14])
    expect(s.calls).toHaveLength(4)
  })

  it('makes one request when nothing is new', async () => {
    const s = server([1, 2, 3])
    expect((await pollNewer(s.fetch, 3)).events).toEqual([])
    expect(s.calls).toHaveLength(1)
  })

  it('reports a gap when the catch-up runs out of pages', async () => {
    const s = server(Array.from({ length: 30 }, (_, i) => i + 1))
    const out = await pollNewer(s.fetch, 2, { pageSize: 5, maxPages: 2 })
    expect(out.gap).toBe(true)
    expect(out.events.map((e) => e.seq)).toEqual(Array.from({ length: 10 }, (_, i) => i + 21))
  })

  it('reads just the newest page when it holds nothing yet', async () => {
    const s = server([1, 2, 3, 4])
    const out = await pollNewer(s.fetch, null, { pageSize: 2 })
    expect(out.events.map((e) => e.seq)).toEqual([3, 4])
    expect(s.calls).toHaveLength(1)
  })
})
