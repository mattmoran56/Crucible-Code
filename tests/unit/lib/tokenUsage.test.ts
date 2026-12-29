import { describe, expect, it } from 'vitest'
import {
  formatCost,
  formatTokens,
  rangeStart,
  resolvePath,
  usageByKind,
  usageTotal,
} from '../../../src/renderer/lib/tokenUsage'
import { mockTokenUsage } from '../../../mock/mockData'
import { model, node } from '../components/usage/tokenUsageFixtures'
import type { TokenUsageNode } from '../../../src/shared/types'

describe('rangeStart', () => {
  it('starts at local midnight, counting today as one of the days', () => {
    const now = new Date(2026, 4, 20, 15, 30).getTime()
    expect(rangeStart('today', now)).toBe(new Date(2026, 4, 20).getTime())
    expect(rangeStart('7d', now)).toBe(new Date(2026, 4, 14).getTime())
    expect(rangeStart('30d', now)).toBe(new Date(2026, 3, 21).getTime())
    expect(rangeStart('all', now)).toBeUndefined()
  })
})

describe('usageTotal', () => {
  it('keeps unpriced tokens but not a made-up cost', () => {
    expect(usageTotal([model('a', 10, 2), model('b', 5, null)])).toEqual({ tokens: 15, cost: 2, unpriced: true })
    expect(usageTotal([model('b', 5, null)])).toEqual({ tokens: 5, cost: null, unpriced: true })
    expect(usageTotal([model('a', 10, 2), model('b', 0, null)])).toEqual({ tokens: 10, cost: 2, unpriced: false })
    expect(usageTotal([])).toEqual({ tokens: 0, cost: 0, unpriced: false })
  })
})

describe('usageByKind', () => {
  it('joins both cache writes and lists only what was used', () => {
    const usage = model('a', 0, 0)
    usage.tokens = { ...usage.tokens, cacheWrite5m: 2, cacheWrite1h: 3, webSearches: 4 }
    usage.cost = { ...usage.cost!, cacheWrite: 1, webSearch: 0.04, total: 1.04 }
    expect(usageByKind([usage])).toEqual([
      { label: 'Cache write', tokens: 5, cost: 1, unpriced: false },
      { label: 'Web searches', tokens: 4, cost: 0.04, unpriced: false },
    ])
  })
})

describe('resolvePath', () => {
  it('stops at the last level that still has usage', () => {
    const root = node('project', 'p', [], [node('session', 's', [model('a', 1, 1)], [node('agent', 'empty', [])])])
    expect(resolvePath(root, ['s', 'empty']).map((n) => n.id)).toEqual(['p', 's'])
    expect(resolvePath(root, ['gone', 's']).map((n) => n.id)).toEqual(['p'])
  })
})

describe('formatting', () => {
  it('shows small, missing and ordinary costs', () => {
    expect([0, 0.004, 0.01, 6.128, null].map(formatCost)).toEqual(['$0.00', '<$0.01', '$0.01', '$6.13', 'No price'])
  })

  it('shortens tokens without rounding into the wrong unit', () => {
    expect([840, 12_400, 999_700, 4_200_000, 999_960_000, 1_340_000_000].map(formatTokens)).toEqual([
      '840', '12k', '1.0M', '4.2M', '1.0B', '1.3B',
    ])
  })
})

describe('mock report', () => {
  it('adds up at every level', () => {
    const check = (n: TokenUsageNode) => {
      const total = usageTotal(n.models)
      const parts = usageTotal([...n.own, ...n.children.flatMap((c) => c.models)])
      expect(parts.tokens).toBe(total.tokens)
      expect(parts.cost ?? -1).toBeCloseTo(total.cost ?? -1, 6)
      n.children.forEach(check)
    }
    check(mockTokenUsage('proj-1').root)
    expect(mockTokenUsage('proj-2').root.children).toEqual([])
    expect(mockTokenUsage('proj-1', Date.now() + 1).root.models).toEqual([])
  })
})
