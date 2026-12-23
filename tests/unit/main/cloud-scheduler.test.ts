// @vitest-environment node
// One request budget and cadence for every cloud agent in the app.
import { describe, expect, it } from 'vitest'
import {
  CADENCE_MS,
  ENDED_CHECK_MS,
  RequestBudget,
  backoffMs,
  cadenceMs,
  pickNext,
  probeBackoffMs,
  withJitter,
} from '../../../src/main/services/visual-agent/cloud-scheduler'

describe('cloud poll cadence', () => {
  it('polls what is on screen and working fastest, ended sessions hardly at all', () => {
    expect(cadenceMs({ focused: true, busy: true, ended: false })).toBe(CADENCE_MS.focusedRunning)
    expect(cadenceMs({ focused: true, busy: false, ended: false })).toBe(6_000)
    expect(cadenceMs({ focused: false, busy: true, ended: false })).toBe(15_000)
    expect(cadenceMs({ focused: false, busy: false, ended: false })).toBe(45_000)
    expect(cadenceMs({ focused: true, busy: true, ended: true })).toBe(ENDED_CHECK_MS)
  })

  it('jitters within ±20%', () => {
    expect(withJitter(10_000, () => 0)).toBe(8_000)
    expect(withJitter(10_000, () => 1)).toBe(12_000)
  })

  it('backs off exponentially, capped, and never sooner than Retry-After', () => {
    expect([1, 2, 3, 4].map((n) => backoffMs(n))).toEqual([2_000, 4_000, 8_000, 16_000])
    expect(backoffMs(20)).toBe(120_000)
    expect(backoffMs(1, 30_000)).toBe(30_000)
    expect([0, 1, 2, 3].map(probeBackoffMs)).toEqual([5_000, 10_000, 20_000, 30_000])
  })
})

describe('RequestBudget', () => {
  it('allows a short burst, then about one request a second', () => {
    let t = 0
    const b = new RequestBudget(() => t, 3, 1)
    expect([b.take(), b.take(), b.take(), b.take()]).toEqual([true, true, true, false])
    expect(b.waitMs()).toBe(1000)
    t = 500
    expect(b.waitMs()).toBe(500)
    t = 1000
    expect(b.take()).toBe(true)
  })

  it("lets a person's own action through at once", () => {
    const b = new RequestBudget(() => 0, 1, 1)
    b.take()
    expect(b.take(true)).toBe(true)
    expect(b.waitMs()).toBe(2000)
  })
})

describe('pickNext', () => {
  const a = (agentId: string, dueAt: number, focused = false) => ({ agentId, dueAt, focused, lastFocusedAt: 0 })
  it('takes the earliest due', () => {
    expect(pickNext([a('x', 50), a('y', 10), a('z', 30)], 0)?.agentId).toBe('y')
  })
  it('puts a focused agent first among those already due', () => {
    expect(pickNext([a('x', 1), a('y', 5, true)], 10)?.agentId).toBe('y')
    expect(pickNext([a('x', 1), a('y', 50, true)], 10)?.agentId).toBe('x')
  })
  it('is null with nothing to poll', () => {
    expect(pickNext([], 0)).toBeNull()
  })
})
