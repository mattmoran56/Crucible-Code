import { describe, expect, it } from 'vitest'
import { canonicalModel, priceRequest } from '../../../src/shared/model-pricing'
import type { TokenCounts } from '../../../src/shared/types'

const tokens = (over: Partial<TokenCounts> = {}): TokenCounts => ({
  input: 0,
  output: 0,
  cacheRead: 0,
  cacheWrite5m: 0,
  cacheWrite1h: 0,
  webSearches: 0,
  ...over,
})
const M = 1_000_000

describe('canonicalModel', () => {
  it.each([
    ['claude-opus-5-6', 'claude-opus-5-6'],
    ['claude-opus-5-6[1m]', 'claude-opus-5-6'],
    ['claude-haiku-4-5-20251001', 'claude-haiku-4-5'],
    ['us.anthropic.claude-haiku-4-5-20251001-v1:0', 'claude-haiku-4-5'],
    ['anthropic.claude-opus-4-6-v1', 'claude-opus-4-6'],
    ['claude-sonnet-4-5@20250929', 'claude-sonnet-4-5'],
    ['anthropic/claude-sonnet-5', 'claude-sonnet-5'],
    ['claude-opus-4-20250514', 'claude-opus-4'],
    ['claude-sonnet-4-0', 'claude-sonnet-4'],
    ['claude-3-5-haiku-latest', 'claude-3-5-haiku'],
    ['glm-5', 'glm-5'],
  ])('%s is %s', (id, expected) => expect(canonicalModel(id)).toBe(expected))
})

describe('priceRequest', () => {
  it("matches Claude Code's own cost for a real request", () => {
    // From a `result` event's modelUsage (CLI 2.1.358).
    const opus = priceRequest({
      model: 'claude-opus-5-6',
      tokens: tokens({ input: 2, output: 25, cacheRead: 57_957, cacheWrite1h: 20_204 }),
    })
    expect(opus!.total).toBeCloseTo(0.1737314, 9)
    const haiku = priceRequest({ model: 'claude-haiku-5-5', tokens: tokens({ input: 1483, output: 21 }) })
    expect(haiku!.total).toBeCloseTo(0.0001588, 9)
  })

  it('prices each kind of token, and the parts add up', () => {
    const cost = priceRequest({
      model: 'claude-sonnet-5-6',
      tokens: { input: M, output: M, cacheRead: M, cacheWrite5m: M, cacheWrite1h: M, webSearches: 3 },
    })!
    expect(cost).toMatchObject({ input: 2, output: 10, cacheWrite: 6.5 })
    expect(cost.cacheRead).toBeCloseTo(0.1)
    expect(cost.webSearch).toBeCloseTo(0.03)
    expect(cost.total).toBeCloseTo(18.63)
  })

  it('doubles every token rate in fast mode', () => {
    const t = tokens({ input: M, output: M, cacheRead: M })
    const standard = priceRequest({ model: 'claude-opus-5-5', tokens: t })!
    expect(priceRequest({ model: 'claude-opus-5-5', tokens: t, fast: true })!.total).toBeCloseTo(standard.total * 2)
  })

  it('adds 10% for US-only inference, but not to searches', () => {
    const cost = priceRequest({ model: 'claude-opus-5-6', tokens: tokens({ input: M, webSearches: 1 }), geo: 'us' })!
    expect(cost.input).toBeCloseTo(4.4)
    expect(cost.webSearch).toBeCloseTo(0.01)
  })

  it('bills a long Haiku 5.5 prompt at the higher rates throughout, counting cached tokens', () => {
    const at = (cacheRead: number, combined?: boolean) =>
      priceRequest({ model: 'claude-haiku-5-5', tokens: tokens({ input: 1000, cacheRead, output: M }), combined })!
    expect(at(99_000).output).toBeCloseTo(0.5)
    expect(at(99_001).output).toBeCloseTo(2.5)
    // A sum of requests can't tell how long any one prompt was.
    expect(at(5 * M, true).output).toBeCloseTo(0.5)
  })

  it('has no price for what it does not know, rather than a guess', () => {
    const t = tokens({ input: M })
    expect(priceRequest({ model: 'claude-opus-9', tokens: t })).toBeNull()
    expect(priceRequest({ model: 'glm-5', tokens: t })).toBeNull()
    expect(priceRequest({ model: 'constructor', tokens: t })).toBeNull()
    expect(priceRequest({ model: 'claude-sonnet-5-6', tokens: t, fast: true })).toBeNull()
  })
})
