/**
 * claude.ai's Claude Code session API, as the native cloud session view uses
 * it: the paths, the request bodies, and what each kind of answer means.
 * Pure — the request itself goes through a `CloudTransport` (cloud-transport
 * has the real one), so tests drive all of this with a fake.
 *
 * The API is not a public contract. Everything here is defensive: an answer
 * that does not look like what we expect is classified (challenge, signed
 * out, unsupported…) rather than guessed at, and the renderer falls back to
 * the embedded claude.ai page.
 */
import { randomUUID } from 'node:crypto'
import type { VisualAgentAskDecision } from '../../../shared/visual-agent'
import type { PermissionRequest } from './normalise'
import type { ImageBlock } from './attachments'
import { QUESTION_TOOL, permissionResponseFrame, questionAnswerFrame } from './launch'

/** The only origin requests go to. */
export const CLAUDE_AI_ORIGIN = 'https://claude.ai'
export const ANTHROPIC_VERSION = '2023-06-01'

export interface CloudResponse {
  status: number
  /** Lower-cased header names. */
  headers: Record<string, string>
  text: string
}

export interface CloudRequest {
  method: 'GET' | 'POST'
  /** A path on claude.ai, starting with `/v1/`. */
  path: string
  /** JSON body (POST only). */
  body?: unknown
  /** The `cse_…` session the request is about (for the Referer). */
  apiSessionId: string
}

/**
 * How requests reach claude.ai. The real one fetches on the signed-in
 * claude.ai partition; a hidden-page proxy could stand in for it later.
 * Throws only for a network failure; any HTTP answer is returned.
 */
export interface CloudTransport {
  request(req: CloudRequest): Promise<CloudResponse>
  /** Calls `cb` when the partition's claude.ai cookies change (a sign-in, a passed check). */
  onCredentialsChanged?(cb: () => void): () => void
}

/** Headers every request carries. Never logged. */
export const requestHeaders = (req: CloudRequest): Record<string, string> => ({
  'anthropic-version': ANTHROPIC_VERSION,
  Origin: CLAUDE_AI_ORIGIN,
  Referer: `${CLAUDE_AI_ORIGIN}/code/${req.apiSessionId.replace(/^cse_/, 'session_')}`,
  Accept: 'application/json',
  ...(req.method === 'POST' ? { 'Content-Type': 'application/json' } : {}),
})

const SESSION_ID = /^cse_[A-Za-z0-9_-]{4,}$/

/** Whether `id` is a session id we are willing to put in a path. */
export const isApiSessionId = (id: unknown): id is string => typeof id === 'string' && SESSION_ID.test(id)

export const eventsPath = (apiSessionId: string, limit: number, cursor?: string | null): string =>
  `/v1/code/sessions/${encodeURIComponent(apiSessionId)}/events?limit=${limit}` +
  (cursor ? `&cursor=${encodeURIComponent(cursor)}` : '')

export const sessionPath = (apiSessionId: string): string => `/v1/code/sessions/${encodeURIComponent(apiSessionId)}`

export const postEventsPath = (apiSessionId: string): string =>
  `/v1/code/sessions/${encodeURIComponent(apiSessionId)}/events`

/* --- request bodies -------------------------------------------------------- */

export type UserContent = string | Array<ImageBlock | { type: 'text'; text: string }>

/** A user message: plain text, or image blocks followed by the text. */
export const userContent = (text: string, images: readonly ImageBlock[] = []): UserContent => {
  if (images.length === 0) return text
  return [...images, ...(text.trim() ? [{ type: 'text' as const, text }] : [])]
}

export const userMessageBody = (apiSessionId: string, uuid: string, content: UserContent) => ({
  events: [
    {
      event_type: 'user',
      payload: {
        type: 'user',
        uuid,
        session_id: apiSessionId,
        parent_tool_use_id: null,
        message: { role: 'user', content },
      },
    },
  ],
})

export const interruptBody = (requestId: string) => ({
  events: [
    {
      event_type: 'control_request',
      payload: { type: 'control_request', request_id: requestId, request: { subtype: 'interrupt' } },
    },
  ],
})

/**
 * The answer to a `can_use_tool` request, built exactly like a local agent's
 * (launch.ts) and wrapped as an event.
 */
export const answerBody = (
  request: PermissionRequest,
  decision: VisualAgentAskDecision,
  answers?: Record<string, string>
) => {
  const line =
    request.tool === QUESTION_TOOL && decision !== 'deny' && answers && Object.keys(answers).length > 0
      ? questionAnswerFrame(request, answers)
      : permissionResponseFrame(request, decision)
  return { events: [{ event_type: 'control_response', payload: JSON.parse(line) as unknown }] }
}

export const newUuid = (): string => randomUUID()

/* --- answers --------------------------------------------------------------- */

export type Classified =
  | { kind: 'ok'; json: unknown }
  /** Cloudflare wants a browser check. */
  | { kind: 'challenge' }
  /** No (or an expired) sign-in. */
  | { kind: 'signed-out' }
  | { kind: 'not-found' }
  /** Something we must not carry on past (a 403 that is not a sign-out, an unreadable answer…). */
  | { kind: 'unsupported'; reason: string }
  /** Try again later (429, 5xx). */
  | { kind: 'retry'; message: string; retryAfterMs: number | null; rateLimited: boolean }
  /** A 4xx on a write: the request was refused, the link is fine. */
  | { kind: 'refused'; message: string }

const CHALLENGE_MARKERS = /challenge-platform|just a moment|cf-chl|cf_chl|challenges\.cloudflare\.com/i
const SIGNED_OUT_TEXT = /authenticat|unauthori[sz]ed|(log|sign)[\s-]?in|session.*expired|invalid.*(token|session|credential)|not logged/i

const parseJson = (text: string): unknown => {
  try {
    return JSON.parse(text)
  } catch {
    return undefined
  }
}

/** The `error` of a claude.ai JSON error answer: `{ type, message }`. */
const errorOf = (json: unknown): { type: string; message: string } | null => {
  if (!json || typeof json !== 'object') return null
  const err = (json as Record<string, unknown>).error
  if (err && typeof err === 'object') {
    const e = err as Record<string, unknown>
    return { type: typeof e.type === 'string' ? e.type : '', message: typeof e.message === 'string' ? e.message : '' }
  }
  if (typeof err === 'string') return { type: err, message: '' }
  return null
}

/** Retry-After in ms (seconds or an HTTP date), or null. */
export const retryAfterMs = (value: string | undefined, now = Date.now()): number | null => {
  if (!value) return null
  const seconds = Number(value)
  if (Number.isFinite(seconds) && seconds >= 0) return Math.round(seconds * 1000)
  const at = Date.parse(value)
  return Number.isFinite(at) ? Math.max(0, at - now) : null
}

const isHtml = (res: CloudResponse): boolean =>
  /text\/html/i.test(res.headers['content-type'] ?? '') || /^\s*<(!doctype|html)/i.test(res.text)

/** What one answer from claude.ai means. `write` for a POST. */
export function classifyResponse(res: CloudResponse, opts: { write?: boolean; now?: number } = {}): Classified {
  const { status } = res
  if ((res.headers['cf-mitigated'] ?? '').toLowerCase() === 'challenge') return { kind: 'challenge' }
  const html = isHtml(res)
  if ((status === 403 || status === 429 || status === 503) && html && CHALLENGE_MARKERS.test(res.text)) {
    return { kind: 'challenge' }
  }
  if (status >= 300 && status < 400) return { kind: 'signed-out' }
  if (status === 401) return { kind: 'signed-out' }
  const json = html ? undefined : parseJson(res.text)
  if (status === 403) {
    const err = errorOf(json)
    if (err && (err.type === 'authentication_error' || SIGNED_OUT_TEXT.test(`${err.type} ${err.message}`))) {
      return { kind: 'signed-out' }
    }
    return { kind: 'unsupported', reason: `claude.ai refused the request (403${err?.message ? `: ${err.message}` : ''})` }
  }
  if (status === 404) return { kind: 'not-found' }
  if (status === 429 || status >= 500) {
    return {
      kind: 'retry',
      message: status === 429 ? 'claude.ai is rate limiting requests' : `claude.ai had a problem (${status})`,
      retryAfterMs: retryAfterMs(res.headers['retry-after'], opts.now),
      rateLimited: status === 429,
    }
  }
  if (status >= 400) {
    const err = errorOf(json)
    const message = err?.message || `claude.ai answered ${status}`
    return opts.write ? { kind: 'refused', message } : { kind: 'unsupported', reason: message }
  }
  if (status < 200 || status >= 300) return { kind: 'unsupported', reason: `Unexpected answer ${status}` }
  if (json === undefined) return { kind: 'unsupported', reason: 'claude.ai answered with something other than JSON' }
  return { kind: 'ok', json }
}

/* --- the events envelope --------------------------------------------------- */

/** One stored event: its payload is a stream-json line. */
export interface WireEvent {
  seq: number
  eventType: string
  payload: Record<string, unknown>
  /** When it was stored, if the envelope says. */
  createdAt: string | null
}

/**
 * Whether the event is a message to the session (not a sub-agent's prompt or
 * a tool result) that starts with `opening`, ignoring whitespace differences.
 */
export function isMessageStarting(event: WireEvent, opening: string): boolean {
  const { payload } = event
  if (payload.type !== 'user' || payload.parent_tool_use_id) return false
  const content = (payload.message as { content?: unknown } | undefined)?.content
  const squash = (text: string): string => text.replace(/\s+/g, ' ').trim()
  const texts = Array.isArray(content)
    ? content.filter((b) => b?.type === 'text' && typeof b.text === 'string').map((b) => b.text as string)
    : typeof content === 'string'
      ? [content]
      : []
  return texts.some((text) => squash(text).startsWith(squash(opening)))
}

export interface EventsPage {
  /** Newest first, as the API sends them. */
  events: WireEvent[]
  /** Pages OLDER events; null at the start. */
  nextCursor: string | null
}

const seqOf = (value: unknown): number | null => {
  if (typeof value === 'number' && Number.isSafeInteger(value)) return value
  if (typeof value === 'string' && /^\d{1,15}$/.test(value)) return Number(value)
  return null
}

/** An events page, or why it is not one. */
export function parseEventsPage(json: unknown): EventsPage | { error: string } {
  if (!json || typeof json !== 'object' || !Array.isArray((json as Record<string, unknown>).data)) {
    return { error: 'The events answer has no data list' }
  }
  const raw = json as Record<string, unknown>
  const events: WireEvent[] = []
  for (const entry of raw.data as unknown[]) {
    if (!entry || typeof entry !== 'object') return { error: 'An event is not an object' }
    const e = entry as Record<string, unknown>
    const seq = seqOf(e.sequence_num)
    if (typeof e.event_type !== 'string' || seq === null || !e.payload || typeof e.payload !== 'object' || Array.isArray(e.payload)) {
      return { error: 'An event is missing its event_type, payload or sequence_num' }
    }
    const createdAt = typeof e.created_at === 'string' && Number.isFinite(Date.parse(e.created_at)) ? e.created_at : null
    events.push({ seq, eventType: e.event_type, payload: e.payload as Record<string, unknown>, createdAt })
  }
  const cursor = raw.next_cursor
  return { events, nextCursor: typeof cursor === 'string' && cursor ? cursor : null }
}

/** What a POST of events answered: the stored results, and whether attestation tripped. */
export function parsePostResult(json: unknown): { ok: true } | { error: string } {
  if (!json || typeof json !== 'object') return { error: 'The send answer is not an object' }
  const raw = json as Record<string, unknown>
  if (raw.attestation_feedback !== undefined && raw.attestation_feedback !== null) {
    return { error: 'claude.ai asked for a client check this app cannot pass' }
  }
  if (!Array.isArray(raw.results)) return { error: 'The send answer has no results' }
  return { ok: true }
}

/** Coarse status of a session from `GET /v1/code/sessions/{id}`. */
export type CloudSessionLife = 'active' | 'idle' | 'ended' | 'unknown'

/**
 * Only a session that can never run again ends polling. A stopped, failed
 * or completed one is a container gone to sleep: a message (from here, the
 * page or a phone) wakes it, so it is polled like an idle one.
 */
const ENDED = /archiv|deleted/i
const IDLE = /idle|waiting|paused|ready|ended|complet|terminat|stopped|failed|expired|closed|dead|sleep/i
const ACTIVE = /running|active|working|requires_action|pending|starting|busy/i

export function sessionLifeOf(json: unknown): CloudSessionLife {
  if (!json || typeof json !== 'object') return 'unknown'
  const raw = json as Record<string, unknown>
  if (raw.archived === true || (typeof raw.archived_at === 'string' && raw.archived_at)) return 'ended'
  for (const key of ['session_status', 'status', 'state', 'worker_status']) {
    const value = raw[key]
    if (typeof value !== 'string') continue
    if (ENDED.test(value)) return 'ended'
    if (IDLE.test(value)) return 'idle'
    if (ACTIVE.test(value)) return 'active'
  }
  return 'unknown'
}

/** A request that did not come back `ok`, or failed on the network (`network`). */
export class CloudApiError extends Error {
  constructor(readonly result: Exclude<Classified, { kind: 'ok' }> | { kind: 'network'; message: string }) {
    super(
      result.kind === 'unsupported'
        ? result.reason
        : 'message' in result
          ? result.message
          : `claude.ai: ${result.kind}`
    )
    this.name = 'CloudApiError'
  }
}
