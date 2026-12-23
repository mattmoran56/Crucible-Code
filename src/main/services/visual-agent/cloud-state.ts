/**
 * A cloud session's run state, worked out from its events in wire order.
 * Pure: no I/O, no timers.
 *
 *  - a person's `user` message (or the main thread's assistant speaking
 *    after the last result) starts a turn → running;
 *  - the worker's main-thread `result` ends it → idle, and closes any asks
 *    still open (an interrupted turn);
 *  - an open `can_use_tool` control request → needs-input. It closes when
 *    ANY control_response (or control_cancel_request) for its request_id
 *    shows up: answered here, on claude.ai or on another device.
 *
 * The worker also answers the claude.ai page's own control requests
 * (initialize, ui_attach, get_context_usage…), so a control_response counts
 * only when its request_id is an ask we saw or a request we sent.
 */
import { controlResponseIn, permissionRequestIn, type PermissionRequest } from './normalise'
import type { WireEvent } from './cloud-api'

export type CloudRunState = 'idle' | 'running' | 'needs-input'

/** Stream-json payload types we understand (even if we only drop them). */
const KNOWN_PAYLOAD_TYPES = new Set([
  'user',
  'assistant',
  'result',
  'system',
  'control_request',
  'control_response',
  'control_cancel_request',
  'stream_event',
  'rate_limit_event',
  'keep_alive',
  'tool_progress',
  'tool_use_summary',
  'auth_status',
  'streamlined_text',
  'streamlined_tool_use_summary',
  'prompt_suggestion',
  'autocompact_state',
  'env_manager_log',
  'ui_panes',
])

/** Envelope event types that are never part of the conversation. */
const IGNORED_EVENT_TYPES = new Set([
  'env_manager_log',
  'autocompact_state',
  'prompt_suggestion',
  'rate_limit_event',
  'ui_panes',
  'keep_alive',
])

/**
 * Control requests the worker sends that need a person but that this view
 * cannot answer. One left unanswered fails closed (the session goes
 * `unsupported` and the renderer shows claude.ai) rather than leaving a
 * prompt silently unanswered.
 */
const NEEDS_PERSON = new Set(['elicitation'])

/**
 * Control requests a client (the claude.ai page, or this app) sends the
 * worker. They are never a question for a person, whatever they carry.
 */
const CLIENT_REQUESTS = new Set([
  'initialize',
  'interrupt',
  'set_permission_mode',
  'set_model',
  'set_max_thinking_tokens',
  'get_context_usage',
  'ui_attach',
  'mcp_status',
  'mcp_message',
  'mcp_set_servers',
  'rewind_files',
  'end_session',
])

/** A foreign request fails closed only once it has stayed open this long… */
export const FOREIGN_GRACE_MS = 10_000
/** …and across this many batches (answered on claude.ai meanwhile: no harm done). */
export const FOREIGN_GRACE_BATCHES = 2

/** How many recent events the unrecognised-payload rate looks at. */
export const UNKNOWN_WINDOW = 50
/** Fewer than this many unrecognised payloads in the window is never a problem. */
export const UNKNOWN_MIN = 20

export interface CloudTracker {
  turnActive: boolean
  turnStartedAt: string | null
  /** Open `can_use_tool` requests by request_id. */
  asks: Map<string, PermissionRequest>
  /** Every ask request_id seen, open or closed. */
  knownAsks: Set<string>
  /** Asks answered from this app (their ask-result is already shown). */
  answeredHere: Set<string>
  /** Control requests we sent (interrupts) awaiting their response. */
  ourRequests: Set<string>
  /** Open control requests that need a person and that we cannot answer, by id. */
  foreignOpen: Map<string, ForeignRequest>
  /** Recent events: true for an unrecognised payload. */
  recent: boolean[]
}

export interface ForeignRequest {
  subtype: string
  /** When it was first checked (unsupportedReason), ms; null until then. */
  firstCheckedAt: number | null
  /** How many batches it has been open through. */
  checks: number
}

export const newTracker = (): CloudTracker => ({
  turnActive: false,
  turnStartedAt: null,
  asks: new Map(),
  knownAsks: new Set(),
  answeredHere: new Set(),
  ourRequests: new Set(),
  foreignOpen: new Map(),
  recent: [],
})

export const runStateOf = (t: CloudTracker): CloudRunState =>
  t.asks.size > 0 ? 'needs-input' : t.turnActive ? 'running' : 'idle'

export interface Digest {
  /** Run the payload through the normaliser for display. */
  display: boolean
  /** The uuid of a user message (to match our own sends). */
  userUuid: string | null
  /** An ask that just closed (by a response or a cancel). */
  closedAsk: string | null
  /** Asks the turn's result closed unanswered (an interrupted turn). */
  clearedAsks: string[]
  /** The response to a control request we sent. */
  ours: { requestId: string; ok: boolean; error: string | null } | null
}

const SKIP: Digest = { display: false, userUuid: null, closedAsk: null, clearedAsks: [], ours: null }

type Raw = Record<string, unknown>
const obj = (value: unknown): Raw | null =>
  value && typeof value === 'object' && !Array.isArray(value) ? (value as Raw) : null
const str = (value: unknown): string | null => (typeof value === 'string' && value !== '' ? value : null)

/** Whether a `user` payload is a prompt (not just tool results, not Claude Code's own plumbing). */
export function isPrompt(payload: Raw): boolean {
  if (payload.isMeta === true || payload.isSynthetic === true || payload.isCompactSummary === true) return false
  const content = obj(payload.message)?.content
  if (typeof content === 'string') return content.trim() !== '' && !content.trimStart().startsWith('<local-command-')
  if (!Array.isArray(content)) return false
  return content.some((block) => {
    const b = obj(block)
    if (!b) return typeof block === 'string' && block.trim() !== ''
    if (b.type === 'image') return true
    return b.type === 'text' && typeof b.text === 'string' && b.text.trim() !== '' && !b.text.trimStart().startsWith('<local-command-')
  })
}

function noteKind(t: CloudTracker, unknown: boolean): void {
  t.recent.push(unknown)
  if (t.recent.length > UNKNOWN_WINDOW) t.recent.splice(0, t.recent.length - UNKNOWN_WINDOW)
}

const closeAsk = (t: CloudTracker, id: string): boolean => t.asks.delete(id)

/** Fold one event into the tracker. `at` is when it happened. */
export function digest(t: CloudTracker, event: WireEvent, at: string): Digest {
  const payload = event.payload
  const type = typeof payload.type === 'string' ? payload.type : null
  if (IGNORED_EVENT_TYPES.has(event.eventType)) {
    noteKind(t, false)
    return SKIP
  }
  const known = !!type && KNOWN_PAYLOAD_TYPES.has(type)
  noteKind(t, !known)
  if (!known) return SKIP

  switch (type) {
    case 'user': {
      // The worker echoes history back on reconnect; the original is already here.
      if (payload.isReplay === true) return SKIP
      const threadMain = !str(payload.parent_tool_use_id)
      if (threadMain && isPrompt(payload) && !t.turnActive) {
        t.turnActive = true
        t.turnStartedAt = at
      }
      return { ...SKIP, display: true, userUuid: str(payload.uuid) }
    }
    case 'assistant': {
      if (!str(payload.parent_tool_use_id) && !t.turnActive) {
        t.turnActive = true
        t.turnStartedAt = at
      }
      return { ...SKIP, display: true }
    }
    case 'result': {
      if (str(payload.parent_tool_use_id)) return { ...SKIP, display: true }
      t.turnActive = false
      t.turnStartedAt = null
      const clearedAsks = [...t.asks.keys()]
      t.asks.clear()
      t.foreignOpen.clear()
      return { ...SKIP, display: true, clearedAsks }
    }
    case 'system':
      return { ...SKIP, display: true }
    case 'control_request': {
      const asked = permissionRequestIn(payload)
      if (asked) {
        // A repeat of a request we have already seen is not reopened.
        if (!t.knownAsks.has(asked.id)) t.asks.set(asked.id, asked)
        t.knownAsks.add(asked.id)
        return { ...SKIP, display: true }
      }
      const request = obj(payload.request)
      const subtype = str(request?.subtype) ?? ''
      const id = str(payload.request_id)
      // Only the worker's own requests: the page's (set_permission_mode…) are not questions.
      const fromWorker = !CLIENT_REQUESTS.has(subtype) && !t.ourRequests.has(id ?? '')
      if (id && fromWorker && (NEEDS_PERSON.has(subtype) || request?.requires_user_interaction === true)) {
        if (!t.foreignOpen.has(id)) t.foreignOpen.set(id, { subtype: subtype || 'unknown', firstCheckedAt: null, checks: 0 })
      }
      return SKIP
    }
    case 'control_response': {
      const response = controlResponseIn(payload)
      if (!response) return SKIP
      const id = response.requestId
      t.foreignOpen.delete(id)
      if (t.ourRequests.delete(id)) return { ...SKIP, ours: response }
      if (!t.knownAsks.has(id)) return SKIP
      const closed = closeAsk(t, id)
      // Already shown when it was answered from here.
      const display = !t.answeredHere.has(id)
      return { ...SKIP, display, closedAsk: closed ? id : null }
    }
    case 'control_cancel_request': {
      const id = str(payload.request_id)
      if (!id) return SKIP
      t.foreignOpen.delete(id)
      return { ...SKIP, closedAsk: closeAsk(t, id) ? id : null }
    }
    default:
      return SKIP
  }
}

/**
 * Why the session can no longer be shown natively, or null. Checked after
 * each batch (`nowMs`: wall clock), which is what ages foreign requests.
 */
export function unsupportedReason(t: CloudTracker, nowMs: number): string | null {
  for (const foreign of t.foreignOpen.values()) {
    foreign.firstCheckedAt ??= nowMs
    foreign.checks += 1
    if (foreign.checks >= FOREIGN_GRACE_BATCHES && nowMs - foreign.firstCheckedAt >= FOREIGN_GRACE_MS) {
      return `The session is asking for something this view cannot answer (${foreign.subtype})`
    }
  }
  const unknown = t.recent.filter(Boolean).length
  if (unknown >= UNKNOWN_MIN && unknown / t.recent.length > 0.5) {
    return 'The session is sending events this version of the app does not understand'
  }
  return null
}
