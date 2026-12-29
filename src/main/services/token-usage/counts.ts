/** Token counts read out of untrusted JSON, and adding them up by model. */
import { canonicalModel, priceRequest } from '../../../shared/model-pricing'
import type { ModelTokenUsage, TokenCost, TokenCounts } from '../../../shared/types'

export type Raw = Record<string, unknown>

export const obj = (v: unknown): Raw | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Raw) : null)
export const str = (v: unknown): string | null => (typeof v === 'string' && v ? v : null)
export const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0)

export const COUNTERS = ['input', 'output', 'cacheRead', 'cacheWrite5m', 'cacheWrite1h', 'webSearches'] as const

export const noTokens = (): TokenCounts => ({
  input: 0,
  output: 0,
  cacheRead: 0,
  cacheWrite5m: 0,
  cacheWrite1h: 0,
  webSearches: 0,
})

export const totalOf = (t: TokenCounts): number => t.input + t.output + t.cacheRead + t.cacheWrite5m + t.cacheWrite1h
export const isEmpty = (t: TokenCounts): boolean => totalOf(t) === 0 && t.webSearches === 0

/** An API `usage` object → counts. The one-hour share of cache writes is capped by their total. */
export function countsOf(usage: Raw): TokenCounts {
  const written = num(usage.cache_creation_input_tokens)
  const oneHour = Math.min(num(obj(usage.cache_creation)?.ephemeral_1h_input_tokens), written)
  return {
    input: num(usage.input_tokens),
    output: num(usage.output_tokens),
    cacheRead: num(usage.cache_read_input_tokens),
    cacheWrite5m: written - oneHour,
    cacheWrite1h: oneHour,
    webSearches: num(obj(usage.server_tool_use)?.web_search_requests),
  }
}

/** Tokens billed together: one request, or (`combined`) several added up. */
export interface Spend {
  model: string
  fast: boolean
  geo: string | null
  tokens: TokenCounts
  combined?: boolean
}

/** A few models over a great many requests. */
const canonicalOf = new Map<string, string>()

export function canonical(model: string): string {
  let id = canonicalOf.get(model)
  if (id === undefined) {
    if (canonicalOf.size > 500) canonicalOf.clear()
    canonicalOf.set(model, (id = canonicalModel(model)))
  }
  return id
}

export const priced = (spend: Spend): ModelTokenUsage => {
  const { model, tokens, fast, geo, combined } = spend
  return {
    model: canonical(model),
    fast,
    tokens,
    cost: priceRequest(combined ? { model, tokens, fast, geo, combined } : { model, tokens, fast, geo }),
  }
}

function addCost(to: TokenCost, more: TokenCost): void {
  to.input += more.input
  to.output += more.output
  to.cacheRead += more.cacheRead
  to.cacheWrite += more.cacheWrite
  to.webSearch += more.webSearch
  to.total += more.total
}

/** Running totals by model. One unpriced request leaves its model's cost unknown. */
export class ModelTotals {
  private readonly standard = new Map<string, ModelTokenUsage>()
  private readonly fast = new Map<string, ModelTokenUsage>()

  get empty(): boolean {
    return this.standard.size + this.fast.size === 0
  }

  add(usage: ModelTokenUsage): void {
    const byModel = usage.fast ? this.fast : this.standard
    const held = byModel.get(usage.model)
    if (!held) {
      byModel.set(usage.model, { ...usage, tokens: { ...usage.tokens }, cost: usage.cost && { ...usage.cost } })
      return
    }
    for (const c of COUNTERS) held.tokens[c] += usage.tokens[c]
    if (held.cost && usage.cost) addCost(held.cost, usage.cost)
    else held.cost = null
  }

  /** Most expensive first, then most tokens. */
  list(): ModelTokenUsage[] {
    return [...this.standard.values(), ...this.fast.values()].sort((a, b) => byCostThenTokens([a], [b]))
  }
}

const sum = (usage: readonly ModelTokenUsage[], of: (u: ModelTokenUsage) => number): number =>
  usage.reduce((n, u) => n + of(u), 0)

export const byCostThenTokens = (a: readonly ModelTokenUsage[], b: readonly ModelTokenUsage[]): number =>
  sum(b, (u) => u.cost?.total ?? 0) - sum(a, (u) => u.cost?.total ?? 0) ||
  sum(b, (u) => totalOf(u.tokens)) - sum(a, (u) => totalOf(u.tokens))
