// @vitest-environment node
// A cloud session's run state from its events in wire order.
import { describe, expect, it } from 'vitest'
import { digest, FOREIGN_GRACE_MS, isPrompt, newTracker, runStateOf, unsupportedReason, UNKNOWN_MIN } from '../../../src/main/services/visual-agent/cloud-state'
import type { WireEvent } from '../../../src/main/services/visual-agent/cloud-api'

let seq = 0
const wire = (payload: Record<string, unknown>, eventType = String(payload.type)): WireEvent => ({
  seq: ++seq,
  eventType,
  payload,
  createdAt: null,
})
const user = (text: string, extra: Record<string, unknown> = {}) =>
  wire({ type: 'user', uuid: `u${seq}`, message: { role: 'user', content: text }, ...extra })
const result = () => wire({ type: 'result', subtype: 'success' })
const canUse = (id: string) =>
  wire({ type: 'control_request', request_id: id, request: { subtype: 'can_use_tool', tool_name: 'Bash', input: { command: 'ls' } } })
const response = (id: string) =>
  wire({ type: 'control_response', response: { subtype: 'success', request_id: id, response: { behavior: 'allow', updatedInput: {} } } })

const AT = '2026-01-01T00:00:00.000Z'

describe('cloud run state', () => {
  it('runs from a prompt to the result', () => {
    const t = newTracker()
    expect(runStateOf(t)).toBe('idle')
    expect(digest(t, user('hi'), AT)).toMatchObject({ display: true, userUuid: expect.any(String) })
    expect(runStateOf(t)).toBe('running')
    expect(t.turnStartedAt).toBe(AT)
    digest(t, wire({ type: 'assistant', message: { content: [] } }), AT)
    digest(t, result(), AT)
    expect(runStateOf(t)).toBe('idle')
    expect(t.turnStartedAt).toBeNull()
  })

  it('does not start a turn from tool results, replays or Claude Code plumbing', () => {
    const t = newTracker()
    digest(t, wire({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 'x', content: 'ok' }] } }), AT)
    expect(digest(t, user('hi', { isReplay: true }), AT).display).toBe(false)
    digest(t, user('<local-command-stdout>x</local-command-stdout>'), AT)
    digest(t, user('note', { isMeta: true }), AT)
    expect(runStateOf(t)).toBe('idle')
  })

  it('counts an image-only message as a prompt', () => {
    expect(isPrompt({ type: 'user', message: { content: [{ type: 'image', source: {} }] } })).toBe(true)
  })

  it('needs input while a can_use_tool is open, until any response for it', () => {
    const t = newTracker()
    digest(t, user('go'), AT)
    digest(t, canUse('r1'), AT)
    expect(runStateOf(t)).toBe('needs-input')
    expect(t.asks.get('r1')?.tool).toBe('Bash')
    const d = digest(t, response('r1'), AT)
    expect(d).toMatchObject({ display: true, closedAsk: 'r1' })
    expect(runStateOf(t)).toBe('running')
  })

  it("ignores the worker's answers to the page's own control requests", () => {
    const t = newTracker()
    digest(t, user('go'), AT)
    digest(t, canUse('r1'), AT)
    expect(digest(t, response('page-initialize'), AT)).toMatchObject({ display: false, closedAsk: null, ours: null })
    expect(runStateOf(t)).toBe('needs-input')
  })

  it('matches responses to requests we sent', () => {
    const t = newTracker()
    t.ourRequests.add('int-1')
    const d = digest(t, wire({ type: 'control_response', response: { subtype: 'error', request_id: 'int-1', error: 'nope' } }), AT)
    expect(d.ours).toEqual({ requestId: 'int-1', ok: false, error: 'nope' })
    expect(t.ourRequests.size).toBe(0)
  })

  it('does not show again an answer given from here', () => {
    const t = newTracker()
    digest(t, canUse('r1'), AT)
    t.asks.delete('r1')
    t.answeredHere.add('r1')
    expect(digest(t, response('r1'), AT)).toMatchObject({ display: false, closedAsk: null })
  })

  it('closes asks on a cancel or a result, and says which the result closed', () => {
    const t = newTracker()
    digest(t, canUse('r1'), AT)
    expect(digest(t, wire({ type: 'control_cancel_request', request_id: 'r1' }), AT).closedAsk).toBe('r1')
    digest(t, canUse('r2'), AT)
    expect(digest(t, result(), AT).clearedAsks).toEqual(['r2'])
    expect(runStateOf(t)).toBe('idle')
    expect(digest(t, result(), AT).clearedAsks).toEqual([])
  })

  it('fails closed on a request that needs a person and that we cannot answer, once it has stayed open', () => {
    const t = newTracker()
    digest(t, wire({ type: 'control_request', request_id: 'e1', request: { subtype: 'elicitation', message: 'Pick' } }), AT)
    expect(unsupportedReason(t, 0)).toBeNull()
    // A second batch, but too soon: claude.ai may be answering it.
    expect(unsupportedReason(t, FOREIGN_GRACE_MS - 1)).toBeNull()
    expect(unsupportedReason(t, FOREIGN_GRACE_MS)).toMatch(/elicitation/)
    digest(t, response('e1'), AT)
    expect(unsupportedReason(t, FOREIGN_GRACE_MS * 2)).toBeNull()
  })

  it('answered on claude.ai within the grace: never fails closed', () => {
    const t = newTracker()
    digest(t, wire({ type: 'control_request', request_id: 'e1', request: { subtype: 'elicitation' } }), AT)
    expect(unsupportedReason(t, 0)).toBeNull()
    digest(t, response('e1'), AT)
    expect(unsupportedReason(t, FOREIGN_GRACE_MS)).toBeNull()
  })

  it("ignores the page's own control requests, whatever their name says", () => {
    const t = newTracker()
    for (const subtype of ['set_permission_mode', 'get_context_usage', 'initialize', 'interrupt', 'confirm_something_new']) {
      digest(t, wire({ type: 'control_request', request_id: `p-${subtype}`, request: { subtype, mode: 'acceptEdits' } }), AT)
    }
    expect(unsupportedReason(t, 0)).toBeNull()
    expect(unsupportedReason(t, FOREIGN_GRACE_MS * 2)).toBeNull()
    // Unless the worker says it needs a person.
    digest(t, wire({ type: 'control_request', request_id: 'w1', request: { subtype: 'something_new', requires_user_interaction: true } }), AT)
    unsupportedReason(t, FOREIGN_GRACE_MS * 2)
    expect(unsupportedReason(t, FOREIGN_GRACE_MS * 4)).toMatch(/something_new/)
  })

  it('drops irrelevant event types without counting them as unknown', () => {
    const t = newTracker()
    for (let i = 0; i < 60; i++) digest(t, wire({ type: 'log', line: 'x' }, 'env_manager_log'), AT)
    expect(unsupportedReason(t, 0)).toBeNull()
  })

  it('gives up when most recent payloads are unrecognised', () => {
    const t = newTracker()
    for (let i = 0; i < UNKNOWN_MIN - 1; i++) digest(t, wire({ type: 'brand_new_thing' }), AT)
    expect(unsupportedReason(t, 0)).toBeNull()
    digest(t, wire({ type: 'brand_new_thing' }), AT)
    expect(unsupportedReason(t, 0)).toMatch(/does not understand/)
  })
})
