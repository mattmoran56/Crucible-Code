/**
 * What Claude models cost on the API, to turn token counts into an estimate.
 *
 * Bundled, so it needs no network, and checked on 2026-12-29 against
 * https://platform.claude.com/docs/en/about-claude/pricing (models that have
 * left that page: its earlier versions). Add a row when a model ships; until
 * then its tokens show with no price.
 */
import type { TokenCost, TokenCounts } from './types'

/** US dollars per million tokens. */
interface Rates {
  input: number
  output: number
  /** Not a fixed share of input: it differs by model. */
  cacheRead: number
}

interface ModelPrice extends Rates {
  /** Fast mode multiplies every rate by this. Absent: no published fast price. */
  fast?: number
  /** A request whose whole prompt is over `above` tokens is billed at these rates throughout. */
  longPrompt?: Rates & { above: number }
}

const price = (input: number, output: number, cacheRead: number, extra: Partial<ModelPrice> = {}): ModelPrice => ({
  input,
  output,
  cacheRead,
  ...extra,
})

const PRICES: Record<string, ModelPrice> = {
  'claude-fable-5-2': price(8, 40, 0.2, { fast: 2 }),
  'claude-mythos-5-2': price(8, 40, 0.2, { fast: 2 }),
  'claude-fable-5-1': price(10, 50, 0.25),
  'claude-mythos-5-1': price(10, 50, 0.25),
  'claude-fable-5': price(10, 50, 1),
  'claude-mythos-5': price(10, 50, 1),

  'claude-opus-5-6': price(4, 20, 0.2, { fast: 2 }),
  'claude-opus-5-5': price(4, 20, 0.2, { fast: 2 }),
  'claude-opus-5': price(5, 25, 0.5, { fast: 2 }),
  'claude-opus-4-8': price(5, 25, 0.5, { fast: 2 }),
  'claude-opus-4-7': price(5, 25, 0.5, { fast: 6 }),
  'claude-opus-4-6': price(5, 25, 0.5, { fast: 6 }),
  'claude-opus-4-5': price(5, 25, 0.5),
  'claude-opus-4-1': price(15, 75, 1.5),
  'claude-opus-4': price(15, 75, 1.5),

  'claude-sonnet-5-6': price(2, 10, 0.1),
  'claude-sonnet-5-5': price(2, 10, 0.1),
  'claude-sonnet-5': price(2, 10, 0.2),
  'claude-sonnet-4-6': price(3, 15, 0.3),
  'claude-sonnet-4-5': price(3, 15, 0.3),
  'claude-sonnet-4': price(3, 15, 0.3),
  'claude-3-7-sonnet': price(3, 15, 0.3),
  'claude-3-5-sonnet': price(3, 15, 0.3),

  'claude-haiku-5-5': price(0.1, 0.5, 0.01, {
    longPrompt: { above: 100_000, input: 0.5, output: 2.5, cacheRead: 0.05 },
  }),
  'claude-haiku-4-5': price(1, 5, 0.1),
  'claude-3-5-haiku': price(0.8, 4, 0.08),
}

/** Cache writes cost this many times the input rate, on every model. */
const CACHE_WRITE_5M = 1.25
const CACHE_WRITE_1H = 2
/** `inference_geo: "us"` adds 10% to every token, not to searches. */
const US_ONLY = 1.1
const WEB_SEARCH_USD = 0.01

/**
 * One id per model: `us.anthropic.claude-haiku-4-5-20251001-v1:0`,
 * `claude-haiku-4-5@20251001` and `claude-haiku-4-5[1m]` are all
 * `claude-haiku-4-5`. Anything that isn't a Claude id comes back as it was.
 */
export function canonicalModel(id: string): string {
  const match = /(?:^|[./])(claude-[a-z0-9-]+)/.exec(id.trim().toLowerCase())
  if (!match) return id
  return match[1]
    .replace(/-v\d+$/, '')
    .replace(/-(?:\d{8}|latest)$/, '')
    .replace(/^(claude-(?:opus|sonnet)-4)-0$/, '$1')
}

export interface PricedRequest {
  /** As recorded: may carry a date, `[1m]` or a cloud provider's prefix. */
  model: string
  tokens: TokenCounts
  fast?: boolean
  /** `usage.inference_geo`; "us" costs more. */
  geo?: string | null
  /**
   * The tokens are several requests added up, so their size says nothing about
   * any one prompt: priced at the ordinary rates, never the long-prompt ones.
   */
  combined?: boolean
}

/** Null when the price isn't known. Never a guess from another model or version. */
export function priceRequest({ model, tokens, fast, geo, combined }: PricedRequest): TokenCost | null {
  const id = canonicalModel(model)
  const found = Object.hasOwn(PRICES, id) ? PRICES[id] : undefined
  if (!found || (fast && !found.fast)) return null

  const prompt = tokens.input + tokens.cacheRead + tokens.cacheWrite5m + tokens.cacheWrite1h
  const { longPrompt } = found
  const rates = longPrompt && !combined && prompt > longPrompt.above ? longPrompt : found
  const perToken = ((fast ? found.fast! : 1) * (geo === 'us' ? US_ONLY : 1)) / 1_000_000

  const input = tokens.input * rates.input * perToken
  const output = tokens.output * rates.output * perToken
  const cacheRead = tokens.cacheRead * rates.cacheRead * perToken
  const cacheWrite =
    (tokens.cacheWrite5m * CACHE_WRITE_5M + tokens.cacheWrite1h * CACHE_WRITE_1H) * rates.input * perToken
  const webSearch = tokens.webSearches * WEB_SEARCH_USD
  return { input, output, cacheRead, cacheWrite, webSearch, total: input + output + cacheRead + cacheWrite + webSearch }
}
