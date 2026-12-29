// @vitest-environment node
// Cloud-backed visual agents against a fake claude.ai: history, polling,
// run state and tab status, writes, and the link states.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => ({
  frames: [] as Array<{ agentId: string; frame: any }>,
  hooks: [] as Array<{ contextId: string; tabId: string; hookType: string; silent?: true }>,
  suppressor: null as null | ((contextId: string | null, cloudSessionId: string | null) => boolean),
  recorded: [] as Array<{ owner: unknown; events: Array<{ payload: any; at: string }>; coverage: string }>,
}))

vi.mock('../../../src/main/services/token-usage/cloud-ledger', () => ({
  recordCloudEvents: (owner: unknown, events: any, coverage: string) => h.recorded.push({ owner, events, coverage }),
}))

vi.mock('../../../src/main/services/terminal.service', () => ({ AUTO_PERMISSION_MODE_ARGS: [] }))
vi.mock('../../../src/main/services/event-bus', () => ({
  emitToRenderer: (_w: unknown, _channel: string, agentId: string, frame: unknown) => h.frames.push({ agentId, frame }),
}))
vi.mock('../../../src/main/services/notification-server', () => ({
  VISUAL_AGENT_HOOK_TAB: '__visual-agent__',
  handleHookEvent: (contextId: string, tabId: string, hookType: string, o?: { silent?: boolean }) =>
    h.hooks.push({ contextId, tabId, hookType, ...(o?.silent ? { silent: true as const } : {}) }),
  setCloudRelaySuppressor: (fn: any) => (h.suppressor = fn),
}))

import * as cloud from '../../../src/main/services/visual-agent/cloud-agent'
import type { CloudRequest, CloudResponse, CloudTransport } from '../../../src/main/services/visual-agent/cloud-api'

const CLOUD_ID = 'session_01ABCDEFGHJK'
const API_ID = 'cse_01ABCDEFGHJK'
const AGENT = 's1:cloud'

const json = (status: number, body: unknown, headers: Record<string, string> = {}): CloudResponse => ({
  status,
  headers: { 'content-type': 'application/json', ...headers },
  text: JSON.stringify(body),
})

/** A claude.ai holding one session's events, paging newest first. */
function fakeClaude() {
  const s = {
    events: [] as Array<{ event_type: string; payload: any; sequence_num: number; created_at: string }>,
    seq: 0,
    requests: [] as CloudRequest[],
    life: 'running',
    /** Answer the next requests with these instead (consumed in order). */
    overrides: [] as Array<CloudResponse | Error>,
    /** Answer every request with this while set. */
    always: null as CloudResponse | null,
    postResult: null as unknown,
    credentials: null as null | (() => void),
    add(payload: any, eventType = payload.type) {
      s.events.push({ event_type: eventType, payload, sequence_num: ++s.seq, created_at: new Date().toISOString() })
    },
    gets: () => s.requests.filter((r) => r.method === 'GET'),
    posts: () => s.requests.filter((r) => r.method === 'POST').map((r) => r.body as any),
  }
  const transport: CloudTransport = {
    async request(req) {
      s.requests.push(req)
      if (s.always) return s.always
      const override = s.overrides.shift()
      if (override instanceof Error) throw override
      if (override) return override
      const url = new URL(req.path, 'https://claude.ai')
      if (req.method === 'POST') {
        const results = (req.body as any).events.map((e: any) => {
          s.add(e.payload, e.event_type)
          return { event_id: `e${s.seq}`, sequence_num: s.seq, duplicate: false }
        })
        return json(200, s.postResult ?? { results })
      }
      if (url.pathname.endsWith('/events')) {
        const limit = Number(url.searchParams.get('limit'))
        const cursor = url.searchParams.get('cursor')
        const below = cursor ? Number(cursor) : Infinity
        const older = [...s.events].reverse().filter((e) => e.sequence_num < below)
        const page = older.slice(0, limit)
        return json(200, { data: page, next_cursor: older.length > limit ? String(page[page.length - 1].sequence_num) : null })
      }
      return json(200, { id: API_ID, session_status: s.life })
    },
    onCredentialsChanged(cb) {
      s.credentials = cb
      return () => (s.credentials = null)
    },
  }
  return { s, transport }
}

const opts = (over: Record<string, unknown> = {}) => ({
  agentId: AGENT,
  sessionId: 's1',
  cwd: '/wt',
  cloud: { cloudSessionId: CLOUD_ID },
  ...over,
})
const userMsg = (text: string, uuid = `u-${Math.random()}`) => ({
  type: 'user',
  uuid,
  session_id: API_ID,
  parent_tool_use_id: null,
  message: { role: 'user', content: text },
})
const assistant = (text: string) => ({
  type: 'assistant',
  uuid: `a-${Math.random()}`,
  parent_tool_use_id: null,
  message: { id: `m-${Math.random()}`, role: 'assistant', content: [{ type: 'text', text }] },
})
const result = () => ({ type: 'result', subtype: 'success', is_error: false, uuid: `r-${Math.random()}` })
const canUse = (id: string, tool = 'Bash', input: unknown = { command: 'ls' }) => ({
  type: 'control_request',
  request_id: id,
  request: { subtype: 'can_use_tool', tool_name: tool, input, tool_use_id: `toolu_${id}` },
})

const framesOf = (t: string) => h.frames.filter((f) => f.frame.t === t).map((f) => f.frame)
const eventsOf = () => framesOf('event').map((f) => f.event)
const statuses = () => framesOf('cloud-status').map((f) => f.status.kind)
const tick = (ms: number) => vi.advanceTimersByTimeAsync(ms)
/** Tab-status events that also raised an OS notification. */
const loud = () => h.hooks.filter((x) => !x.silent)
/** History pages read (polls read 20 at a time, the history 100). */
const historyCursors = () =>
  fake.s.gets().filter((r) => r.path.includes('limit=100')).map((r) => new URL(r.path, 'https://claude.ai').searchParams.get('cursor'))

let fake: ReturnType<typeof fakeClaude>

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-06-01T12:00:00Z'))
  vi.spyOn(console, 'log').mockImplementation(() => {})
  vi.spyOn(Math, 'random').mockReturnValue(0.5)
  h.frames = []
  h.hooks = []
  h.recorded = []
  fake = fakeClaude()
  cloud.__resetCloudAgentsForTest(fake.transport)
})

afterEach(() => {
  cloud.killAllCloudAgents()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

/** Start on screen with history already on the server, and let the first load finish. */
async function openWith(history: any[]) {
  for (const p of history) fake.s.add(p)
  cloud.focusCloudAgent(AGENT, true)
  const snap = cloud.startCloudAgent(opts())
  // The history comes a page a poll.
  await tick(1_000)
  return snap
}

describe('cloud agent: reading', () => {
  it('starts connecting, then loads the whole history in order, quietly', async () => {
    const snap = await openWith([userMsg('hello'), assistant('hi there'), result()])
    expect(snap).toMatchObject({ agentId: AGENT, state: 'starting', events: [], cloudStatus: { kind: 'connecting' } })
    const texts = eventsOf().filter((e) => e.kind === 'text').map((e) => e.text)
    expect(texts).toEqual(['hello', 'hi there'])
    expect(eventsOf().every((e) => e.replayed)).toBe(true)
    expect(cloud.getCloudAgentState(AGENT)).toMatchObject({ state: 'idle', cloudStatus: { kind: 'live' } })
    expect(statuses()).toEqual(['connecting', 'live'])
    // Launching the app never notifies.
    expect(h.hooks).toEqual([])
  })

  it('pages history back beyond one page', async () => {
    const many = Array.from({ length: 250 }, (_, i) => assistant(`m${i}`))
    await openWith(many)
    const texts = eventsOf().map((e) => e.text)
    expect(texts[0]).toBe('m0')
    expect(texts.at(-1)).toBe('m249')
    expect(texts).toHaveLength(250)
  })

  it('reports a turn: running on a prompt, done on the result, on the Agent tab', async () => {
    await openWith([userMsg('hello'), result()])
    fake.s.add(userMsg('do more'))
    await tick(7_000)
    expect(cloud.getCloudAgentState(AGENT)?.state).toBe('running')
    expect(h.hooks).toEqual([{ contextId: 's1', tabId: 'agent', hookType: 'prompt' }])
    fake.s.add(assistant('done'))
    fake.s.add(result())
    await tick(3_000)
    expect(cloud.getCloudAgentState(AGENT)?.state).toBe('idle')
    expect(h.hooks.at(-1)).toEqual({ contextId: 's1', tabId: 'agent', hookType: 'stop' })
    // New events are live, not replayed.
    expect(eventsOf().find((e) => e.text === 'done')?.replayed).toBeUndefined()
  })

  it('drops replayed user payloads', async () => {
    await openWith([userMsg('hello', 'u1'), result(), { ...userMsg('hello', 'u1-again'), isReplay: true }])
    expect(eventsOf().filter((e) => e.kind === 'text').map((e) => e.text)).toEqual(['hello'])
  })

  it('keeps an open ask from history answerable, with an attention dot but no OS notification', async () => {
    await openWith([userMsg('go'), canUse('r1')])
    const ask = eventsOf().find((e) => e.kind === 'ask')
    expect(ask).toMatchObject({ id: 'r1', tool: 'Bash', canAlwaysAllow: false })
    expect(ask.replayed).toBeUndefined()
    expect(cloud.getCloudAgentState(AGENT)?.state).toBe('needs-input')
    expect(h.hooks).toEqual([{ contextId: 's1', tabId: 'agent', hookType: 'notification', silent: true }])
  })

  it('closes asks an interrupted turn left open, in history and live', async () => {
    await openWith([userMsg('go'), canUse('old'), result(), userMsg('again')])
    expect(eventsOf().find((e) => e.kind === 'ask' && e.id === 'old')?.replayed).toBe(true)
    expect(cloud.getCloudAgentState(AGENT)?.state).toBe('running')
    fake.s.add(canUse('r2'))
    await tick(3_000)
    fake.s.add(result())
    await tick(3_000)
    expect(eventsOf().filter((e) => e.kind === 'ask-result')).toEqual([expect.objectContaining({ id: 'r2', decision: 'deny' })])
    expect(eventsOf().find((e) => e.kind === 'ask-result')?.replayed).toBeUndefined()
  })

  it('reads every event of a session that was empty when it loaded', async () => {
    await openWith([])
    for (let i = 0; i < 30; i++) fake.s.add(assistant(`m${i}`))
    await tick(7_000)
    expect(eventsOf().filter((e) => e.kind === 'text')).toHaveLength(30)
    expect(eventsOf().some((e) => e.kind === 'note')).toBe(false)
  })

  it('reads a long history a page a poll, letting other sessions poll in between', async () => {
    for (let i = 0; i < 2000; i++) fake.s.add(assistant(`m${i}`))
    cloud.ensureCloudAgent(opts({ agentId: 's2:cloud', sessionId: 's2' }))
    // Just before the background agent's next poll (45s, no jitter here).
    await tick(44_000)
    const before = fake.s.requests.length
    cloud.focusCloudAgent(AGENT, true)
    cloud.startCloudAgent(opts())
    await tick(3_000)
    expect(eventsOf()).toEqual([])
    expect(fake.s.requests.slice(before).filter((r) => r.path.includes('limit=20'))).toHaveLength(1)
    await tick(60_000)
    expect(eventsOf().filter((e) => e.kind === 'text')).toHaveLength(2000)
  })

  it('keeps the pages it read through a failed one, and stops when disposed', async () => {
    for (let i = 0; i < 250; i++) fake.s.add(assistant(`m${i}`))
    cloud.focusCloudAgent(AGENT, true)
    cloud.startCloudAgent(opts())
    await tick(10)
    fake.s.overrides.push(json(503, {}))
    await tick(5_000)
    expect(eventsOf().filter((e) => e.kind === 'text')).toHaveLength(250)
    // The failed second page again, not the history from the top.
    expect(historyCursors()).toEqual([null, '151', '151', '51'])

    cloud.disposeCloudAgent(AGENT)
    cloud.focusCloudAgent(AGENT, true)
    cloud.startCloudAgent(opts())
    await tick(10)
    const at = fake.s.requests.length
    cloud.disposeCloudAgent(AGENT)
    await tick(60_000)
    expect(fake.s.requests.length).toBe(at)
  })

  it("starts a display agent's first load with an events-reset, and numbers notes per load", async () => {
    for (let i = 0; i < 3100; i++) fake.s.add(assistant(`m${i}`))
    await openWith([])
    await tick(60_000)
    const kinds = h.frames.filter((f) => f.frame.t === 'events-reset' || f.frame.t === 'event').map((f) => f.frame.t)
    expect(kinds[0]).toBe('events-reset')
    const first = eventsOf().find((e) => e.kind === 'note')
    // Released and started again: the renderer may still hold the first load.
    cloud.disposeCloudAgent(AGENT)
    h.frames = []
    await openWith([])
    await tick(60_000)
    expect(framesOf('events-reset')).toHaveLength(1)
    const second = eventsOf().find((e) => e.kind === 'note')
    expect(second.uuid).not.toBe(first.uuid)
  })

  it('needs input on a new ask, and closes it when answered elsewhere; the page\'s own responses do nothing', async () => {
    await openWith([userMsg('go')])
    fake.s.add(canUse('r1'))
    await tick(3_000)
    expect(h.hooks.at(-1)).toMatchObject({ hookType: 'notification', tabId: 'agent' })
    fake.s.add({ type: 'control_response', response: { subtype: 'success', request_id: 'page-init', response: { commands: [] } } })
    await tick(3_000)
    expect(cloud.getCloudAgentState(AGENT)?.state).toBe('needs-input')
    fake.s.add({ type: 'control_response', response: { subtype: 'success', request_id: 'r1', response: { behavior: 'allow', updatedInput: {} } } })
    await tick(3_000)
    expect(cloud.getCloudAgentState(AGENT)?.state).toBe('running')
    expect(eventsOf().filter((e) => e.kind === 'ask-result')).toEqual([expect.objectContaining({ id: 'r1', decision: 'allow' })])
  })

  it('notes when the history is longer than it reads', async () => {
    const many = Array.from({ length: 3100 }, (_, i) => assistant(`m${i}`))
    await openWith(many)
    await tick(40_000)
    expect(eventsOf()[0]).toMatchObject({ kind: 'note', label: cloud.OLDER_ON_CLAUDE_AI })
  })

  it('reads only the newest page for an agent not on screen, and the history once it is', async () => {
    for (let i = 0; i < 120; i++) fake.s.add(assistant(`m${i}`))
    fake.s.add(result())
    cloud.ensureCloudAgent(opts())
    await tick(10)
    expect(eventsOf()).toEqual([])
    expect(fake.s.gets()[0].path).toContain('limit=50')
    expect(cloud.getCloudAgentState(AGENT)?.state).toBe('idle')
    cloud.startCloudAgent(opts())
    cloud.focusCloudAgent(AGENT, true)
    await tick(30_000)
    expect(eventsOf().filter((e) => e.kind === 'text')).toHaveLength(120)
  })

  it('still reports turns for an unopened session (for its notifications)', async () => {
    fake.s.add(result())
    cloud.ensureCloudAgent(opts())
    await tick(10)
    fake.s.add(userMsg('from the phone'))
    fake.s.add(canUse('r1'))
    await tick(50_000)
    expect(h.hooks.map((x) => x.hookType)).toEqual(['notification'])
    expect(cloud.getCloudAgentState(AGENT)?.state).toBe('needs-input')
  })
})

describe('cloud agent: writing', () => {
  it('posts a message, goes running at once, and shows only the session\'s own copy', async () => {
    await openWith([userMsg('hello'), result()])
    await cloud.sendCloudAgentMessage(AGENT, 'next please')
    const body = fake.s.posts()[0]
    expect(body.events[0]).toMatchObject({
      event_type: 'user',
      payload: { type: 'user', session_id: API_ID, parent_tool_use_id: null, message: { role: 'user', content: 'next please' } },
    })
    expect(cloud.getCloudAgentState(AGENT)?.state).toBe('running')
    expect(h.hooks.at(-1)).toMatchObject({ hookType: 'prompt' })
    expect(eventsOf().filter((e) => e.text === 'next please')).toHaveLength(0)
    await tick(3_000)
    expect(eventsOf().filter((e) => e.text === 'next please')).toHaveLength(1)
    await tick(25_000)
    expect(framesOf('error')).toEqual([])
  })

  it('warns when a sent message never shows up', async () => {
    await openWith([result()])
    fake.s.postResult = { results: [{ event_id: 'x', sequence_num: 999, duplicate: false }] }
    const transport = fake.transport.request
    fake.transport.request = async (req) => {
      if (req.method === 'POST') {
        fake.s.requests.push(req)
        return json(200, { results: [] })
      }
      return transport(req)
    }
    await cloud.sendCloudAgentMessage(AGENT, 'lost')
    await tick(25_000)
    expect(framesOf('error').map((f) => f.message)).toEqual([cloud.ECHO_MISSING])
    expect(cloud.getCloudAgentState(AGENT)?.cloudStatus?.kind).toBe('live')
  })

  it('does not warn when the echo shows up before the send returns', async () => {
    await openWith([result()])
    let release = () => {}
    const transport = fake.transport.request
    fake.transport.request = async (req) => {
      const res = await transport(req)
      if (req.method === 'POST') await new Promise<void>((resolve) => (release = resolve))
      return res
    }
    const sent = cloud.sendCloudAgentMessage(AGENT, 'quick')
    await tick(6_000)
    expect(eventsOf().filter((e) => e.text === 'quick')).toHaveLength(1)
    release()
    await sent
    await tick(25_000)
    expect(framesOf('error')).toEqual([])
  })

  it('sends images as image blocks and refuses other files', async () => {
    await openWith([result()])
    await cloud.sendCloudAgentMessage(AGENT, 'look', [{ name: 'a.png', type: 'image/png', size: 3, data: 'AAAA' }])
    expect(fake.s.posts()[0].events[0].payload.message.content).toEqual([
      { type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'AAAA' } },
      { type: 'text', text: 'look' },
    ])
    await expect(
      cloud.sendCloudAgentMessage(AGENT, 'x', [{ name: 'a.txt', type: 'text/plain', size: 3, data: 'AAAA' }])
    ).rejects.toThrow(/only images/)
  })

  it('interrupts with a control request', async () => {
    await openWith([userMsg('go')])
    await cloud.interruptCloudAgent(AGENT)
    expect(fake.s.posts()[0].events[0]).toMatchObject({
      event_type: 'control_request',
      payload: { type: 'control_request', request: { subtype: 'interrupt' } },
    })
  })

  it('answers an ask only when asked to, and shows the decision at once', async () => {
    await openWith([userMsg('go'), canUse('r1', 'AskUserQuestion', { questions: [{ question: 'Colour?' }] })])
    expect(fake.s.posts()).toEqual([])
    await cloud.answerCloudAgent(AGENT, 'r1', 'allow', { 'Colour?': 'Blue' })
    expect(fake.s.posts()[0].events[0]).toEqual({
      event_type: 'control_response',
      payload: {
        type: 'control_response',
        response: {
          subtype: 'success',
          request_id: 'r1',
          response: { behavior: 'allow', updatedInput: { questions: [{ question: 'Colour?' }], answers: { 'Colour?': 'Blue' } } },
        },
      },
    })
    expect(cloud.getCloudAgentState(AGENT)?.state).toBe('running')
    await tick(3_000)
    // The session's copy of our answer is not shown twice.
    expect(eventsOf().filter((e) => e.kind === 'ask-result')).toHaveLength(1)
    await expect(cloud.answerCloudAgent(AGENT, 'r1', 'allow')).rejects.toThrow(/no longer waiting/)
  })

  it('goes unsupported when a send trips attestation', async () => {
    await openWith([result()])
    fake.s.postResult = { results: [], attestation_feedback: { reason: 'x' } }
    await expect(cloud.sendCloudAgentMessage(AGENT, 'hi')).rejects.toThrow(/client check/)
    expect(cloud.getCloudAgentState(AGENT)?.cloudStatus?.kind).toBe('unsupported')
  })

  it('refuses a fresh start', () => {
    expect(() => cloud.startCloudAgent(opts({ fresh: true }))).toThrow('Not available for cloud sessions')
  })

  it('stops reading without touching the session', async () => {
    await openWith([result()])
    const before = fake.s.requests.length
    cloud.stopCloudAgent(AGENT)
    await tick(120_000)
    expect(fake.s.requests.length).toBe(before)
    expect(fake.s.posts()).toEqual([])
    expect(cloud.isCloudAgent(AGENT)).toBe(false)
  })
})

describe('cloud agent: the link', () => {
  const challenge: CloudResponse = { status: 403, headers: { 'content-type': 'text/html', 'cf-mitigated': 'challenge' }, text: '<html>Just a moment</html>' }

  it('holds a challenge for every agent, probes with one request, notifies once, and recovers', async () => {
    fake.s.add(result())
    cloud.ensureCloudAgent(opts({ agentId: 's2:cloud', sessionId: 's2' }))
    cloud.focusCloudAgent(AGENT, true)
    fake.s.always = challenge
    cloud.startCloudAgent(opts())
    await tick(10)
    expect(cloud.getCloudAgentState(AGENT)?.cloudStatus?.kind).toBe('challenge')
    expect(cloud.getCloudAgentState('s2:cloud')?.cloudStatus?.kind).toBe('challenge')
    expect(h.hooks).toEqual([{ contextId: 's1', tabId: 'agent', hookType: 'notification' }])
    const at = fake.s.requests.length
    await tick(60_000)
    // 5s, 10s, 20s, 30s backoff: a handful of probes, not a poll per agent.
    expect(fake.s.requests.length - at).toBeLessThanOrEqual(4)
    fake.s.always = null
    await tick(30_000)
    expect(cloud.getCloudAgentState(AGENT)?.cloudStatus?.kind).toBe('live')
    expect(cloud.getCloudAgentState('s2:cloud')?.cloudStatus?.kind).not.toBe('challenge')
    expect(h.hooks).toHaveLength(1)
  })

  it('goes signed out on a 401 and tries again as soon as the cookies change', async () => {
    fake.s.always = json(401, { error: { type: 'authentication_error' } })
    cloud.focusCloudAgent(AGENT, true)
    cloud.startCloudAgent(opts())
    await tick(10)
    expect(cloud.getCloudAgentState(AGENT)?.cloudStatus).toEqual({ kind: 'signed-out' })
    fake.s.always = null
    fake.s.credentials?.()
    await tick(10)
    expect(cloud.getCloudAgentState(AGENT)?.cloudStatus?.kind).toBe('live')
  })

  it('treats a 404 as connecting for a new session, then as unsupported until a retry', async () => {
    fake.s.always = json(404, {})
    cloud.focusCloudAgent(AGENT, true)
    cloud.startCloudAgent(opts())
    await tick(10)
    expect(cloud.getCloudAgentState(AGENT)?.cloudStatus?.kind).toBe('connecting')
    await tick(100_000)
    expect(cloud.getCloudAgentState(AGENT)?.cloudStatus).toMatchObject({ kind: 'unsupported', reason: expect.stringMatching(/404/) })
    const at = fake.s.requests.length
    await tick(120_000)
    expect(fake.s.requests.length).toBe(at)
    fake.s.always = null
    cloud.retryCloudAgent(AGENT)
    await tick(10)
    expect(cloud.getCloudAgentState(AGENT)?.cloudStatus?.kind).toBe('live')
  })

  it('goes unsupported on an envelope it does not know', async () => {
    fake.s.always = json(200, { items: [] })
    cloud.focusCloudAgent(AGENT, true)
    cloud.startCloudAgent(opts())
    await tick(10)
    expect(cloud.getCloudAgentState(AGENT)?.cloudStatus?.kind).toBe('unsupported')
  })

  it('backs off on a 5xx with an error status saying when it retries', async () => {
    await openWith([result()])
    fake.s.overrides.push(json(503, {}))
    await tick(6_000)
    const status = cloud.getCloudAgentState(AGENT)?.cloudStatus
    expect(status).toMatchObject({ kind: 'error', retryingAt: expect.any(String) })
    await tick(3_000)
    expect(cloud.getCloudAgentState(AGENT)?.cloudStatus?.kind).toBe('live')
  })

  it('still sets the tab status for what changed during a 5xx, without an OS notification', async () => {
    await openWith([result()])
    fake.s.overrides.push(json(503, {}))
    await tick(6_000)
    fake.s.add(userMsg('from the phone'))
    fake.s.add(canUse('r1'))
    await tick(3_000)
    expect(cloud.getCloudAgentState(AGENT)?.state).toBe('needs-input')
    expect(h.hooks).toEqual([{ contextId: 's1', tabId: 'agent', hookType: 'notification', silent: true }])
  })

  it('honours Retry-After on a 429', async () => {
    await openWith([result()])
    fake.s.overrides.push(json(429, {}, { 'retry-after': '60' }))
    await tick(7_000)
    const at = fake.s.requests.length
    await tick(50_000)
    expect(fake.s.requests.length).toBe(at)
    await tick(15_000)
    expect(fake.s.requests.length).toBeGreaterThan(at)
  })

  it('keeps to about a request a second however many agents there are', async () => {
    for (let i = 0; i < 30; i++) cloud.ensureCloudAgent(opts({ agentId: `s${i}:cloud`, sessionId: `s${i}` }))
    await tick(20_000)
    expect(fake.s.requests.length).toBeLessThanOrEqual(25 + 5)
  })

  it('stops polling an ended session but still checks its status now and then', async () => {
    fake.s.life = 'archived'
    await openWith([result()])
    const at = fake.s.gets().filter((r) => r.path.includes('/events')).length
    await tick(5 * 60_000)
    expect(fake.s.gets().filter((r) => r.path.includes('/events')).length).toBe(at)
  })
})

describe('cloud agent: a sleeping session', () => {
  it('keeps polling a stopped session, and sees it wake', async () => {
    fake.s.life = 'stopped'
    await openWith([result()])
    fake.s.add(userMsg('from the phone'))
    await tick(10_000)
    expect(cloud.getCloudAgentState(AGENT)?.state).toBe('running')
  })
})

describe('cloud agent: page notifications', () => {
  it('covers a session while its poller is live, by cloud id or app session', async () => {
    expect(h.suppressor).toBe(cloud.cloudPollerCovers)
    expect(cloud.cloudPollerCovers('s1', CLOUD_ID)).toBe(false)
    await openWith([result()])
    expect(cloud.cloudPollerCovers(null, CLOUD_ID)).toBe(true)
    expect(cloud.cloudPollerCovers('s1', null)).toBe(true)
    expect(cloud.cloudPollerCovers('s9', 'session_other')).toBe(false)
    cloud.disposeCloudAgentsForSession('s1')
    expect(cloud.cloudPollerCovers(null, CLOUD_ID)).toBe(false)
  })
})

describe('cloud agent: stuck turns', () => {
  it('goes idle, quietly, when the session ended without a result', async () => {
    fake.s.life = 'archived'
    await openWith([userMsg('go'), assistant('working')])
    expect(cloud.getCloudAgentState(AGENT)?.state).toBe('idle')
    expect(loud()).toEqual([])
    expect(h.hooks.at(-1)).toMatchObject({ hookType: 'stop', silent: true })
  })

  it('goes idle when an idle session has been silent mid-turn for long', async () => {
    fake.s.life = 'idle'
    await openWith([userMsg('go')])
    expect(cloud.getCloudAgentState(AGENT)?.state).toBe('running')
    await tick(cloud.STUCK_AFTER_MS + 10_000)
    expect(cloud.getCloudAgentState(AGENT)?.state).toBe('idle')
  })
})

describe('cloudMessageLanded', () => {
  const landed = () => cloud.cloudMessageLanded(CLOUD_ID, 'Start the task now.')

  it('finds the message as text or as content blocks, without an agent', async () => {
    fake.s.add(userMsg('Do not start yet. … Start the task now. comes later'))
    await expect(landed()).resolves.toBe(false)
    fake.s.add({ ...userMsg(''), message: { role: 'user', content: [{ type: 'text', text: ' Start the\ntask now. (Sent…)' }] } })
    await expect(landed()).resolves.toBe(true)
    expect(fake.s.posts()).toHaveLength(0)
  })

  it("ignores Claude's own text, tool results and sub-agent prompts", async () => {
    fake.s.add(assistant('Start the task now.'))
    fake.s.add({ ...userMsg('Start the task now.'), parent_tool_use_id: 'toolu_1' })
    fake.s.add({ ...userMsg(''), message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 't', content: 'Start the task now.' }] } })
    await expect(landed()).resolves.toBe(false)
  })

  it('reads back past the newest page', async () => {
    fake.s.add(userMsg('Start the task now.'))
    for (let i = 0; i < 150; i++) fake.s.add(assistant(`a${i}`))
    const read = landed()
    await tick(60_000)
    await expect(read).resolves.toBe(true)
  })

  it('cannot tell (null) when the session is unreadable or too long to read in full', async () => {
    fake.s.overrides = [new Error('offline'), json(404, {}), json(503, {})]
    await expect(landed()).resolves.toBeNull()
    await expect(landed()).resolves.toBeNull()
    await expect(landed()).resolves.toBeNull()
    for (let i = 0; i < cloud.LANDED_CAP + 1; i++) fake.s.add(assistant(`a${i}`))
    const read = landed()
    await tick(120_000)
    await expect(read).resolves.toBeNull()
  })

  it('refuses something that is not a session id', async () => {
    await expect(cloud.cloudMessageLanded('../x', 'hi')).rejects.toThrow(/Not a cloud session id/)
  })
})

describe('token usage', () => {
  const read = () => h.recorded.filter((r) => r.events.length > 0)

  it('hands every event over once, saying the first page is the whole of a short session', async () => {
    fake.s.add(userMsg('hi'))
    fake.s.add(assistant('hello'))
    cloud.ensureCloudAgent(opts())
    await tick(0)
    expect(read()).toHaveLength(1)
    expect(read()[0]).toMatchObject({ owner: { cloudSessionId: CLOUD_ID, sessionId: 's1' }, coverage: 'whole' })
    expect(read()[0].events.map((e) => e.payload.type)).toEqual(['user', 'assistant'])
    expect(read()[0].events[0].at).toBe('2026-06-01T12:00:00.000Z')

    fake.s.add(result())
    await tick(120_000)
    expect(read()).toHaveLength(2)
    expect(read()[1].coverage).toBe('next')
    expect(read()[1].events.map((e) => e.payload.type)).toEqual(['result'])
  })

  it('says so when only the newest page was read, until the whole history is', async () => {
    for (let i = 0; i < 60; i++) fake.s.add(assistant(`m${i}`))
    cloud.startCloudAgent(opts())
    await tick(0)
    expect(read().map((r) => [r.coverage, r.events.length])).toEqual([['partial', 50]])
    cloud.focusCloudAgent(AGENT, true)
    await tick(5_000)
    expect(read().map((r) => [r.coverage, r.events.length])).toEqual([['partial', 50], ['whole', 60]])
  })
})
