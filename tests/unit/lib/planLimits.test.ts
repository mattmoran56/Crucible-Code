import { describe, expect, it } from 'vitest'
import { formatReset, mergedPlanLimits, tightestLimit } from '../../../src/renderer/lib/planLimits'
import type { PlanLimit, PlanUsage, SessionUsage } from '../../../src/shared/types'

const NOW = 1_800_000_000_000
const FUTURE = NOW / 1000 + 3600
const PAST = NOW / 1000 - 60

const limit = (id: string, usedPercentage: number, resetsAt: number | null = FUTURE): PlanLimit => ({
  id,
  label: id,
  scope: id === 'session' || id === 'week' ? id : 'model',
  usedPercentage,
  resetsAt,
})

const plan = (limits: PlanLimit[], fetchedAt = NOW - 10_000): PlanUsage => ({
  subscriptionType: 'max',
  available: true,
  limits,
  extraUsage: null,
  fetchedAt,
})

const live = (
  sessionId: string,
  rateLimits: SessionUsage['rateLimits'],
  updatedAt = NOW
): SessionUsage => ({
  sessionId,
  rateLimits,
  cost: {
    totalCostUsd: 0,
    totalDurationMs: 0,
    totalApiDurationMs: 0,
    totalLinesAdded: 0,
    totalLinesRemoved: 0,
  },
  updatedAt,
})

const summary = (limits: PlanLimit[]) => limits.map((l) => [l.id, l.usedPercentage])

describe('mergedPlanLimits', () => {
  it('is empty when nothing is known', () => {
    expect(mergedPlanLimits(null, {}, null, NOW)).toEqual([])
  })

  it('takes the fresher reading per window and keeps windows only the plan knows', () => {
    const merged = mergedPlanLimits(
      plan([limit('session', 30), limit('week', 10), limit('model:fable', 71)]),
      {
        s1: live('s1', {
          fiveHour: { usedPercentage: 34, resetsAt: FUTURE, observedAt: NOW - 1 },
          sevenDay: { usedPercentage: 9, resetsAt: FUTURE, observedAt: NOW - 60_000 },
        }),
      },
      's1',
      NOW
    )
    expect(summary(merged)).toEqual([
      ['session', 34],
      ['week', 10],
      ['model:fable', 71],
    ])
  })

  it('merges live per-model windows by id, keeping the server label and scope order', () => {
    const merged = mergedPlanLimits(
      plan([limit('model:opus', 38)]),
      {
        s1: live('s1', {
          sevenDaySonnet: { usedPercentage: 5, resetsAt: 0 },
          sevenDayOpus: { usedPercentage: 40, resetsAt: FUTURE },
          fiveHour: { usedPercentage: 1, resetsAt: FUTURE },
        }),
      },
      's1',
      NOW
    )
    expect(merged).toEqual([
      { id: 'session', label: 'Session (5h)', scope: 'session', usedPercentage: 1, resetsAt: FUTURE },
      { id: 'model:opus', label: 'model:opus', scope: 'model', usedPercentage: 40, resetsAt: FUTURE },
      { id: 'model:sonnet', label: 'Sonnet', scope: 'model', usedPercentage: 5, resetsAt: null },
    ])
  })

  it('prefers a window that is still running over one that has reset, whatever their age', () => {
    const usages = { s1: live('s1', { fiveHour: { usedPercentage: 99, resetsAt: PAST } }) }
    expect(summary(mergedPlanLimits(plan([limit('session', 3)]), usages, 's1', NOW))).toEqual([['session', 3]])

    const running = {
      s1: live('s1', { fiveHour: { usedPercentage: 4, resetsAt: FUTURE } }, NOW - 3_600_000),
    }
    expect(summary(mergedPlanLimits(plan([limit('session', 99, PAST)]), running, 's1', NOW))).toEqual([['session', 4]])
  })

  it('falls back to the freshest session only while the plan is unknown', () => {
    const usages = {
      old: live('old', { fiveHour: { usedPercentage: 1, resetsAt: FUTURE } }, NOW - 5000),
      other: live('other', { fiveHour: { usedPercentage: 80, resetsAt: FUTURE } }),
    }
    expect(summary(mergedPlanLimits(null, usages, 's1', NOW))).toEqual([['session', 80]])
    // `other` may belong to a different account.
    expect(summary(mergedPlanLimits(plan([limit('session', 30)]), usages, 's1', NOW))).toEqual([['session', 30]])
  })
})

describe('a window that has reset', () => {
  it('reads as unused when nothing newer is known', () => {
    expect(mergedPlanLimits(plan([limit('week', 88, PAST)]), {}, null, NOW)[0]).toMatchObject({
      usedPercentage: 0,
      resetsAt: null,
    })
  })
})

describe('tightestLimit', () => {
  it('is the one with the most used, or null', () => {
    expect(tightestLimit([])).toBeNull()
    expect(tightestLimit([limit('session', 30), limit('model:fable', 71), limit('week', 10)])?.id).toBe('model:fable')
  })
})

describe('formatReset', () => {
  const inHours = (h: number) => formatReset(NOW / 1000 + h * 3600, NOW)

  it('counts down within a day, then gives the day and time, then the date', () => {
    expect(inHours(3 + 1 / 3)).toBe('Resets in 3h 20m')
    expect(formatReset(NOW / 1000 + 5, NOW)).toBe('Resets in 1m')
    expect(inHours(50)).toMatch(/^Resets \w{3} \d{1,2}:\d{2}/)
    expect(inHours(24 * 20)).toMatch(/^Resets .*\d/)
    expect(inHours(24 * 20)).not.toMatch(/:/)
  })
})
