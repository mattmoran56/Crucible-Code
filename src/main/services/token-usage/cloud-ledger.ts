/**
 * Token usage of cloud sessions (Claude Code on the web). They leave no
 * transcript on this machine, so what their events say about usage is kept
 * here as the cloud agents read them: one append-only file per cloud session
 * under `<userData>/token-usage`, holding ids, models, counts, times and
 * sub-agent names, never what was said.
 *
 * Two kinds of event matter. An `assistant` event has a request's exact input
 * and cache counts, but its output count is a placeholder, so it is ignored.
 * A `result` event ends a turn: it has the turn's own output, and running
 * totals by model (`modelUsage`) for the CLI process, sub-agents and helper
 * calls included. So the newest result is enough for the totals, and the rest
 * is for splitting them up.
 */
import { app } from 'electron'
import { promises as fs } from 'node:fs'
import { join } from 'node:path'
import { cloudApiSessionId } from '../../../shared/cloud-native'
import type { TokenCounts } from '../../../shared/types'
import { canonical, COUNTERS, countsOf, isEmpty, noTokens, num, obj, str, totalOf, type Raw, type Spend } from './counts'

const SAFE_ID = /^[A-Za-z0-9_-]{1,128}$/
const NAME_CHARS = 200

/** A request's input side. */
interface MessageEntry {
  t: 'message'
  id: string
  at: number
  model: string
  fast: boolean
  geo: string | null
  /** Output and searches are always 0: not known from here. */
  tokens: TokenCounts
  /** Set for a sub-agent: its id, the call that started it, or both. */
  agentId?: string
  toolUseId?: string
  agentType?: string
  description?: string
}

/** A model's running totals. `split` is false when the one-hour share of cache writes isn't given. */
type RunningCounts = TokenCounts & { split: boolean }

interface ResultEntry {
  t: 'result'
  id: string
  at: number
  /** When the CLI process started, which tells one process's totals from the next's. */
  origin: number | null
  /** The turn's own output and searches: the main thread's. */
  output: number
  webSearches: number
  models: Record<string, RunningCounts>
}

/** Events just before `at` were not read. */
interface GapEntry {
  t: 'gap'
  at: number
}

/** The whole history up to `at` was read: earlier gaps are filled. */
interface WholeEntry {
  t: 'whole'
  at: number
}

/** An app session showing this cloud session (or, `left`, one that was deleted). */
interface OwnerEntry {
  t: 'owner'
  at: number
  session: string
  left?: true
}

type Entry = MessageEntry | ResultEntry | GapEntry | WholeEntry | OwnerEntry

/**
 * How a batch joins what was read before: `whole` is the session's entire
 * history, `next` carries straight on, `partial` may have missed some before it.
 */
export type CloudCoverage = 'whole' | 'next' | 'partial'

export interface CloudEvent {
  payload: Record<string, unknown>
  /** ISO time. */
  at: string
}

interface Batch {
  entries: Entry[]
  coverage: CloudCoverage
  firstAt: number
  lastAt: number
}

export interface CloudLedger {
  messages: Map<string, MessageEntry>
  results: Map<string, ResultEntry>
  gaps: Set<number>
  /** The app sessions showing it, to clean up with them. */
  owners: Set<string>
  /** Changes whenever the rest does. */
  version: number
}

interface OpenLedger extends CloudLedger {
  id: string
  /** Null when there is nowhere to keep it: it is then only in memory. */
  path: string | null
  loaded: boolean
  /** The file's last line is cut short: start the next one on its own line. */
  torn: boolean
  waiting: Batch[]
  draining: Promise<void> | null
  removed: boolean
}

const ledgers = new Map<string, OpenLedger>()
let versions = 0

/* --- events → entries --------------------------------------------------------- */

function messageOf(payload: Raw, at: number): MessageEntry | null {
  const message = obj(payload.message)
  const usage = obj(message?.usage)
  const id = str(message?.id)
  const model = str(message?.model)
  if (!usage || !id || !model || model === '<synthetic>') return null
  const tokens = { ...countsOf(usage), output: 0, webSearches: 0 }
  if (isEmpty(tokens)) return null
  const agentId = str(payload.agent_id)
  const toolUseId = str(payload.parent_tool_use_id)
  const agentType = str(payload.subagent_type)
  const description = str(payload.task_description)
  return {
    t: 'message',
    id,
    at,
    model,
    fast: usage.speed === 'fast',
    geo: str(usage.inference_geo),
    tokens,
    ...(agentId ? { agentId } : {}),
    ...(toolUseId ? { toolUseId } : {}),
    ...(agentType ? { agentType: agentType.slice(0, NAME_CHARS) } : {}),
    ...(description ? { description: description.slice(0, NAME_CHARS) } : {}),
  }
}

function runningCounts(raw: Raw): RunningCounts {
  const written = num(raw.cacheCreationInputTokens)
  const split = typeof raw.cacheCreationEphemeral1hInputTokens === 'number'
  const oneHour = Math.min(num(raw.cacheCreationEphemeral1hInputTokens), written)
  return {
    input: num(raw.inputTokens),
    output: num(raw.outputTokens),
    cacheRead: num(raw.cacheReadInputTokens),
    cacheWrite5m: written - oneHour,
    cacheWrite1h: oneHour,
    webSearches: num(raw.webSearchRequests),
    split,
  }
}

function resultOf(payload: Raw, at: number): ResultEntry | null {
  const models = new Map<string, RunningCounts>()
  for (const [name, raw] of Object.entries(obj(payload.modelUsage) ?? {})) {
    const counts = obj(raw) && runningCounts(raw as Raw)
    if (!counts || isEmpty(counts)) continue
    const model = canonical(name)
    // `x` and `x[1m]` are one model here.
    const held = models.get(model)
    if (held) for (const c of COUNTERS) counts[c] += held[c]
    models.set(model, { ...counts, split: counts.split && (held?.split ?? true) })
  }
  // Without totals it would look like a new process that had used nothing.
  if (models.size === 0) return null
  const origin = typeof payload.time_origin_ms === 'number' ? payload.time_origin_ms : null
  const own = countsOf(obj(payload.usage) ?? {})
  return {
    t: 'result',
    id: str(payload.uuid) ?? `${origin}:${at}`,
    at,
    origin,
    output: own.output,
    webSearches: own.webSearches,
    models: Object.fromEntries(models),
  }
}

/* --- keeping them ------------------------------------------------------------- */

function warn(what: string, err: unknown): void {
  console.warn(`[token-usage] ${what}:`, (err as Error)?.message ?? err)
}

function folder(): string | null {
  try {
    return join(app.getPath('userData'), 'token-usage')
  } catch {
    return null
  }
}

function open(cloudSessionId: string): OpenLedger | null {
  const id = typeof cloudSessionId === 'string' ? cloudApiSessionId(cloudSessionId) : ''
  if (!SAFE_ID.test(id)) return null
  let ledger = ledgers.get(id)
  if (!ledger) {
    const dir = folder()
    ledger = {
      id,
      path: dir && join(dir, `${id}.jsonl`),
      loaded: false,
      torn: false,
      messages: new Map(),
      results: new Map(),
      gaps: new Set(),
      owners: new Set(),
      version: ++versions,
      waiting: [],
      draining: null,
      removed: false,
    }
    ledgers.set(id, ledger)
  }
  return ledger
}

/** Take an entry in. False when it was already there. */
function take(ledger: CloudLedger, entry: Entry): boolean {
  const isNew = takeNew(ledger, entry)
  if (isNew) ledger.version = ++versions
  return isNew
}

function takeNew(ledger: CloudLedger, entry: Entry): boolean {
  if (entry.t === 'message' || entry.t === 'result') {
    const held: Map<string, Entry> = entry.t === 'message' ? ledger.messages : ledger.results
    if (held.has(entry.id)) return false
    held.set(entry.id, entry)
    return true
  }
  if (entry.t === 'owner') {
    if (entry.left) return ledger.owners.delete(entry.session)
    if (ledger.owners.has(entry.session)) return false
    ledger.owners.add(entry.session)
    return true
  }
  if (entry.t === 'gap') {
    if (ledger.gaps.has(entry.at)) return false
    ledger.gaps.add(entry.at)
    return true
  }
  const filled = [...ledger.gaps].filter((at) => at <= entry.at)
  for (const at of filled) ledger.gaps.delete(at)
  return filled.length > 0
}

const isEntry = (v: unknown): v is Entry => {
  const e = obj(v)
  if (!e || typeof e.at !== 'number') return false
  if (e.t === 'gap' || e.t === 'whole') return true
  if (e.t === 'owner') return !!str(e.session)
  if (e.t === 'message') return !!str(e.id) && !!str(e.model) && !!obj(e.tokens)
  return e.t === 'result' && !!str(e.id) && !!obj(e.models)
}

async function readFile(ledger: OpenLedger): Promise<void> {
  if (ledger.loaded) return
  ledger.loaded = true
  if (!ledger.path) return
  let text: string
  try {
    text = await fs.readFile(ledger.path, 'utf-8')
  } catch {
    return
  }
  ledger.torn = text.length > 0 && !text.endsWith('\n')
  for (const line of text.split('\n')) {
    if (!line) continue
    try {
      const entry: unknown = JSON.parse(line)
      if (isEntry(entry)) take(ledger, entry)
    } catch {
      // Cut short by a crash: the session's history is read again anyway.
    }
  }
}

/** When the newest thing held happened: a batch reaching back past it has missed nothing since. */
const lastKnownAt = (ledger: CloudLedger): number => {
  let last = -Infinity
  for (const e of ledger.messages.values()) last = Math.max(last, e.at)
  for (const e of ledger.results.values()) last = Math.max(last, e.at)
  return last
}

function takeBatch(ledger: OpenLedger, batch: Batch): Entry[] {
  const fresh: Entry[] = []
  if (batch.coverage === 'partial' && batch.firstAt > lastKnownAt(ledger)) fresh.push({ t: 'gap', at: batch.firstAt })
  fresh.push(...batch.entries)
  if (batch.coverage === 'whole') fresh.push({ t: 'whole', at: batch.lastAt })
  return fresh.filter((e) => take(ledger, e))
}

/** Work through what is waiting, in order. Never rejects. */
async function drain(ledger: OpenLedger): Promise<void> {
  await readFile(ledger)
  while (ledger.waiting.length > 0 && !ledger.removed) {
    const added = ledger.waiting.splice(0).flatMap((batch) => takeBatch(ledger, batch))
    if (added.length === 0 || !ledger.path) continue
    const lines = added.map((e) => `${JSON.stringify(e)}\n`).join('')
    try {
      await fs.mkdir(join(ledger.path, '..'), { recursive: true })
      if (ledger.removed) return
      await fs.appendFile(ledger.path, ledger.torn ? `\n${lines}` : lines)
      ledger.torn = false
    } catch (err) {
      warn('could not save cloud usage', err)
    }
  }
}

function settled(ledger: OpenLedger): Promise<void> {
  ledger.draining ??= drain(ledger).finally(() => {
    ledger.draining = null
    if (ledger.waiting.length > 0 && !ledger.removed) void settled(ledger)
  })
  return ledger.draining
}

/**
 * Note what a batch of a cloud session's events (oldest first) says about
 * usage. Safe to repeat, and never throws: the poller must not care.
 */
export function recordCloudEvents(
  owner: { cloudSessionId: string; sessionId: string },
  events: readonly CloudEvent[],
  coverage: CloudCoverage
): void {
  try {
    if (events.length === 0) return
    const ledger = open(owner.cloudSessionId)
    if (!ledger) return
    const entries: Entry[] = []
    for (const { payload, at } of events) {
      const time = Date.parse(at)
      if (!Number.isFinite(time)) continue
      const entry =
        payload.type === 'assistant' ? messageOf(payload, time) : payload.type === 'result' ? resultOf(payload, time) : null
      if (entry) entries.push(entry)
    }
    if (entries.length === 0 && coverage === 'next') return
    const times = events.map((e) => Date.parse(e.at)).filter(Number.isFinite)
    if (times.length === 0) return
    entries.unshift({ t: 'owner', at: times[0], session: owner.sessionId })
    ledger.waiting.push({ entries, coverage, firstAt: times[0], lastAt: times[times.length - 1] })
    void settled(ledger)
  } catch (err) {
    warn('could not note cloud usage', err)
  }
}

/** What is known of a cloud session's usage; null when that is nothing. */
export async function readCloudLedger(cloudSessionId: string): Promise<CloudLedger | null> {
  const ledger = open(cloudSessionId)
  if (!ledger) return null
  do await settled(ledger)
  while (ledger.waiting.length > 0 && !ledger.removed)
  return ledger.messages.size + ledger.results.size > 0 ? ledger : null
}

/** The ledgers an app session is an owner of, saved ones from earlier runs included. */
async function ownedBy(sessionId: string): Promise<OpenLedger[]> {
  const dir = folder()
  const names = dir ? await fs.readdir(dir).catch(() => [] as string[]) : []
  const mention = JSON.stringify(sessionId)
  for (const name of names) {
    const id = name.replace(/\.jsonl$/, '')
    if (id === name || ledgers.has(id)) continue
    const text = await fs.readFile(join(dir!, name), 'utf-8').catch(() => '')
    if (text.includes(mention)) open(id)
  }
  const all = [...ledgers.values()]
  await Promise.all(all.map(settled))
  return all.filter((l) => l.owners.has(sessionId))
}

/** Drop a deleted session's cloud usage, file included, unless another session shares it. Never rejects. */
export async function forgetCloudUsage(sessionId: string): Promise<void> {
  try {
    for (const ledger of await ownedBy(sessionId)) {
      if (ledger.owners.size > 1) {
        const at = Date.now()
        ledger.waiting.push({ entries: [{ t: 'owner', at, session: sessionId, left: true }], coverage: 'next', firstAt: at, lastAt: at })
        await settled(ledger)
        continue
      }
      ledger.removed = true
      ledgers.delete(ledger.id)
      // After any write under way, which would bring the file back.
      await settled(ledger)
      if (ledger.path) await fs.rm(ledger.path, { force: true })
    }
  } catch (err) {
    warn('could not remove cloud usage', err)
  }
}

/* --- entries → who used what ----------------------------------------------------- */

/** `rest`: sub-agent output and helper calls. `unread`: turns whose events were never read. */
export type CloudUser = { kind: 'main' } | { kind: 'agent'; key: string } | { kind: 'rest' } | { kind: 'unread' }

/** The time a result's figures cover: after `from`, up to `to`. */
interface Turn {
  from: number
  to: number
}

export interface CloudSpend {
  who: CloudUser
  at: number
  spend: Spend
  /** The turn it was settled in, or the message it is, when no result covers that. */
  source: Turn | string
}

export interface CloudUsage {
  spends: CloudSpend[]
  agents: Map<string, { description: string | null; agentType: string | null }>
  /** When the last finished turn ended; usage after it is input only. */
  lastResultAt: number | null
}

/** Real process start times are epoch ms; anything smaller only tells processes apart. */
const EPOCH_LIKE = 1e12

interface Pending {
  message: MessageEntry
  who: CloudUser
  /** What no result has covered yet. */
  left: TokenCounts
}

/** Take up to `want` out of `from`, counter by counter. */
function draw(from: TokenCounts, want: TokenCounts): TokenCounts {
  const got = noTokens()
  for (const c of COUNTERS) {
    got[c] = Math.min(from[c], want[c])
    from[c] -= got[c]
  }
  return got
}

const fell = (before: Record<string, RunningCounts>, after: Record<string, RunningCounts>): boolean =>
  Object.entries(before).some(([model, b]) => {
    const a = after[model]
    if (!a) return true
    const written = (t: TokenCounts): number => t.cacheWrite5m + t.cacheWrite1h
    return (
      a.input < b.input ||
      a.output < b.output ||
      a.cacheRead < b.cacheRead ||
      a.webSearches < b.webSearches ||
      written(a) < written(b)
    )
  })

function deltaOf(before: Record<string, RunningCounts> | null, after: Record<string, RunningCounts>): Map<string, RunningCounts> {
  const out = new Map<string, RunningCounts>()
  for (const [model, a] of Object.entries(after)) {
    const b = before?.[model]
    const d = { ...noTokens(), split: a.split && (b?.split ?? true) }
    for (const c of COUNTERS) d[c] = Math.max(0, a[c] - (b?.[c] ?? 0))
    if (!isEmpty(d)) out.set(model, d)
  }
  return out
}

/** Cache writes come without their one-hour share from some versions; the messages know it. */
function splitWrites(delta: RunningCounts, model: string, pending: readonly Pending[]): void {
  if (delta.split) return
  const written = delta.cacheWrite5m + delta.cacheWrite1h
  let oneHour = 0
  for (const p of pending) if (canonical(p.message.model) === model) oneHour += p.left.cacheWrite1h
  delta.cacheWrite1h = Math.min(written, oneHour)
  delta.cacheWrite5m = written - delta.cacheWrite1h
}

/**
 * Split a cloud session's usage between its main thread, its sub-agents and
 * the rest. The totals are the results' (each dated by its result); messages
 * only say whose they are, plus what was used since the last result.
 */
export function splitCloudUsage(ledger: CloudLedger): CloudUsage {
  const results = [...ledger.results.values()].sort((a, b) => a.at - b.at || resultTotal(a) - resultTotal(b))
  const messages = [...ledger.messages.values()].sort((a, b) => a.at - b.at)
  const gaps = [...ledger.gaps]

  // Some events name a sub-agent only by the call that started it.
  const idOfCall = new Map<string, string>()
  for (const m of messages) if (m.agentId && m.toolUseId) idOfCall.set(m.toolUseId, m.agentId)
  const agents: CloudUsage['agents'] = new Map()
  const whoOf = (m: MessageEntry): CloudUser => {
    const key = m.agentId ?? (m.toolUseId && (idOfCall.get(m.toolUseId) ?? m.toolUseId))
    if (!key) return { kind: 'main' }
    const held = agents.get(key)
    agents.set(key, {
      description: held?.description ?? m.description ?? null,
      agentType: held?.agentType ?? m.agentType ?? null,
    })
    return { kind: 'agent', key }
  }

  const spends: CloudSpend[] = []
  const add = (who: CloudUser, at: number, spend: Spend, source: Turn | string): void => {
    if (!isEmpty(spend.tokens)) spends.push({ who, at, spend, source })
  }
  const addMessage = ({ who, message: m }: Pending, tokens: TokenCounts, turn?: Turn): void =>
    add(who, turn?.to ?? m.at, { model: m.model, fast: m.fast, geo: m.geo, tokens }, turn ?? m.id)

  let pending: Pending[] = []
  let next = 0
  let previousAt = -Infinity
  let origin: number | null = null
  const lastOf = new Map<number | null, ResultEntry>()

  for (const result of results) {
    for (; next < messages.length && messages[next].at <= result.at; next++) {
      const message = messages[next]
      pending.push({ message, who: whoOf(message), left: { ...message.tokens } })
    }
    // Not every result names its process: one that doesn't is the last one's,
    // and the first to do so carries on from those before it.
    const unnamed = origin === null ? lastOf.get(null) : undefined
    origin = result.origin ?? origin
    const before = lastOf.get(origin) ?? unnamed
    const restarted = !before || fell(before.models, result.models)
    lastOf.set(origin, result)
    const startedAt = restarted && origin !== null && origin > EPOCH_LIKE ? origin : -Infinity
    const turn: Turn = { from: Math.max(previousAt, startedAt), to: result.at }
    if (restarted) {
      // Whatever the last process used after its last result is in nobody's totals.
      for (const p of pending) if (p.message.at > previousAt && p.message.at < startedAt) addMessage(p, p.left)
      pending = pending.filter((p) => p.message.at > previousAt && p.message.at >= startedAt)
    }

    const deltas = deltaOf(restarted ? null : before.models, result.models)
    // The main thread first: a sub-agent's request can still be running when the turn ends.
    const inOrder = [...pending].sort((a, b) => Number(a.who.kind !== 'main') - Number(b.who.kind !== 'main'))
    for (const [model, delta] of deltas) {
      splitWrites(delta, model, pending)
      for (const p of inOrder) {
        if (canonical(p.message.model) !== model) continue
        const got = draw(delta, p.left)
        for (const c of COUNTERS) p.left[c] -= got[c]
        addMessage(p, got, turn)
      }
    }

    // The turn's own output, on the model that answered last (or did the most).
    const mains = pending.filter((p) => p.who.kind === 'main').reverse()
    const byOutput = [...deltas].sort((a, b) => b[1].output - a[1].output).map(([model]) => model)
    const own = { ...noTokens(), output: result.output, webSearches: result.webSearches }
    for (const model of new Set([...mains.map((p) => canonical(p.message.model)), ...byOutput.slice(0, 1)])) {
      const delta = deltas.get(model)
      if (!delta) continue
      const got = draw(delta, own)
      own.output -= got.output
      own.webSearches -= got.webSearches
      const said = mains.find((p) => canonical(p.message.model) === model)?.message
      add({ kind: 'main' }, result.at, { model, fast: said?.fast ?? false, geo: said?.geo ?? null, tokens: got, combined: true }, turn)
    }

    const missed = gaps.some((at) => at > turn.from && at <= turn.to)
    for (const [model, { split: _split, ...tokens }] of deltas) {
      add({ kind: missed ? 'unread' : 'rest' }, result.at, { model, fast: false, geo: null, tokens, combined: true }, turn)
    }
    pending = pending.filter((p) => !isEmpty(p.left))
    previousAt = result.at
  }

  for (const message of messages.slice(next)) {
    addMessage({ message, who: whoOf(message), left: message.tokens }, message.tokens)
  }
  return { spends, agents, lastResultAt: results.length > 0 ? previousAt : null }
}

/** A request a teleported transcript has: exact, output included. */
export interface PulledRequest {
  id: string
  at: number
  spend: Spend
}

/** Whose share a pulled-down request most likely is. */
const PULLED_ORDER: CloudUser['kind'][] = ['main', 'unread', 'rest', 'agent']

/**
 * What the cloud used beyond the requests that were pulled down to a local
 * transcript. The transcript is exact but often only the main thread; the
 * ledger can lack early turns, or be all there is for sub-agents and for
 * turns after the teleport. So the transcript counts in full, and each turn
 * here only for what is more than the transcript has of that turn.
 */
export function beyondTranscript(spends: readonly CloudSpend[], pulled: readonly PulledRequest[]): CloudSpend[] {
  if (pulled.length === 0) return [...spends]
  const ids = new Set(pulled.map((p) => p.id))
  const inOrder = [...pulled].sort((a, b) => a.at - b.at)
  const out: CloudSpend[] = []
  const turns = new Map<Turn, CloudSpend[]>()
  for (const s of spends) {
    if (typeof s.source !== 'string') turns.set(s.source, [...(turns.get(s.source) ?? []), s])
    else if (!ids.has(s.source)) out.push(s)
  }
  let next = 0
  for (const [turn, held] of [...turns].sort((a, b) => a[0].to - b[0].to)) {
    const has = new Map<string, TokenCounts>()
    for (; next < inOrder.length && inOrder[next].at <= turn.to; next++) {
      if (inOrder[next].at <= turn.from) continue
      const { model, tokens } = inOrder[next].spend
      const sum = has.get(canonical(model)) ?? noTokens()
      for (const c of COUNTERS) sum[c] += tokens[c]
      has.set(canonical(model), sum)
    }
    for (const kind of PULLED_ORDER) {
      for (const s of held) {
        if (s.who.kind !== kind) continue
        const tokens = { ...s.spend.tokens }
        const known = has.get(canonical(s.spend.model))
        if (known) {
          const got = draw(known, tokens)
          for (const c of COUNTERS) tokens[c] -= got[c]
        }
        if (!isEmpty(tokens)) out.push({ ...s, spend: { ...s.spend, tokens } })
      }
    }
  }
  return out
}

const resultTotal = (r: ResultEntry): number => Object.values(r.models).reduce((n, t) => n + totalOf(t), 0)

/** Test-only: forget what is in memory, as a restart would. */
export async function __resetCloudLedgersForTest(): Promise<void> {
  await Promise.all([...ledgers.values()].map(settled))
  ledgers.clear()
}
