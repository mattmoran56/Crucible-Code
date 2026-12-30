/**
 * Cloud-backed visual agents: a cloud session (Claude Code on the web) shown
 * in the same Agent view as a local session. There is no process. The
 * session's events are read from claude.ai's session API (each payload is a
 * stream-json line, so it goes through the same normaliser a local agent
 * uses) and messages, interrupts and permission answers are posted back as
 * events. Frames, tab-status events and snapshots come from agent-frames,
 * exactly as for a local agent.
 *
 * One scheduler polls every cloud agent in the app within one request budget
 * (cloud-scheduler). Agents a person has open (`start`) hold their history;
 * the rest (`ensure`) only follow the run state, so notifications still come
 * for sessions nobody has opened.
 *
 * What the events say about token usage goes to the token usage ledger as
 * they are read (counts only), as a cloud session leaves no transcript here to
 * count later.
 *
 * Not here, on purpose: live spend reporting, transcripts on disk (they would
 * shadow the local transcript after a teleport), forks, model and effort
 * changes. A person answers every permission question; nothing is ever
 * answered automatically. Stopping an agent only stops reading: the cloud
 * session itself is never touched.
 */
import type { CloudNativeStatus } from '../../../shared/cloud-native'
import { cloudApiSessionId } from '../../../shared/cloud-native'
import {
  isInlineImage,
  type VisualAgentAskDecision,
  type VisualAgentEvent,
  type VisualAgentRunState,
  type VisualAgentSnapshot,
  type VisualAgentStartOptions,
} from '../../../shared/visual-agent'
import { handleHookEvent, setCloudRelaySuppressor } from '../notification-server'
import { recordCloudEvents, type CloudCoverage, type CloudEvent } from '../token-usage/cloud-ledger'
import { buildSnapshot, emitAgentFrame, pushHeldEvents, reportTransition } from './agent-frames'
import { checkAttachments, type ImageBlock } from './attachments'
import {
  CloudApiError,
  answerBody,
  classifyResponse,
  eventsPath,
  interruptBody,
  isApiSessionId,
  isMessageStarting,
  newUuid,
  parseEventsPage,
  parsePostResult,
  postEventsPath,
  sessionLifeOf,
  sessionPath,
  userContent,
  userMessageBody,
  type CloudSessionLife,
  type CloudTransport,
  type WireEvent,
} from './cloud-api'
import { historyStep, newHistoryProgress, pollNewer, sortUnique, type HistoryProgress, type PageFetcher } from './cloud-events'
import {
  RequestBudget,
  STATUS_EVERY_POLLS,
  backoffMs,
  cadenceMs,
  pickNext,
  probeBackoffMs,
  withJitter,
} from './cloud-scheduler'
import { digest, newTracker, runStateOf, unsupportedReason, type CloudTracker } from './cloud-state'
import { conversationIdIn, initModelIn, normalise, stampOf, usageIn, usageTotal, type NormaliseContext } from './normalise'

/** The workspace tab cloud agents report status on (the session's Agent tab). */
export const CLOUD_AGENT_TAB = 'agent'
/** A new session's events can 404 briefly: treat that as still connecting this long. */
export const NEW_SESSION_GRACE_MS = 90_000
/** Our message should show up in the session's events within this. */
export const ECHO_TIMEOUT_MS = 20_000
/** A running turn with no new events for this long gets its session status checked. */
export const STUCK_AFTER_MS = 10 * 60_000
/** How many of the newest events an unopened agent reads to learn its state. */
export const SHALLOW_PAGE_SIZE = 50
/** Between two pages of a history load: long enough for other sessions' due polls to go first. */
export const HISTORY_PAGE_GAP_MS = 250

/** Most events read to tell whether a message landed. */
export const LANDED_CAP = 500

export const OLDER_ON_CLAUDE_AI = 'Older messages are on claude.ai'
export const ECHO_MISSING =
  'Your message may not have sent: it has not shown up in the session yet. Check the session on claude.ai.'

interface CloudAgent {
  agentId: string
  opts: VisualAgentStartOptions
  cloudSessionId: string
  apiSessionId: string
  /** Started by the renderer (`start`): shows the history once on screen. Else state only (`ensure`). */
  display: boolean
  /** The full history is held (read while on screen); otherwise only the newest page was read. */
  historyLoaded: boolean
  /** A history load part way through (a page a poll); null when none is going. */
  history: HistoryProgress | null
  events: VisualAgentEvent[]
  ctx: NormaliseContext
  tracker: CloudTracker
  state: VisualAgentRunState
  turnStartedAt: string | null
  model: string
  claudeSessionId: string | null
  usage: { input: number; output: number; total: number } | null
  /** This agent's own link (the global challenge / sign-in state is held separately). */
  status: CloudNativeStatus
  /** Sticky until a retry. */
  unsupported: string | null
  lastSentStatus: string
  lastSeq: number | null
  loaded: boolean
  /** Bumped on every reset; an in-flight poll from an older generation is thrown away. */
  gen: number
  startedAt: number
  focused: boolean
  lastFocusedAt: number
  dueAt: number
  failures: number
  polls: number
  life: CloudSessionLife
  lastEventAt: number
  /** Our sent messages by uuid, with when they should have shown up. */
  pendingEcho: Map<string, number>
  /** Apply the next batch without OS notifications, tab status only (after a reconnect). */
  quietNext: boolean
}

type LinkState =
  | { kind: 'ok' }
  | { kind: 'challenge'; since: string; attempt: number; probeAt: number }
  | { kind: 'signed-out'; attempt: number; probeAt: number }

const agents = new Map<string, CloudAgent>()
/** Focus said before the agent was started. */
const earlyFocus = new Set<string>()
let link: LinkState = { kind: 'ok' }
/** No polling before this (a 429 anywhere slows everyone). */
let pausedUntil = 0
let budget = new RequestBudget(() => Date.now())
let transport: CloudTransport | null = null
let transportFactory: (() => CloudTransport) | null = null
let offCredentials: (() => void) | null = null
let loopTimer: ReturnType<typeof setTimeout> | null = null
let polling = false

const now = (): number => Date.now()
const nowIso = (): string => new Date().toISOString()
const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

/** Where requests go. The real one is created on first use (it needs Electron's app ready). */
export function setCloudTransportFactory(factory: () => CloudTransport): void {
  transportFactory = factory
}

function getTransport(): CloudTransport {
  if (transport) return transport
  if (!transportFactory) throw new Error('No transport for cloud sessions')
  transport = transportFactory()
  offCredentials = transport.onCredentialsChanged?.(onCredentialsChanged) ?? null
  return transport
}

/* --- status ---------------------------------------------------------------- */

function effectiveStatus(a: CloudAgent): CloudNativeStatus {
  if (a.unsupported) return { kind: 'unsupported', reason: a.unsupported }
  if (link.kind === 'challenge') return { kind: 'challenge', since: link.since }
  if (link.kind === 'signed-out') return { kind: 'signed-out' }
  return a.status
}

function sendStatus(a: CloudAgent): void {
  const status = effectiveStatus(a)
  const key = JSON.stringify(status)
  if (key === a.lastSentStatus) return
  a.lastSentStatus = key
  console.log(`[cloud-agent] ${a.agentId}: link ${status.kind}`)
  emitAgentFrame(a.agentId, { t: 'cloud-status', status })
}

function setOwnStatus(a: CloudAgent, status: CloudNativeStatus): void {
  a.status = status
  sendStatus(a)
}

function setUnsupported(a: CloudAgent, reason: string): void {
  if (a.unsupported) return
  a.unsupported = reason
  sendStatus(a)
}

function broadcastStatus(): void {
  for (const a of agents.values()) sendStatus(a)
}

/** The agent a person most likely has in front of them: focused, else the last one focused. */
function attentionAgent(): CloudAgent | null {
  let best: CloudAgent | null = null
  for (const a of agents.values()) {
    if (a.unsupported) continue
    if (!best || (a.focused && !best.focused) || (a.focused === best.focused && a.lastFocusedAt > best.lastFocusedAt)) {
      best = a
    }
  }
  return best
}

function setLinkBad(kind: 'challenge' | 'signed-out'): void {
  if (link.kind === kind) {
    link.attempt += 1
    link.probeAt = now() + probeBackoffMs(link.attempt)
    return
  }
  const firstEpisode = link.kind !== 'challenge' && kind === 'challenge'
  link =
    kind === 'challenge'
      ? { kind, since: nowIso(), attempt: 0, probeAt: now() + probeBackoffMs(0) }
      : { kind, attempt: 0, probeAt: now() + probeBackoffMs(0) }
  console.log(`[cloud-agent] claude.ai link: ${kind}`)
  broadcastStatus()
  // One attention event per challenge, on the session the person is most likely looking at.
  if (firstEpisode) {
    const a = attentionAgent()
    if (a) handleHookEvent(a.opts.sessionId, CLOUD_AGENT_TAB, 'notification')
  }
}

function linkRecovered(): void {
  if (link.kind === 'ok') return
  console.log('[cloud-agent] claude.ai link: ok')
  link = { kind: 'ok' }
  for (const a of agents.values()) {
    a.quietNext = true
    a.dueAt = Math.min(a.dueAt, now())
  }
  broadcastStatus()
}

function onCredentialsChanged(): void {
  if (link.kind === 'ok') return
  link.probeAt = now()
  link.attempt = 0
  wake()
}

/* --- requests -------------------------------------------------------------- */

/** Thrown for a read whose agent was disposed or reset while it waited its turn. */
class StaleRead extends Error {}

async function call(
  a: Pick<CloudAgent, 'apiSessionId'>,
  method: 'GET' | 'POST',
  path: string,
  body?: unknown,
  current?: () => boolean
): Promise<unknown> {
  const write = method === 'POST'
  if (!write) {
    for (let wait = budget.waitMs(); wait > 0; wait = budget.waitMs()) await sleep(wait)
    if (current && !current()) throw new StaleRead('stale read')
  }
  budget.take(write)
  let res
  try {
    res = await getTransport().request({ method, path, body, apiSessionId: a.apiSessionId })
  } catch (err) {
    throw new CloudApiError({ kind: 'network', message: `Could not reach claude.ai: ${(err as Error)?.message ?? err}` })
  }
  const classified = classifyResponse(res, { write })
  if (classified.kind !== 'ok') throw new CloudApiError(classified)
  linkRecovered()
  return classified.json
}

/** Pages of `a`'s events; `current` false (disposed, reset) stops before the request goes out. */
function pageFetcher(a: Pick<CloudAgent, 'apiSessionId'>, current?: () => boolean): PageFetcher {
  return async (cursor, limit) => {
    const json = await call(a, 'GET', eventsPath(a.apiSessionId, limit, cursor), undefined, current)
    const page = parseEventsPage(json)
    if ('error' in page) throw new CloudApiError({ kind: 'unsupported', reason: page.error })
    return page
  }
}

/** A failed read: what it means for the agent and the link, and when to try again. */
function handleFailure(a: CloudAgent, err: unknown): void {
  const result =
    err instanceof CloudApiError ? err.result : { kind: 'network' as const, message: (err as Error)?.message ?? String(err) }
  switch (result.kind) {
    case 'challenge':
    case 'signed-out':
      setLinkBad(result.kind)
      return
    case 'not-found':
      if (now() - a.startedAt < NEW_SESSION_GRACE_MS) {
        a.failures += 1
        a.dueAt = now() + backoffMs(a.failures, null, 3_000, 15_000)
        setOwnStatus(a, { kind: 'connecting' })
        return
      }
      setUnsupported(a, 'claude.ai has no events for this session (404)')
      return
    case 'unsupported':
      setUnsupported(a, result.reason)
      return
    case 'refused':
      setUnsupported(a, result.message)
      return
    case 'retry':
    case 'network': {
      a.failures += 1
      const retryAfter = result.kind === 'retry' ? result.retryAfterMs : null
      const delay = backoffMs(a.failures, retryAfter)
      a.dueAt = now() + delay
      if (result.kind === 'retry' && result.rateLimited) pausedUntil = Math.max(pausedUntil, a.dueAt)
      // Caught up after: whatever changed meanwhile shows on the tab, without an OS notification.
      a.quietNext = true
      setOwnStatus(a, { kind: 'error', message: result.message, retryingAt: new Date(a.dueAt).toISOString() })
      return
    }
  }
}

/** A failed write: the link side effects, then an error for the person. */
function writeFailure(a: CloudAgent, err: unknown, what: string): Error {
  const result = err instanceof CloudApiError ? err.result : null
  if (result?.kind === 'challenge' || result?.kind === 'signed-out') {
    setLinkBad(result.kind)
    return new Error(
      result.kind === 'challenge'
        ? `claude.ai wants a browser check before ${what} can go through`
        : `Sign in to claude.ai to send ${what}`
    )
  }
  if (result?.kind === 'unsupported') setUnsupported(a, result.reason)
  const message = err instanceof Error ? err.message : String(err)
  return new Error(`Could not send ${what}: ${message}`)
}

async function post(a: CloudAgent, body: unknown, what: string): Promise<void> {
  let json: unknown
  try {
    json = await call(a, 'POST', postEventsPath(a.apiSessionId), body)
  } catch (err) {
    throw writeFailure(a, err, what)
  }
  const result = parsePostResult(json)
  if ('error' in result) {
    setUnsupported(a, result.error)
    throw new Error(`Could not send ${what}: ${result.error}`)
  }
}

/* --- applying events --------------------------------------------------------- */

function emitState(a: CloudAgent): void {
  emitAgentFrame(a.agentId, { t: 'state', state: a.state, turnStartedAt: a.turnStartedAt })
}

/** Take the tracker's run state and report the transition: on the tab only (no OS notification) when `quiet`. */
function syncState(a: CloudAgent, quiet: boolean): void {
  const next = runStateOf(a.tracker)
  const prev = a.state
  const startedChanged = a.turnStartedAt !== a.tracker.turnStartedAt
  a.turnStartedAt = a.tracker.turnStartedAt
  if (prev === next && !startedChanged) return
  a.state = next
  if (prev !== next) console.log(`[cloud-agent] ${a.agentId}: ${prev} -> ${next}${quiet ? ' (quiet)' : ''}`)
  emitState(a)
  reportTransition(a.opts.sessionId, CLOUD_AGENT_TAB, prev, next, quiet ? { silent: true } : undefined)
}

/** Notes are made here, not read: numbered app-wide, so a later load's never collide with an earlier one's. */
let noteCount = 0

function noteEvent(a: CloudAgent, label: string, text: string): VisualAgentEvent {
  return { uuid: `${a.agentId}:note:${++noteCount}`, seq: a.ctx.seq++, threadId: 'main', at: nowIso(), kind: 'note', source: 'meta', label, text }
}

function errorFrame(a: CloudAgent, message: string): void {
  emitAgentFrame(a.agentId, { t: 'error', message })
}

function closedAskEvent(a: CloudAgent, key: string, id: string, at: string, history: boolean): VisualAgentEvent {
  return {
    uuid: `${a.agentId}:${key}`,
    seq: a.ctx.seq++,
    threadId: 'main',
    at,
    kind: 'ask-result',
    id,
    decision: 'deny',
    ...(history ? { replayed: true } : {}),
  }
}

/** Fold wire events (ascending) into the agent: run state, meta, token usage and (when shown) events. */
function apply(
  a: CloudAgent,
  wire: readonly WireEvent[],
  opts: { quiet: boolean; history: boolean; coverage: CloudCoverage }
): void {
  const out: VisualAgentEvent[] = []
  const read: CloudEvent[] = []
  for (const event of wire) {
    if (a.lastSeq !== null && event.seq <= a.lastSeq) continue
    a.lastSeq = event.seq
    const payload = event.payload
    const at = stampOf(payload) ?? event.createdAt ?? nowIso()
    const d = digest(a.tracker, event, at)
    read.push({ payload, at })

    if (d.userUuid) a.pendingEcho.delete(d.userUuid)
    if (d.ours && !d.ours.ok && !opts.history) errorFrame(a, `The session refused that: ${d.ours.error ?? 'unknown error'}`)

    const conversation = conversationIdIn(payload)
    const model = initModelIn(payload)
    if ((conversation && conversation !== a.claudeSessionId) || (model && model !== a.model)) {
      a.claudeSessionId = conversation ?? a.claudeSessionId
      a.model = model ?? a.model
      emitAgentFrame(a.agentId, { t: 'session', claudeSessionId: a.claudeSessionId ?? '', model: a.model })
    }
    const usage = usageIn(payload)
    if (usage) {
      a.usage = { input: usage.input, output: usage.output, total: usageTotal(usage) }
      emitAgentFrame(a.agentId, { t: 'usage', usage: a.usage })
    }

    if (!a.display) continue
    let made: VisualAgentEvent[] = []
    if (d.display) {
      let n = 0
      a.ctx.now = () => at
      a.ctx.fallbackId = () => `${a.agentId}:${event.seq}:${n++}`
      a.ctx.replayed = opts.history
      made = normalise(payload, a.ctx)
      // An ask from history can still be open, and answered from here.
      if (opts.history) for (const e of made) if (e.kind === 'ask') delete e.replayed
    }
    // Closed without a decision we can read (an error reply, a cancel): still close it on screen.
    if (d.closedAsk && !made.some((e) => e.kind === 'ask-result') && !a.tracker.answeredHere.has(d.closedAsk)) {
      made.push(closedAskEvent(a, `${event.seq}:closed`, d.closedAsk, at, opts.history))
    }
    // Left open by an interrupted turn. Not shown yet (same batch): it reads
    // "never answered". Already shown: closed like a cancel.
    for (const id of d.clearedAsks) {
      const unsent = out.find((e) => e.kind === 'ask' && e.id === id)
      if (unsent) unsent.replayed = true
      else made.push(closedAskEvent(a, `${event.seq}:cleared:${id}`, id, at, opts.history))
    }
    out.push(...made)
  }
  recordCloudEvents({ cloudSessionId: a.cloudSessionId, sessionId: a.opts.sessionId }, read, opts.coverage)
  a.ctx.replayed = false
  if (wire.length > 0) a.lastEventAt = now()
  if (out.length > 0) pushHeldEvents(a.agentId, a.events, out)
  const reason = unsupportedReason(a.tracker, now())
  if (reason) setUnsupported(a, reason)
  syncState(a, opts.quiet)
}

/* --- polling ----------------------------------------------------------------- */

async function checkLife(a: CloudAgent): Promise<void> {
  const life = sessionLifeOf(await call(a, 'GET', sessionPath(a.apiSessionId)))
  a.life = life
  // Stuck-running guard: an ended session is not working, and neither is an
  // idle one that has said nothing for a while (its result never came).
  const quietFor = now() - a.lastEventAt
  const stuck = life === 'ended' || (life === 'idle' && quietFor >= STUCK_AFTER_MS)
  if (stuck && a.tracker.turnActive && a.tracker.asks.size === 0) {
    a.tracker.turnActive = false
    a.tracker.turnStartedAt = null
    syncState(a, true)
  }
}

/**
 * The first read. The whole history only for an agent on screen: every cloud
 * session in the project is started at app load, and paging them all back
 * would spend the request budget on conversations nobody is looking at. The
 * rest read the newest page, enough for the run state.
 *
 * The history comes a page a poll, so other sessions' polls go in between;
 * null until its last page is in. A failed page is read again next time.
 */
async function firstLoad(
  a: CloudAgent,
  current: () => boolean
): Promise<{ events: WireEvent[]; full: boolean; capped: boolean } | null> {
  const fetchPage = pageFetcher(a, current)
  if (!a.history && (!a.display || !a.focused)) {
    return { events: (await pollNewer(fetchPage, null, { pageSize: SHALLOW_PAGE_SIZE })).events, full: false, capped: false }
  }
  const p = (a.history ??= newHistoryProgress())
  await historyStep(p, fetchPage)
  if (!p.done) return null
  a.history = null
  return { events: sortUnique(p.read), full: true, capped: p.capped }
}

/** An agent on screen that holds only the newest page: read its whole history now. */
function maybeLoadHistory(a: CloudAgent): void {
  if (a.display && a.focused && a.loaded && !a.historyLoaded && !a.unsupported) resetHistory(a)
}

async function pollAgent(a: CloudAgent): Promise<void> {
  const gen = a.gen
  const current = (): boolean => agents.get(a.agentId) === a && a.gen === gen
  try {
    if (!a.loaded) {
      const load = await firstLoad(a, current)
      if (!current()) return
      if (!load) {
        // More history to read: the next page once other due polls have had a go.
        a.failures = 0
        a.dueAt = now() + HISTORY_PAGE_GAP_MS
        return
      }
      // Whatever the renderer still holds (an earlier agent on this id, released) is not this load's.
      if (a.display) emitAgentFrame(a.agentId, { t: 'events-reset' })
      if (load.capped) pushHeldEvents(a.agentId, a.events, [noteEvent(a, OLDER_ON_CLAUDE_AI, 'This view starts partway through the session. Open it on claude.ai to see everything.')])
      // A page that isn't full is all there is.
      const whole = load.full ? !load.capped : load.events.length < SHALLOW_PAGE_SIZE
      apply(a, load.events, { quiet: true, history: true, coverage: whole ? 'whole' : 'partial' })
      a.loaded = true
      a.historyLoaded = load.full
      a.lastEventAt = now()
      await checkLife(a)
    } else if (a.life === 'ended') {
      await checkLife(a)
    } else {
      // Loaded with nothing in it: every event is new, not just the newest page's.
      const polled = await pollNewer(pageFetcher(a, current), a.lastSeq ?? -1)
      if (!current()) return
      if (polled.gap && a.display) {
        pushHeldEvents(a.agentId, a.events, [noteEvent(a, 'Some messages were skipped', 'The view fell behind; open the session on claude.ai to see the messages in between.')])
      }
      const quiet = a.quietNext
      a.quietNext = false
      apply(a, polled.events, { quiet, history: false, coverage: polled.gap ? 'partial' : 'next' })
      a.polls += 1
      const busy = a.state === 'running'
      if (a.polls % STATUS_EVERY_POLLS === 0 || (busy && now() - a.lastEventAt >= STUCK_AFTER_MS)) await checkLife(a)
    }
    if (!current()) return
    a.failures = 0
    if (!a.unsupported) setOwnStatus(a, { kind: 'live' })
    checkEchoes(a)
    a.dueAt = now() + withJitter(cadenceOf(a))
    maybeLoadHistory(a)
  } catch (err) {
    if (!current()) return
    handleFailure(a, err)
  }
}

function checkEchoes(a: CloudAgent): void {
  const t = now()
  for (const [uuid, deadline] of a.pendingEcho) {
    if (deadline > t) continue
    a.pendingEcho.delete(uuid)
    errorFrame(a, ECHO_MISSING)
  }
}

const cadenceOf = (a: CloudAgent): number =>
  cadenceMs({
    focused: a.focused,
    busy: a.state === 'running' || a.state === 'needs-input' || a.pendingEcho.size > 0,
    ended: a.life === 'ended',
  })

const pollable = (): CloudAgent[] => [...agents.values()].filter((a) => !a.unsupported)

function nextDelay(): number | null {
  const t = now()
  if (link.kind !== 'ok') return attentionAgent() ? Math.max(0, link.probeAt - t) : null
  const next = pickNext(pollable(), t)
  if (!next) return null
  return Math.max(0, next.dueAt - t, pausedUntil - t, budget.waitMs())
}

async function tick(): Promise<void> {
  loopTimer = null
  polling = true
  try {
    if (link.kind !== 'ok') {
      // One request at a time probes the link; everything else waits.
      if (now() >= link.probeAt) {
        const a = attentionAgent()
        if (a) {
          await pollAgent(a)
          // Failed some other way (network): probe again on the same backoff.
          const after = link as LinkState
          if (after.kind !== 'ok' && after.probeAt <= now()) {
            after.attempt += 1
            after.probeAt = now() + probeBackoffMs(after.attempt)
          }
        }
      }
    } else {
      const next = pickNext(pollable(), now())
      if (next && next.dueAt <= now() && pausedUntil <= now()) await pollAgent(next)
    }
  } catch (err) {
    console.warn('[cloud-agent] poll failed:', (err as Error)?.message ?? err)
  } finally {
    polling = false
    wake()
  }
}

/** (Re)arm the scheduler for the next due poll. */
function wake(): void {
  if (polling) return
  if (loopTimer) clearTimeout(loopTimer)
  loopTimer = null
  const delay = nextDelay()
  if (delay === null) return
  loopTimer = setTimeout(() => void tick(), delay)
}

/* --- public API -------------------------------------------------------------- */

function resetHistory(a: CloudAgent): void {
  a.gen += 1
  // The renderer holds what was emitted so far; without this the older
  // history would be appended after the newest page.
  if (a.events.length > 0) emitAgentFrame(a.agentId, { t: 'events-reset' })
  a.events = []
  a.ctx = { seq: 0, fallbackId: () => '', now: nowIso, lastSession: null }
  a.tracker = newTracker()
  a.lastSeq = null
  a.loaded = false
  a.historyLoaded = false
  a.history = null
  a.failures = 0
  a.dueAt = now()
  a.pendingEcho.clear()
  setOwnStatus(a, { kind: 'connecting' })
}

function createAgent(opts: VisualAgentStartOptions, display: boolean): CloudAgent {
  const cloudSessionId = opts.cloud!.cloudSessionId
  const apiSessionId = cloudApiSessionId(cloudSessionId)
  if (!isApiSessionId(apiSessionId)) throw new Error(`Not a cloud session id: ${String(cloudSessionId)}`)
  const focused = earlyFocus.delete(opts.agentId)
  const a: CloudAgent = {
    agentId: opts.agentId,
    opts,
    cloudSessionId,
    apiSessionId,
    display,
    historyLoaded: false,
    history: null,
    events: [],
    ctx: { seq: 0, fallbackId: () => '', now: nowIso, lastSession: null },
    tracker: newTracker(),
    state: 'starting',
    turnStartedAt: null,
    model: '',
    claudeSessionId: null,
    usage: null,
    status: { kind: 'connecting' },
    unsupported: null,
    lastSentStatus: '',
    lastSeq: null,
    loaded: false,
    gen: 0,
    startedAt: now(),
    focused,
    lastFocusedAt: focused ? now() : 0,
    dueAt: now(),
    failures: 0,
    polls: 0,
    life: 'unknown',
    lastEventAt: now(),
    pendingEcho: new Map(),
    quietNext: false,
  }
  agents.set(a.agentId, a)
  sendStatus(a)
  return a
}

function snapshotOf(a: CloudAgent): VisualAgentSnapshot {
  return buildSnapshot({
    agentId: a.agentId,
    claudeSessionId: a.claudeSessionId,
    model: a.model,
    state: a.state,
    events: a.events,
    partial: null,
    usage: a.usage,
    forks: [],
    turnStartedAt: a.turnStartedAt,
    effort: null,
    cloudStatus: effectiveStatus(a),
  })
}

function checkCloudOpts(opts: VisualAgentStartOptions): void {
  if (!opts || typeof opts.agentId !== 'string' || !opts.agentId) throw new Error('agentId is required')
  if (typeof opts.sessionId !== 'string' || !opts.sessionId) throw new Error('sessionId is required')
  if (!opts.cloud || typeof opts.cloud.cloudSessionId !== 'string') throw new Error('cloud.cloudSessionId is required')
  // "Clear" starts a new conversation: a cloud session cannot be restarted from here.
  if (opts.fresh) throw new Error('Not available for cloud sessions')
}

/** Find (or replace, when it now points at another cloud session) the agent for `opts`. */
function existingFor(opts: VisualAgentStartOptions): CloudAgent | null {
  const a = agents.get(opts.agentId)
  if (!a) return null
  if (a.cloudSessionId === opts.cloud!.cloudSessionId) return a
  disposeCloudAgent(a.agentId)
  return null
}

/**
 * Start (or keep) the agent for a cloud session, ready to be shown. Returns
 * at once with whatever is held. The history is read the first time the
 * agent is on screen (`focusCloudAgent`) and arrives as `event` frames
 * (marked `replayed`, asks excepted) once it has loaded; until then the
 * agent follows only the run state, like `ensureCloudAgent`.
 */
export function startCloudAgent(opts: VisualAgentStartOptions): VisualAgentSnapshot {
  checkCloudOpts(opts)
  let a = existingFor(opts)
  if (a && !a.display) {
    a.display = true
    a.opts = { ...a.opts, ...opts }
    maybeLoadHistory(a)
  }
  if (!a) a = createAgent(opts, true)
  wake()
  return snapshotOf(a)
}

/**
 * Keep a background poller on a session nobody has open, for its run state,
 * attention dots and notifications. No history is held. A no-op for an
 * agent that already exists.
 */
export function ensureCloudAgent(opts: VisualAgentStartOptions): void {
  checkCloudOpts(opts)
  if (existingFor(opts)) return
  createAgent(opts, false)
  wake()
}

/** Whether the agent is on screen: it is polled faster while it is, and first when several are due. */
export function focusCloudAgent(agentId: string, visible: boolean): void {
  const a = agents.get(agentId)
  if (!a) {
    if (visible) earlyFocus.add(agentId)
    else earlyFocus.delete(agentId)
    return
  }
  if (a.focused === !!visible) return
  a.focused = !!visible
  if (a.focused) {
    a.lastFocusedAt = now()
    a.dueAt = Math.min(a.dueAt, now())
    maybeLoadHistory(a)
  }
  wake()
}

/**
 * Check the link again now: after a sign-in or a passed browser check, or to
 * give an `unsupported` session another go (its history is read again).
 * Without an id, every cloud agent.
 */
export function retryCloudAgent(agentId?: string | null): void {
  const targets = agentId ? [agents.get(agentId)].filter((a): a is CloudAgent => !!a) : [...agents.values()]
  for (const a of targets) {
    if (a.unsupported) {
      a.unsupported = null
      a.startedAt = now()
      resetHistory(a)
    } else {
      a.failures = 0
      a.dueAt = now()
    }
    sendStatus(a)
  }
  if (link.kind !== 'ok') {
    link.attempt = 0
    link.probeAt = now()
  }
  pausedUntil = 0
  wake()
}

export function isCloudAgent(agentId: string): boolean {
  return agents.has(agentId)
}

function requireAgent(agentId: string): CloudAgent {
  const a = agents.get(agentId)
  if (!a) throw new Error(`No cloud agent ${agentId}`)
  return a
}

/** The images a message carries. Anything else cannot reach a cloud session from here. */
function imagesOf(attachments: unknown): ImageBlock[] {
  const files = checkAttachments(attachments)
  return files.map((file) => {
    if (!isInlineImage(file)) {
      throw new Error(`${file.name} can't be sent to a cloud session: only images (PNG, JPEG, GIF, WebP up to 5 MB) can be attached`)
    }
    return { type: 'image', source: { type: 'base64', media_type: file.type, data: file.data } }
  })
}

/**
 * Post a message. Nothing is shown from here: the session's own copy shows
 * up with the next poll (the renderer has an optimistic bubble meanwhile).
 */
export async function sendCloudAgentMessage(agentId: string, text: string, attachments?: unknown): Promise<void> {
  const a = requireAgent(agentId)
  if (typeof text !== 'string') return
  const images = imagesOf(attachments)
  if (!text.trim() && images.length === 0) return
  const uuid = newUuid()
  // Before the POST: a poll can see the echo before the POST returns.
  a.pendingEcho.set(uuid, now() + ECHO_TIMEOUT_MS)
  try {
    await post(a, userMessageBody(a.apiSessionId, uuid, userContent(text, images)), 'the message')
  } catch (err) {
    a.pendingEcho.delete(uuid)
    throw err
  }
  a.life = a.life === 'ended' ? 'unknown' : a.life
  if (!a.tracker.turnActive) {
    a.tracker.turnActive = true
    a.tracker.turnStartedAt = nowIso()
  }
  syncState(a, false)
  a.dueAt = Math.min(a.dueAt, now() + 1_000)
  wake()
}

/**
 * Whether the session has a message starting with `opening`: true, false (its
 * events were read back to the start without one), or null when that can't be
 * told — not readable right now, or too long to read in full. Needs no agent,
 * and leaves the link state to the pollers.
 */
export async function cloudMessageLanded(cloudSessionId: string, opening: string): Promise<boolean | null> {
  const apiSessionId = cloudApiSessionId(cloudSessionId)
  if (!isApiSessionId(apiSessionId)) throw new Error(`Not a cloud session id: ${String(cloudSessionId)}`)
  if (link.kind !== 'ok' || pausedUntil > now()) return null
  const fetchPage = pageFetcher({ apiSessionId })
  const p = newHistoryProgress()
  try {
    while (!p.done) {
      const seen = p.read.length
      await historyStep(p, fetchPage, { cap: LANDED_CAP })
      if (p.read.slice(seen).some((e) => isMessageStarting(e, opening))) return true
    }
  } catch {
    return null
  }
  return p.capped ? null : false
}

export async function interruptCloudAgent(agentId: string): Promise<void> {
  const a = requireAgent(agentId)
  const requestId = newUuid()
  a.tracker.ourRequests.add(requestId)
  try {
    await post(a, interruptBody(requestId), 'the interrupt')
  } catch (err) {
    a.tracker.ourRequests.delete(requestId)
    throw err
  }
  a.dueAt = Math.min(a.dueAt, now() + 1_000)
  wake()
}

/** Answer an open permission question or AskUserQuestion. Only ever on a person's explicit call. */
export async function answerCloudAgent(
  agentId: string,
  requestId: string,
  decision: VisualAgentAskDecision,
  answers?: Record<string, string>
): Promise<void> {
  const a = requireAgent(agentId)
  const request = a.tracker.asks.get(requestId)
  if (!request) throw new Error('That question is no longer waiting for an answer')
  if (decision !== 'allow' && decision !== 'always' && decision !== 'deny') {
    throw new Error(`Unknown decision ${String(decision)}`)
  }
  await post(a, answerBody(request, decision, answers), 'the answer')
  // Answered meanwhile somewhere else (the poll closed it): nothing more to show.
  if (!a.tracker.asks.delete(requestId)) return
  a.tracker.answeredHere.add(requestId)
  if (a.display) {
    pushHeldEvents(a.agentId, a.events, [
      { uuid: `${a.agentId}:answer:${requestId}`, seq: a.ctx.seq++, threadId: 'main', at: nowIso(), kind: 'ask-result', id: requestId, decision },
    ])
  }
  syncState(a, false)
  a.dueAt = Math.min(a.dueAt, now() + 1_000)
  wake()
}

/** Stop reading the session and forget it. The cloud session itself is left alone. */
export function stopCloudAgent(agentId: string): void {
  disposeCloudAgent(agentId)
}

export function getCloudAgentState(agentId: string): VisualAgentSnapshot | null {
  const a = agents.get(agentId)
  return a ? snapshotOf(a) : null
}

export function disposeCloudAgent(agentId: string): void {
  const a = agents.get(agentId)
  if (!a) return
  agents.delete(agentId)
  earlyFocus.delete(agentId)
  a.gen += 1
  a.events = []
  a.pendingEcho.clear()
  wake()
}

/** Dispose every cloud agent of a deleted session. Returns how many there were. */
export function disposeCloudAgentsForSession(sessionId: string): number {
  const ids = [...agents.values()].filter((a) => a.opts.sessionId === sessionId).map((a) => a.agentId)
  for (const id of ids) disposeCloudAgent(id)
  return ids.length
}

/** App quit: stop all polling. */
export function killAllCloudAgents(): void {
  for (const id of [...agents.keys()]) disposeCloudAgent(id)
  if (loopTimer) clearTimeout(loopTimer)
  loopTimer = null
  offCredentials?.()
  offCredentials = null
}

/**
 * Whether a live native poller already covers the session a claude.ai page
 * notification is about (so the page's copy would be a repeat). By cloud
 * session id when the notification names one, else by app session.
 */
export function cloudPollerCovers(contextId: string | null, cloudSessionId: string | null): boolean {
  for (const a of agents.values()) {
    const matches = cloudSessionId ? a.cloudSessionId === cloudSessionId : !!contextId && a.opts.sessionId === contextId
    if (matches && effectiveStatus(a).kind === 'live') return true
  }
  return false
}

setCloudRelaySuppressor(cloudPollerCovers)

/** Test-only: forget everything and use `t` for requests. */
export function __resetCloudAgentsForTest(t: CloudTransport | null = null): void {
  for (const id of [...agents.keys()]) agents.delete(id)
  earlyFocus.clear()
  if (loopTimer) clearTimeout(loopTimer)
  loopTimer = null
  polling = false
  link = { kind: 'ok' }
  pausedUntil = 0
  budget = new RequestBudget(() => Date.now())
  offCredentials?.()
  offCredentials = null
  transport = null
  if (t) transportFactory = () => t
}
