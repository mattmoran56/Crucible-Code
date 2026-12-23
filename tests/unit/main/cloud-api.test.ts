// @vitest-environment node
// claude.ai's session API as the native cloud view reads it: request bodies,
// what each kind of answer means, and the events envelope.
import { describe, expect, it, vi } from 'vitest'

vi.mock('../../../src/main/services/terminal.service', () => ({ AUTO_PERMISSION_MODE_ARGS: [] }))

import {
  answerBody,
  classifyResponse,
  eventsPath,
  interruptBody,
  isApiSessionId,
  parseEventsPage,
  parsePostResult,
  requestHeaders,
  retryAfterMs,
  sessionLifeOf,
  userContent,
  userMessageBody,
  type CloudResponse,
} from '../../../src/main/services/visual-agent/cloud-api'
import type { PermissionRequest } from '../../../src/main/services/visual-agent/normalise'

const res = (status: number, body: unknown = {}, headers: Record<string, string> = {}): CloudResponse => ({
  status,
  headers: { 'content-type': typeof body === 'string' ? 'text/html' : 'application/json', ...headers },
  text: typeof body === 'string' ? body : JSON.stringify(body),
})

const ask = (over: Partial<PermissionRequest> = {}): PermissionRequest => ({
  id: 'req-1',
  tool: 'Bash',
  input: { command: 'ls' },
  toolUseId: 'toolu_1',
  description: null,
  reason: null,
  grants: [{ toolName: 'Bash', ruleContent: 'ls' }],
  noStandingRule: false,
  needsPerson: false,
  ...over,
})

describe('cloud api requests', () => {
  it('sends the version, origin and session referer, with a content type only on a POST', () => {
    const get = requestHeaders({ method: 'GET', path: '/v1/x', apiSessionId: 'cse_abc123' })
    expect(get).toMatchObject({
      'anthropic-version': '2023-06-01',
      Origin: 'https://claude.ai',
      Referer: 'https://claude.ai/code/session_abc123',
    })
    expect(get['Content-Type']).toBeUndefined()
    expect(requestHeaders({ method: 'POST', path: '/v1/x', apiSessionId: 'cse_abc123' })['Content-Type']).toBe('application/json')
  })

  it('takes only cse_ ids into paths, and encodes the cursor', () => {
    expect(isApiSessionId('cse_01ABCdef')).toBe(true)
    expect(isApiSessionId('cse_../../x')).toBe(false)
    expect(isApiSessionId('session_01ABC')).toBe(false)
    expect(eventsPath('cse_abcd', 20, 'a b&c')).toBe('/v1/code/sessions/cse_abcd/events?limit=20&cursor=a%20b%26c')
    expect(eventsPath('cse_abcd', 20)).toBe('/v1/code/sessions/cse_abcd/events?limit=20')
  })

  it('builds a user message event, as text or image blocks then text', () => {
    const image = { type: 'image' as const, source: { type: 'base64' as const, media_type: 'image/png', data: 'AA==' } }
    expect(userContent('hi')).toBe('hi')
    expect(userContent('hi', [image])).toEqual([image, { type: 'text', text: 'hi' }])
    expect(userContent('  ', [image])).toEqual([image])
    expect(userMessageBody('cse_abcd', 'u-1', 'hi')).toEqual({
      events: [
        {
          event_type: 'user',
          payload: {
            type: 'user',
            uuid: 'u-1',
            session_id: 'cse_abcd',
            parent_tool_use_id: null,
            message: { role: 'user', content: 'hi' },
          },
        },
      ],
    })
  })

  it('builds an interrupt control request', () => {
    expect(interruptBody('r-9')).toEqual({
      events: [
        { event_type: 'control_request', payload: { type: 'control_request', request_id: 'r-9', request: { subtype: 'interrupt' } } },
      ],
    })
  })

  it('answers a permission exactly like a local agent, keeping an always-allow to the session', () => {
    const allow = answerBody(ask(), 'allow').events[0]
    expect(allow.event_type).toBe('control_response')
    expect(allow.payload).toEqual({
      type: 'control_response',
      response: { subtype: 'success', request_id: 'req-1', response: { behavior: 'allow', updatedInput: { command: 'ls' } } },
    })
    const always = answerBody(ask(), 'always').events[0].payload as any
    expect(always.response.response.updatedPermissions).toEqual([
      { type: 'addRules', rules: [{ toolName: 'Bash', ruleContent: 'ls' }], behavior: 'allow', destination: 'session' },
    ])
    const deny = answerBody(ask(), 'deny').events[0].payload as any
    expect(deny.response.response.behavior).toBe('deny')
  })

  it('answers AskUserQuestion with the answers merged into its input', () => {
    const q = ask({ tool: 'AskUserQuestion', input: { questions: [{ question: 'Colour?' }] } })
    const payload = answerBody(q, 'allow', { 'Colour?': 'Blue' }).events[0].payload as any
    expect(payload.response.response).toEqual({
      behavior: 'allow',
      updatedInput: { questions: [{ question: 'Colour?' }], answers: { 'Colour?': 'Blue' } },
    })
  })
})

describe('classifyResponse', () => {
  it('passes JSON through on a 2xx', () => {
    expect(classifyResponse(res(200, { data: [] }))).toEqual({ kind: 'ok', json: { data: [] } })
  })

  it('spots a Cloudflare challenge by header or by its page', () => {
    expect(classifyResponse(res(200, {}, { 'cf-mitigated': 'challenge' })).kind).toBe('challenge')
    expect(classifyResponse(res(403, '<!DOCTYPE html><title>Just a moment...</title>')).kind).toBe('challenge')
    expect(classifyResponse(res(503, '<html><script src="/cdn-cgi/challenge-platform/x"></script>')).kind).toBe('challenge')
  })

  it('treats a 401, an auth 403 and a redirect as signed out', () => {
    expect(classifyResponse(res(401)).kind).toBe('signed-out')
    expect(classifyResponse(res(403, { error: { type: 'authentication_error', message: 'x' } })).kind).toBe('signed-out')
    expect(classifyResponse(res(403, { error: { type: 'permission_error', message: 'Please log in again' } })).kind).toBe('signed-out')
    expect(classifyResponse(res(302)).kind).toBe('signed-out')
  })

  it('stops at any other 403 (an attestation tripwire)', () => {
    const out = classifyResponse(res(403, { error: { type: 'permission_error', message: 'Client not verified' } }))
    expect(out).toEqual({ kind: 'unsupported', reason: 'claude.ai refused the request (403: Client not verified)' })
  })

  it('retries 429 and 5xx, honouring Retry-After', () => {
    expect(classifyResponse(res(429, {}, { 'retry-after': '7' }))).toMatchObject({ kind: 'retry', retryAfterMs: 7000, rateLimited: true })
    expect(classifyResponse(res(502))).toMatchObject({ kind: 'retry', retryAfterMs: null, rateLimited: false })
    expect(retryAfterMs(new Date(10_000).toUTCString(), 4_000)).toBe(6_000)
  })

  it('reports a 404, and a 4xx as unsupported on a read but refused on a write', () => {
    expect(classifyResponse(res(404)).kind).toBe('not-found')
    expect(classifyResponse(res(400, { error: { message: 'bad' } }))).toEqual({ kind: 'unsupported', reason: 'bad' })
    expect(classifyResponse(res(400, { error: { message: 'bad' } }), { write: true })).toEqual({ kind: 'refused', message: 'bad' })
  })

  it('does not take a 200 web page for data', () => {
    expect(classifyResponse(res(200, '<html>hello</html>')).kind).toBe('unsupported')
  })
})

describe('the events envelope', () => {
  it('reads events and the older-page cursor, with numeric or string sequence numbers', () => {
    const page = parseEventsPage({
      data: [
        { event_type: 'user', payload: { type: 'user' }, sequence_num: '12', created_at: '2026-01-01T00:00:00Z' },
        { event_type: 'assistant', payload: { type: 'assistant' }, sequence_num: 11 },
      ],
      next_cursor: 'c1',
    })
    expect(page).toEqual({
      events: [
        { seq: 12, eventType: 'user', payload: { type: 'user' }, createdAt: '2026-01-01T00:00:00Z' },
        { seq: 11, eventType: 'assistant', payload: { type: 'assistant' }, createdAt: null },
      ],
      nextCursor: 'c1',
    })
  })

  it('rejects an envelope that is not the one we know', () => {
    expect(parseEventsPage({ events: [] })).toHaveProperty('error')
    expect(parseEventsPage({ data: [{ event_type: 'user', payload: {} }] })).toHaveProperty('error')
    expect(parseEventsPage({ data: [{ event_type: 'user', payload: [], sequence_num: 1 }] })).toHaveProperty('error')
  })

  it('trips on attestation feedback in a send answer', () => {
    expect(parsePostResult({ results: [{ event_id: 'e', sequence_num: 3, duplicate: false }] })).toEqual({ ok: true })
    expect(parsePostResult({ results: [], attestation_feedback: { x: 1 } })).toHaveProperty('error')
    expect(parsePostResult({ attestation_feedback: null })).toHaveProperty('error')
  })

  it('reads a session status coarsely', () => {
    expect(sessionLifeOf({ session_status: 'archived' })).toBe('ended')
    expect(sessionLifeOf({ status: 'idle' })).toBe('idle')
    expect(sessionLifeOf({ status: 'running' })).toBe('active')
    expect(sessionLifeOf({ archived_at: '2026-01-01' })).toBe('ended')
    expect(sessionLifeOf({})).toBe('unknown')
    expect(sessionLifeOf({ session_status: 'deleted' })).toBe('ended')
    // A sleeping container wakes on the next message: still polled.
    for (const status of ['stopped', 'completed', 'failed', 'terminated']) expect(sessionLifeOf({ session_status: status })).toBe('idle')
  })
})
