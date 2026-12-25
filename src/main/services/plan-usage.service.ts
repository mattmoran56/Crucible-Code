/**
 * Plan limits for a Claude account: the 5-hour and weekly windows, each
 * model's own weekly window (Fable, Opus, Sonnet…) and extra-usage spend.
 *
 * Asks the CLI itself, with a `get_usage` control request on the stream-json
 * protocol. That runs no model turn and costs no tokens, and the CLI handles
 * auth for whichever account CLAUDE_CONFIG_DIR points at. The response is
 * documented as experimental, so anything missing or odd is dropped.
 */
import { spawn } from 'node:child_process'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import type { ExtraUsage, PlanLimit, PlanUsage } from '../../shared/types'
import { SESSION_LIMIT, WEEK_LIMIT, modelLimit } from '../../shared/planLimits'
import { scrubInheritedClaudeSession } from './claude-env'
import { killChildTree } from './claude-headless.service'

const CACHE_TTL_MS = 60_000
const TIMEOUT_MS = 15_000
const MAX_LINE_BYTES = 5 * 1024 * 1024
const REQUEST_ID = 'crucible-usage'

// No permission flag, as everywhere else. Hooks are off so that reading the
// limits never fires the user's SessionStart/SessionEnd hooks.
const ARGS = [
  '--print',
  '--input-format',
  'stream-json',
  '--output-format',
  'stream-json',
  '--verbose',
  '--no-session-persistence',
  '--strict-mcp-config',
  '--settings',
  '{"disableAllHooks":true}',
]

const obj = (v: unknown): Record<string, unknown> | null =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null)
const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null)
const percent = (v: unknown): number | null => {
  const n = num(v)
  return n === null ? null : Math.min(100, Math.max(0, n))
}

function parseWindow(
  value: unknown,
  key: Pick<PlanLimit, 'id' | 'label' | 'scope'>
): PlanLimit | null {
  const raw = obj(value)
  const usedPercentage = percent(raw?.utilization)
  if (!raw || usedPercentage === null) return null
  const resets = Date.parse(str(raw.resets_at) ?? '')
  return { ...key, usedPercentage, resetsAt: Number.isNaN(resets) ? null : Math.floor(resets / 1000) }
}

/** Amounts arrive in minor units (cents); most currencies have 2 decimals, some 0 or 3. */
function minorUnitsPerMajor(currency: string): number {
  const digits = new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions()
    .maximumFractionDigits
  return 10 ** (digits ?? 2)
}

function parseExtraUsage(value: unknown): ExtraUsage | null {
  const raw = obj(value)
  if (!raw || typeof raw.is_enabled !== 'boolean') return null
  const code = str(raw.currency)?.toUpperCase()
  const currency = code && /^[A-Z]{3}$/.test(code) ? code : 'USD'
  const unit = minorUnitsPerMajor(currency)
  const used = num(raw.used_credits)
  const limit = num(raw.monthly_limit)
  return {
    enabled: raw.is_enabled,
    usedAmount: used === null ? null : used / unit,
    limitAmount: limit === null ? null : limit / unit,
    currency,
    usedPercentage: percent(raw.utilization),
  }
}

/** Turn the CLI's `get_usage` response into a PlanUsage, or null if it isn't one. Never throws. */
export function parsePlanUsage(response: unknown, fetchedAt: number = Date.now()): PlanUsage | null {
  const raw = obj(response)
  if (!raw || typeof raw.rate_limits_available !== 'boolean') return null
  const windows = obj(raw.rate_limits)

  const scoped = Array.isArray(windows?.model_scoped) ? windows.model_scoped : []
  const candidates = [
    parseWindow(windows?.five_hour, SESSION_LIMIT),
    parseWindow(windows?.seven_day, WEEK_LIMIT),
    ...scoped.map((entry) => {
      const name = str(obj(entry)?.display_name)
      return name ? parseWindow(entry, modelLimit(name)) : null
    }),
    // Older fixed fields: only used for models `model_scoped` didn't list.
    parseWindow(windows?.seven_day_opus, modelLimit('Opus')),
    parseWindow(windows?.seven_day_sonnet, modelLimit('Sonnet')),
  ]
  const limits = new Map<string, PlanLimit>()
  for (const limit of candidates) {
    if (limit && !limits.has(limit.id)) limits.set(limit.id, limit)
  }

  return {
    subscriptionType: str(raw.subscription_type),
    available: raw.rate_limits_available,
    limits: [...limits.values()],
    extraUsage: parseExtraUsage(windows?.extra_usage),
    fetchedAt,
  }
}

function usageEnv(configDir?: string): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = scrubInheritedClaudeSession({ ...process.env })
  // An inherited CLAUDE_CONFIG_DIR would silently report another account.
  delete env.CLAUDE_CONFIG_DIR
  if (configDir) {
    env.CLAUDE_CONFIG_DIR = configDir.startsWith('~/')
      ? join(homedir(), configDir.slice(2))
      : configDir
  }
  return env
}

function queryPlanUsage(configDir?: string): Promise<PlanUsage | null> {
  return new Promise((resolve) => {
    const child = spawn('claude', ARGS, {
      cwd: tmpdir(),
      env: usageEnv(configDir),
      detached: process.platform !== 'win32',
    })

    let settled = false
    const settle = (usage: PlanUsage | null): void => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      killChildTree(child)
      resolve(usage)
    }
    const timer = setTimeout(() => settle(null), TIMEOUT_MS)

    let buffer = ''
    child.stdout.setEncoding('utf8')
    child.stdout.on('data', (chunk: string) => {
      if (settled) return
      buffer += chunk
      const lines = buffer.split('\n')
      buffer = lines.pop() ?? ''
      for (const line of lines) {
        let message: Record<string, unknown> | null
        try {
          message = obj(JSON.parse(line))
        } catch {
          continue
        }
        if (message?.type !== 'control_response') continue
        const answer = obj(message.response)
        if (answer?.request_id !== REQUEST_ID) continue
        settle(answer.subtype === 'success' ? parsePlanUsage(answer.response) : null)
        return
      }
      if (buffer.length > MAX_LINE_BYTES) settle(null)
    })
    child.stderr.resume()
    child.on('error', () => settle(null))
    child.on('close', () => settle(null))
    // The CLI can exit before reading its input; without a listener that EPIPE
    // would be an uncaught exception.
    child.stdin.on('error', () => settle(null))

    // stdin stays open until we have the answer: closing it asks the CLI to exit.
    child.stdin.write(
      `${JSON.stringify({
        type: 'control_request',
        request_id: REQUEST_ID,
        request: { subtype: 'get_usage', skip_behaviors: true },
      })}\n`
    )
  })
}

interface CacheEntry {
  usage: PlanUsage | null
  checkedAt: number
}
const cache = new Map<string, CacheEntry>()
const inFlight = new Map<string, Promise<PlanUsage | null>>()

/** The plan applies but the CLI couldn't load its limits this time. */
const cameBackEmpty = (usage: PlanUsage): boolean => usage.available && usage.limits.length === 0

/**
 * Plan usage for an account (default account when `configDir` is omitted).
 * Asks the CLI at most once a minute per account unless `force`d. When a
 * refresh fails, the last good answer is returned with its original
 * `fetchedAt`; null means there has never been one.
 */
export function getPlanUsage(
  configDir?: string,
  opts: { force?: boolean } = {}
): Promise<PlanUsage | null> {
  const key = configDir ?? ''
  const running = inFlight.get(key)
  if (running) return running
  const cached = cache.get(key)
  if (cached && !opts.force && Date.now() - cached.checkedAt < CACHE_TTL_MS) {
    return Promise.resolve(cached.usage)
  }

  const request = queryPlanUsage(configDir)
    .catch(() => null)
    .then((fresh) => {
      const last = cached?.usage ?? null
      const usage = fresh && !(last && cameBackEmpty(fresh)) ? fresh : last
      cache.set(key, { usage, checkedAt: Date.now() })
      return usage
    })
    .finally(() => inFlight.delete(key))
  inFlight.set(key, request)
  return request
}
