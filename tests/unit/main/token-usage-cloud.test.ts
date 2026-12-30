// @vitest-environment node
// Token usage of cloud sessions, from the events their agents read.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const h = vi.hoisted(() => ({ userData: '' }))
vi.mock('electron', () => ({ app: { getPath: () => h.userData } }))
vi.mock('../../../src/main/services/terminal.service', () => ({ AUTO_PERMISSION_MODE_ARGS: [], shellQuote: String }))
vi.mock('../../../src/shared/model-pricing', () => ({
  canonicalModel: (id: string) => id.replace(/\[1m\]$/, ''),
  priceRequest: (r: any) => {
    priced.push(r)
    const total = r.tokens.input + r.tokens.output + r.tokens.cacheRead + r.tokens.cacheWrite5m + r.tokens.cacheWrite1h
    return { input: total, output: 0, cacheRead: 0, cacheWrite: 0, webSearch: 0, total }
  },
}))

import {
  __resetCloudLedgersForTest,
  forgetCloudUsage,
  readCloudLedger,
  recordCloudEvents,
  type CloudCoverage,
} from '../../../src/main/services/token-usage/cloud-ledger'
import { getTokenUsage } from '../../../src/main/services/token-usage/report'
import type { TokenUsageNode } from '../../../src/shared/types'

const priced: any[] = []
const CLOUD = 'session_01ABC'
const LOCAL = 'aaaaaaaa-0000-0000-0000-000000000001'
/** Epoch ms, `minute` minutes in. */
const T = (minute: number): number => Date.UTC(2026, 0, 1, 0, minute)
const iso = (minute: number): string => new Date(T(minute)).toISOString()

let base: string
let file: string

type Event = { payload: Record<string, unknown>; at: string }
const message = (id: string, minute: number, input: number, over: Record<string, unknown> = {}, usage: Record<string, unknown> = {}): Event => ({
  at: iso(minute),
  payload: {
    type: 'assistant',
    // The 6 is a placeholder and must never be counted.
    message: { id, model: 'opus', content: [{ type: 'text', text: 'SECRET' }], usage: { input_tokens: input, output_tokens: 6, ...usage } },
    ...over,
  },
})
const agent = (id: string, over: Record<string, unknown> = {}) => ({
  agent_id: id,
  parent_tool_use_id: `call_${id}`,
  subagent_type: 'Explore',
  task_description: `Look at ${id}`,
  ...over,
})
type Totals = Record<string, { in?: number; out?: number; read?: number; w5?: number; w1?: number; web?: number }>
const result = (uuid: string, minute: number, origin: number | null, own: number, totals: Totals, raw: Record<string, unknown> = {}): Event => ({
  at: iso(minute),
  payload: {
    type: 'result',
    uuid,
    result: 'SECRET',
    ...(origin === null ? {} : { time_origin_ms: origin }),
    usage: { input_tokens: 1, output_tokens: own },
    modelUsage: Object.fromEntries(
      Object.entries(totals).map(([model, t]) => [
        model,
        {
          inputTokens: t.in ?? 0,
          outputTokens: t.out ?? 0,
          cacheReadInputTokens: t.read ?? 0,
          cacheCreationInputTokens: (t.w5 ?? 0) + (t.w1 ?? 0),
          cacheCreationEphemeral1hInputTokens: t.w1 ?? 0,
          cacheCreationEphemeral5mInputTokens: t.w5 ?? 0,
          webSearchRequests: t.web ?? 0,
          costUSD: 1,
          ...raw,
        },
      ])
    ),
  },
})

const record = (events: Event[], coverage: CloudCoverage = 'whole', sessionId = 's1') =>
  recordCloudEvents({ cloudSessionId: CLOUD, sessionId }, events, coverage)

const report = (over: Record<string, unknown> = {}, session: Record<string, unknown> = {}) =>
  getTokenUsage({
    projectId: 'p',
    projectName: 'Proj',
    repoPath: join(base, 'repo'),
    configDir: join(base, 'config'),
    sessions: [{ id: 's1', name: 'One', worktreePath: join(base, 'wt'), conversations: [], cloudSessionId: CLOUD, ...session }],
    ...over,
  })

const tokens = (usage: TokenUsageNode['models']) =>
  Object.fromEntries(usage.map((m) => [m.model, Object.fromEntries(Object.entries(m.tokens).filter(([, v]) => v > 0))]))
/** label → what it used itself, for each node under the session. */
const parts = (n: TokenUsageNode): Record<string, unknown> =>
  Object.assign({ [n.label]: tokens(n.own) }, ...n.children.map(parts))
const sessionOf = async (over?: Record<string, unknown>) => (await report(over)).root.children[0]

beforeEach(() => {
  base = mkdtempSync(join(tmpdir(), 'cc-cloud-tokens-'))
  h.userData = join(base, 'userData')
  file = join(h.userData, 'token-usage', 'cse_01ABC.jsonl')
  priced.length = 0
})
afterEach(async () => {
  await __resetCloudLedgersForTest()
  rmSync(base, { recursive: true, force: true })
})

describe('totals from results', () => {
  it('adds up one process by its last result, and a restarted one on top', async () => {
    record([
      result('r1', 1, 1000, 10, { opus: { in: 5, out: 10 } }),
      result('r2', 2, 1000, 20, { opus: { in: 9, out: 30 } }),
      // New process, by its origin.
      result('r3', 3, 2000, 40, { opus: { in: 100, out: 40 } }),
      // And by its counters falling.
      result('r4', 4, 2000, 1, { opus: { in: 3, out: 1 } }),
    ])
    const { root, lifetime } = await report()
    expect(tokens(root.models)).toEqual({ opus: { input: 112, output: 71 } })
    expect(tokens(lifetime.s1)).toEqual({ opus: { input: 112, output: 71 } })
    expect(priced.every((p) => p.combined)).toBe(true)
  })

  it('takes the same total whatever order the history came in, and however often', async () => {
    const events = [
      message('m1', 1, 4),
      result('r1', 1, 1000, 10, { opus: { in: 5, out: 10 } }),
      message('m2', 2, 3),
      result('r2', 2, 1000, 20, { opus: { in: 9, out: 30 } }),
      result('r3', 3, 2000, 40, { opus: { in: 100, out: 40 } }),
    ]
    record([events[4]], 'partial')
    record(events.slice(2, 4))
    record(events)
    record(events)
    const session = await sessionOf()
    expect(tokens(session.models)).toEqual({ opus: { input: 109, output: 70 } })
    expect(readFileSync(file, 'utf-8').match(/"t":"(message|result)"/g)).toHaveLength(5)
  })

  it('dates each turn by its result', async () => {
    record([result('r1', 1, 1000, 10, { opus: { out: 10 } }), result('r2', 5, 1000, 20, { opus: { out: 30 } })])
    const { root, lifetime } = await report({ since: T(5) })
    expect(tokens(root.models)).toEqual({ opus: { output: 20 } })
    expect(root.lastAt).toBe(T(5))
    expect(tokens(lifetime.s1)).toEqual({ opus: { output: 30 } })
  })

  it('does not take a process for a new one when only some results name it', async () => {
    record([
      result('r1', 1, null, 10, { opus: { out: 10 } }),
      result('r2', 2, T(0), 10, { opus: { out: 20 } }),
      result('r3', 3, null, 10, { opus: { out: 30 } }),
    ])
    expect(tokens((await sessionOf()).models)).toEqual({ opus: { output: 30 } })
  })

  it('passes over a result with no totals', async () => {
    record([result('r1', 1, null, 10, { opus: { out: 10 } }), result('r2', 2, null, 0, {}), result('r3', 3, null, 5, { opus: { out: 15 } })])
    expect(tokens((await sessionOf()).models)).toEqual({ opus: { output: 15 } })
  })
})

describe('who used it', () => {
  it('splits a turn between the agent, its sub-agents and the rest', async () => {
    record([
      message('m1', 1, 10, {}, { cache_read_input_tokens: 100 }),
      message('m1', 1, 10, {}, { cache_read_input_tokens: 100 }),
      message('s1', 2, 20, agent('x')),
      message('s2', 3, 5, { parent_tool_use_id: 'call_x' }),
      result('r1', 4, 1000, 50, { 'opus[1m]': { in: 37, out: 80, read: 100 }, haiku: { in: 3, out: 1 } }),
    ])
    const session = await sessionOf()
    expect(parts(session)).toEqual({
      One: {},
      Agent: { opus: { input: 10, cacheRead: 100, output: 50 } },
      'Look at x': { opus: { input: 25 } },
      'Sub-agent output and background calls': { opus: { input: 2, output: 30 }, haiku: { input: 3, output: 1 } },
    })
    expect(tokens(session.models)).toEqual({ opus: { input: 37, output: 80, cacheRead: 100 }, haiku: { input: 3, output: 1 } })
    const [main] = session.children
    expect(main).toMatchObject({ kind: 'agent', detail: 'Cloud', sessionId: 's1' })
    const sub = main.children.find((c) => c.kind === 'subagent')!
    expect(sub).toMatchObject({ detail: 'Explore', note: expect.stringContaining('Input only') })
    expect(session.note).toBeUndefined()
  })

  it('calls the rest background calls when there were no sub-agents, and never goes below zero', async () => {
    record([message('m1', 1, 10), result('r1', 2, 1000, 500, { opus: { in: 7, out: 40 }, haiku: { in: 3 } })])
    expect(parts(await sessionOf())).toEqual({
      One: {},
      Agent: { opus: { input: 7, output: 40 } },
      'Background calls': { haiku: { input: 3 } },
    })
  })

  it('carries a request that was still running over to the next result', async () => {
    record([
      message('s1', 1, 20, agent('x')),
      result('r1', 2, 1000, 5, { opus: { in: 1, out: 5 } }),
      result('r2', 3, 1000, 5, { opus: { in: 21, out: 12 } }),
    ])
    expect(tokens((await sessionOf()).models)).toEqual({ opus: { input: 21, output: 12 } })
    expect(parts(await sessionOf())['Look at x']).toEqual({ opus: { input: 20 } })
  })

  it('takes the one-hour share from the messages when a result leaves it out', async () => {
    record([
      message('m1', 1, 1, {}, { cache_creation_input_tokens: 30, cache_creation: { ephemeral_1h_input_tokens: 30 } }),
      result('r1', 2, 1000, 1, { opus: { in: 1, out: 1, w5: 40 } }, { cacheCreationEphemeral1hInputTokens: undefined }),
    ])
    expect(tokens((await sessionOf()).models)).toEqual({ opus: { input: 1, output: 1, cacheWrite1h: 30, cacheWrite5m: 10 } })
  })

  it('adds input newer than the last result, without its placeholder output', async () => {
    record([message('m1', 1, 10), result('r1', 2, 1000, 50, { opus: { in: 10, out: 50 } }), message('m2', 3, 7)])
    const session = await sessionOf()
    expect(tokens(session.models)).toEqual({ opus: { input: 17, output: 50 } })
    expect(session.note).toMatch(/not counted yet/)
  })

  it('keeps what a process used after its last result when the next one starts', async () => {
    record([
      result('r1', 1, T(0), 1, { opus: { in: 10, out: 1 } }),
      message('m1', 2, 7),
      message('m2', 11, 4),
      result('r2', 12, T(10), 2, { opus: { in: 4, out: 2 } }),
    ])
    expect(tokens((await sessionOf()).models)).toEqual({ opus: { input: 21, output: 3 } })
  })

  it('sets turns it never read apart, until the history is read', async () => {
    const early = [message('m1', 1, 90), result('r1', 2, 1000, 60, { opus: { in: 90, out: 60 } })]
    const late = [message('m2', 3, 10), result('r2', 4, 1000, 5, { opus: { in: 100, out: 65 } })]
    record(late, 'partial')
    let session = await sessionOf()
    expect(parts(session)).toEqual({ One: {}, Agent: { opus: { input: 10, output: 5 } }, 'Earlier turns': { opus: { input: 90, output: 60 } } })
    expect(session.children[0].children[0].note).toMatch(/haven't been read/)

    await __resetCloudLedgersForTest()
    // The newest page again after a restart reaches back to what is known: no new gap.
    record([...late, message('m3', 5, 1)], 'partial')
    record([...early, ...late])
    session = await sessionOf()
    expect(parts(session)).toEqual({ One: {}, Agent: { opus: { input: 101, output: 65 } } })
  })
})

describe('keeping it', () => {
  it('survives a restart and a torn last line, and never keeps what was said', async () => {
    record([message('m1', 1, 10, agent('x')), result('r1', 2, 1000, 5, { opus: { in: 10, out: 5 } })])
    await readCloudLedger(CLOUD)
    expect(readFileSync(file, 'utf-8')).not.toContain('SECRET')
    appendFileSync(file, '{"t":"mess')
    await __resetCloudLedgersForTest()
    record([result('r2', 3, 1000, 1, { opus: { in: 11, out: 6 } })], 'next')
    await readCloudLedger(CLOUD)
    await __resetCloudLedgersForTest()
    expect(tokens((await sessionOf()).models)).toEqual({ opus: { input: 11, output: 6 } })
  })

  it('never throws, whatever it is given', async () => {
    const odd = [{ payload: { type: 'assistant', message: 7 }, at: 'x' }, { payload: { type: 'result', modelUsage: [1] }, at: iso(1) }]
    expect(() => record(odd)).not.toThrow()
    expect(() => record([null as any])).not.toThrow()
    expect(() => recordCloudEvents({ cloudSessionId: '../../x', sessionId: 's1' }, odd, 'next')).not.toThrow()
    expect(await readCloudLedger('../../x')).toBeNull()
    expect(await readCloudLedger(CLOUD)).toBeNull()
    expect((await report()).root.children).toEqual([])
  })

  it('goes with its session, unless another one shows it too', async () => {
    record([result('r1', 1, 1000, 5, { opus: { out: 5 } })])
    record([result('r1', 1, 1000, 5, { opus: { out: 5 } })], 'whole', 's2')
    await forgetCloudUsage('s1')
    expect(existsSync(file)).toBe(true)
    // In a later run, before anything has read the session.
    await __resetCloudLedgersForTest()
    await forgetCloudUsage('nobody')
    expect(existsSync(file)).toBe(true)
    await forgetCloudUsage('s2')
    expect(existsSync(file)).toBe(false)
    expect(await readCloudLedger(CLOUD)).toBeNull()
  })

  it('does not make the same report twice, but does once more is known', async () => {
    record([result('r1', 1, 1000, 5, { opus: { out: 5 } })])
    const first = await report()
    const count = priced.length
    expect((await report()).root).toBe(first.root)
    expect(priced).toHaveLength(count)
    record([result('r2', 2, 1000, 5, { opus: { out: 10 } })], 'next')
    expect(tokens((await report()).root.models)).toEqual({ opus: { output: 10 } })
  })
})

describe('after a teleport', () => {
  const local = (id: string, minute: number, input: number, out: number, row: Record<string, unknown> = { remoteSourced: true }) =>
    `${JSON.stringify({ type: 'assistant', sessionId: LOCAL, requestId: id, timestamp: iso(minute), message: { id, model: 'opus', stop_reason: 'end_turn', usage: { input_tokens: input, output_tokens: out } }, ...row })}\n`
  const pull = (...rows: string[]) => {
    const dir = join(base, 'config', 'projects', join(base, 'wt').replace(/[^a-zA-Z0-9]/g, '-'))
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, `${LOCAL}.jsonl`), rows.join(''))
  }
  const tab = { conversations: [{ claudeSessionId: LOCAL, label: 'Tab' }] }
  const sessionWithTab = async () => (await report({}, tab)).root.children[0]

  it('keeps the whole transcript when only the newest page of the cloud session was read', async () => {
    pull(local('m1', 1, 100, 400), local('m2', 3, 10, 50), local('after', 9, 1, 3, {}))
    expect(tokens((await sessionWithTab()).models)).toEqual({ opus: { input: 111, output: 453 } })

    // The first turn ran in a process that is gone, so no total here includes it.
    record([message('m2', 3, 10), result('r2', 4, T(2), 50, { opus: { in: 10, out: 50 } })], 'partial')
    const session = await sessionWithTab()
    expect(tokens(session.models)).toEqual({ opus: { input: 111, output: 453 } })
    expect(session.children.map((c) => c.label)).toEqual(['Tab'])
  })

  it('takes from the cloud only what the transcript lacks: sub-agents, helpers and later turns', async () => {
    pull(local('m1', 1, 10, 50))
    record([
      message('m1', 1, 10),
      message('s1', 2, 20, agent('x')),
      result('r1', 3, 1000, 50, { opus: { in: 30, out: 80 }, haiku: { in: 3 } }),
      // The cloud session went on after the teleport.
      message('m2', 5, 7),
      result('r2', 6, 1000, 9, { opus: { in: 37, out: 89 }, haiku: { in: 3 } }),
      message('m3', 7, 2),
    ])
    const session = await sessionWithTab()
    expect(tokens(session.models)).toEqual({ opus: { input: 39, output: 89 }, haiku: { input: 3 } })
    expect(parts(session)).toMatchObject({
      Tab: { opus: { input: 10, output: 50 } },
      Agent: { opus: { input: 9, output: 9 } },
      'Look at x': { opus: { input: 20 } },
      'Sub-agent output and background calls': { opus: { output: 30 }, haiku: { input: 3 } },
    })
  })

  it('is not fooled by rows stamped when they were pulled down', async () => {
    pull(local('m0', 30, 5, 5), local('m1', 30, 10, 50))
    record([message('m1', 1, 10), result('r1', 3, 1000, 50, { opus: { in: 15, out: 55 } })], 'partial')
    expect(tokens((await sessionWithTab()).models)).toEqual({ opus: { input: 15, output: 55 } })
  })

  it('counts a cloud session linked to two sessions once, however its id is written', async () => {
    pull(local('m1', 1, 10, 50))
    record([message('m1', 1, 10), result('r1', 3, 1000, 50, { opus: { in: 10, out: 50 } })])
    const shared = { worktreePath: '', conversations: [] }
    const { root } = await report({
      sessions: [
        { id: 's2', name: 'Two', ...shared, cloudSessionId: 'cse_01ABC' },
        { id: 's3', name: 'Three', ...shared, cloudSessionId: CLOUD },
        { id: 's1', name: 'One', worktreePath: join(base, 'wt'), conversations: [], cloudSessionId: CLOUD },
      ],
    })
    expect(tokens(root.models)).toEqual({ opus: { input: 10, output: 50 } })
  })
})

describe('what was not read', () => {
  const missing = /Some earlier usage may be missing/

  it('says so when the process restarted in the gap, until the history is read', async () => {
    const early = [message('m1', 1, 90), result('r1', 2, T(0), 60, { opus: { in: 90, out: 60 } })]
    const late = [message('m9', 8, 2), result('r9', 9, T(7), 5, { opus: { in: 2, out: 5 } })]
    record(late, 'partial')
    let session = await sessionOf()
    // That process was read from its start, so its own figures are whole.
    expect(parts(session)).toEqual({ One: {}, Agent: { opus: { input: 2, output: 5 } } })
    expect(session.note).toMatch(missing)
    expect(session.children[0].note).toMatch(missing)
    // Not missing from a range that starts after the gap.
    expect((await sessionOf({ since: T(9) })).note).toBeUndefined()

    record([...early, ...late])
    session = await sessionOf()
    expect(tokens(session.models)).toEqual({ opus: { input: 92, output: 65 } })
    expect(session.note).toBeUndefined()
  })

  it('says so when the page had no finished turn', async () => {
    record([message('m1', 5, 4)], 'partial')
    const session = await sessionOf()
    expect(session.note).toMatch(/not counted yet.*may be missing/)
    expect(session.children[0].note).toMatch(missing)
  })
})
