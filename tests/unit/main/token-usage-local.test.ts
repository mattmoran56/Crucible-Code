// @vitest-environment node
// Token usage from Claude Code's transcripts, on real files.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { appendFileSync, mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

vi.mock('electron', () => ({ app: { getPath: () => join(tmpdir(), 'cc-token-usage-none') } }))
vi.mock('../../../src/main/services/terminal.service', () => ({ AUTO_PERMISSION_MODE_ARGS: [], shellQuote: String }))
// A dollar a token, two in fast mode; anything called "mystery" has no price.
vi.mock('../../../src/shared/model-pricing', () => ({
  canonicalModel: (id: string) => id.replace(/\[1m\]$/, ''),
  priceRequest: (r: any) => {
    priced.push(r)
    if (r.model.includes('mystery')) return null
    const by = (r.fast ? 2 : 1) * (r.geo === 'us' ? 10 : 1)
    const cost = {
      input: r.tokens.input * by,
      output: r.tokens.output * by,
      cacheRead: r.tokens.cacheRead * by,
      cacheWrite: (r.tokens.cacheWrite5m + r.tokens.cacheWrite1h) * by,
      webSearch: r.tokens.webSearches,
    }
    return { ...cost, total: Object.values(cost).reduce((a, b) => a + b, 0) }
  },
}))

import { getTokenUsage } from '../../../src/main/services/token-usage/report'
import { __cachedTranscripts } from '../../../src/main/services/token-usage/transcripts'
import type { TokenUsageNode, TokenUsageRequest } from '../../../src/shared/types'

const priced: any[] = []
const A = 'aaaaaaaa-0000-0000-0000-000000000001'
const B = 'bbbbbbbb-0000-0000-0000-000000000002'
const C = 'cccccccc-0000-0000-0000-000000000003'

let base: string
let configDir: string
let wt: string
let repo: string
let project = 0

const dirOf = (cwd: string): string => join(configDir, 'projects', cwd.replace(/[^a-zA-Z0-9]/g, '-'))
const at = (minute: number): string => new Date(Date.UTC(2026, 0, 1, 0, minute)).toISOString()

let uuid = 0
interface Reply {
  id: string
  /** Null: leave it out. */
  req?: string | null
  out?: number
  usage?: Record<string, unknown>
  model?: string
  minute?: number
  stop?: string | null
  content?: unknown[]
  row?: Record<string, unknown>
}
const reply = ({ id, req, out = 10, usage, model = 'claude-a', minute = 0, stop = 'end_turn', content = [], row }: Reply) => ({
  type: 'assistant',
  uuid: `u${++uuid}`,
  sessionId: A,
  timestamp: at(minute),
  isSidechain: false,
  ...(req === null ? {} : { requestId: req ?? `req_${id}` }),
  message: { id, role: 'assistant', model, stop_reason: stop, content, usage: { input_tokens: 1, output_tokens: out, ...usage } },
  ...row,
})
const user = (text: string, row: Record<string, unknown> = {}) => ({ type: 'user', sessionId: A, message: { role: 'user', content: text }, ...row })
const call = (id: string) => ({ type: 'tool_use', id, name: 'Agent', input: {} })

const lines = (rows: unknown[]): string => rows.map((r) => `${JSON.stringify(r)}\n`).join('')
let age = 0
/** Write a file; each one is newer than the last unless told. */
function write(path: string, rows: unknown[], when = ++age): string {
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, lines(rows))
  utimesSync(path, 1_600_000_000 + when, 1_600_000_000 + when)
  return path
}
const main = (id: string, rows: unknown[], cwd = wt, when?: number) => write(join(dirOf(cwd), `${id}.jsonl`), rows, when)
function sub(parent: string, id: string, rows: unknown[], meta?: Record<string, unknown>, folder = 'subagents', cwd = wt): void {
  const path = write(join(dirOf(cwd), parent, folder, `agent-${id}.jsonl`), rows.map((r) => ({ ...(r as object), isSidechain: true, agentId: id })))
  if (meta) writeFileSync(path.replace('.jsonl', '.meta.json'), JSON.stringify(meta))
}

const session = (over: Record<string, unknown> = {}) => ({ id: 's1', name: 'One', worktreePath: wt, conversations: [], ...over })
const request = (over: Partial<TokenUsageRequest> = {}): TokenUsageRequest => ({
  projectId: `p${project}`,
  projectName: 'Proj',
  repoPath: repo,
  configDir,
  sessions: [session()],
  ...over,
})

const all = (n: TokenUsageNode): TokenUsageNode[] => [n, ...n.children.flatMap(all)]
const find = (n: TokenUsageNode, label: string) => all(n).find((x) => x.label === label)!
const output = (n: TokenUsageNode | undefined) => n?.models.reduce((sum, m) => sum + m.tokens.output, 0) ?? 0
const shape = (n: TokenUsageNode): unknown => [n.label, n.own.reduce((s, m) => s + m.tokens.output, 0), ...n.children.map(shape)]

/** Every node is itself plus its children, sorted, with ids of its own. */
function checkTree(root: TokenUsageNode): void {
  const nodes = all(root)
  expect(new Set(nodes.map((n) => n.id)).size).toBe(nodes.length)
  for (const n of nodes) {
    const sums = new Map<string, Record<string, number>>()
    for (const m of [...n.own, ...n.children.flatMap((c) => c.models)]) {
      const key = `${m.model}${m.fast}`
      const held = sums.get(key) ?? {}
      for (const [k, v] of Object.entries({ ...m.tokens, total: m.cost?.total ?? NaN })) held[k] = (held[k] ?? 0) + v
      sums.set(key, held)
    }
    expect(Object.fromEntries(n.models.map((m) => [`${m.model}${m.fast}`, { ...m.tokens, total: m.cost?.total ?? NaN }]))).toEqual(
      Object.fromEntries(sums)
    )
    expect(n.id === root.id || n.models.length > 0).toBe(true)
  }
}

async function run(over: Partial<TokenUsageRequest> = {}) {
  const report = await getTokenUsage(request(over))
  checkTree(report.root)
  return report
}

beforeEach(() => {
  base = mkdtempSync(join(tmpdir(), 'cc-tokens-'))
  configDir = join(base, 'config')
  wt = join(base, 'wt')
  repo = join(base, 'repo')
  project++
  priced.length = 0
})
afterEach(() => rmSync(base, { recursive: true, force: true }))

describe('counting requests', () => {
  it('counts a reply once however many blocks and copies it was written as', async () => {
    main(A, [
      reply({ id: 'm1', out: 100 }),
      reply({ id: 'm1', out: 100 }),
      reply({ id: 'm1', out: 100 }),
      reply({ id: 'm2', out: 5 }),
      // A compaction repeats what it kept.
      reply({ id: 'm1', out: 100, minute: 9 }),
    ])
    const { root } = await run()
    expect(root.models).toHaveLength(1)
    expect(root.models[0].tokens).toMatchObject({ input: 2, output: 105 })
    expect(root.lastAt).toBe(Date.parse(at(0)))
  })

  it('takes the fullest record whole, never the best of each', async () => {
    main(A, [
      reply({ id: 'm1', out: 3, usage: { input_tokens: 900 }, stop: null }),
      reply({ id: 'm1', out: 80, usage: { input_tokens: 7 } }),
      reply({ id: 'm1', out: 20, usage: { input_tokens: 800 } }),
    ])
    const { root } = await run()
    expect(root.models[0].tokens).toMatchObject({ input: 7, output: 80 })
    expect(all(root).some((n) => n.note)).toBe(false)
  })

  it('without a request id: real message ids count once, reused ones by their time', async () => {
    main(A, [
      reply({ id: 'msg_1', req: null, out: 10, minute: 1 }),
      reply({ id: 'msg_1', req: null, out: 10, minute: 2 }),
      reply({ id: 'proxy', req: null, out: 10, minute: 1 }),
      reply({ id: 'proxy', req: null, out: 10, minute: 1 }),
      reply({ id: 'proxy', req: null, out: 10, minute: 2 }),
    ])
    expect(output((await run()).root)).toBe(30)
  })

  it('splits cache writes, keeps fast apart, and passes on searches and region', async () => {
    main(A, [
      reply({ id: 'm1', usage: { cache_creation_input_tokens: 100, cache_read_input_tokens: 9, cache_creation: { ephemeral_1h_input_tokens: 60, ephemeral_5m_input_tokens: 40 } } }),
      // More than was written: capped. No split: all five minutes.
      reply({ id: 'm2', usage: { cache_creation_input_tokens: 5, cache_creation: { ephemeral_1h_input_tokens: 50 } } }),
      reply({ id: 'm3', usage: { cache_creation_input_tokens: 7 } }),
      reply({ id: 'm4', out: 50, usage: { speed: 'fast', server_tool_use: { web_search_requests: 3 } } }),
      reply({ id: 'm5', model: 'claude-geo', usage: { inference_geo: 'us' } }),
    ])
    const { root } = await run()
    const of = (model: string, fast: boolean) => root.models.find((m) => m.model === model && m.fast === fast)!
    expect(of('claude-a', false).tokens).toEqual({ input: 3, output: 30, cacheRead: 9, cacheWrite5m: 47, cacheWrite1h: 65, webSearches: 0 })
    expect(of('claude-a', true).tokens).toMatchObject({ output: 50, webSearches: 3 })
    expect(of('claude-a', true).cost!.total).toBe(105)
    expect(of('claude-geo', false).cost!.total).toBe(110)
    // One at a time, or a long prompt's price can't be told.
    expect(priced).toHaveLength(5)
    expect(priced.some((p) => 'combined' in p)).toBe(false)
  })

  it('trusts the top-level counts, adding only advisor calls, on their own model', async () => {
    main(A, [
      reply({
        id: 'm1',
        out: 10,
        usage: {
          iterations: [
            { type: 'message', input_tokens: 1, output_tokens: 10 },
            { type: 'advisor_message', model: 'claude-advisor', input_tokens: 4, output_tokens: 6 },
          ],
        },
      }),
    ])
    const { root } = await run()
    expect(root.models.map((m) => [m.model, m.tokens.input, m.tokens.output])).toEqual([['claude-a', 1, 10], ['claude-advisor', 4, 6]])
  })

  it('leaves out synthetic and empty replies, and unknown prices unknown', async () => {
    main(A, [
      reply({ id: 'm0', model: '<synthetic>', out: 99 }),
      reply({ id: 'm1', out: 0, usage: { input_tokens: 0 } }),
      reply({ id: 'm2', model: 'mystery', out: 1000 }),
      reply({ id: 'm3', model: 'claude-a[1m]', out: 5 }),
      reply({ id: 'm4', model: 'claude-a', out: 5 }),
    ])
    const { root } = await run()
    expect(root.models.map((m) => [m.model, m.cost?.total ?? null, m.tokens.output])).toEqual([['claude-a', 12, 10], ['mystery', null, 1000]])
  })

  it('says when a final count was never written', async () => {
    main(A, [reply({ id: 'm1', stop: null }), user('hi')])
    const { root } = await run()
    expect(find(root, 'hi').note).toMatch(/no final token count/)
  })
})

describe('forks, resumes and sub-agents', () => {
  it('counts copied rows once, with the oldest file', async () => {
    main(B, [user('copy'), reply({ id: 'm1', out: 100 }), reply({ id: 'm2', out: 7 })], wt, 50)
    main(A, [user('original'), reply({ id: 'm1', out: 100 })], wt, 10)
    main(C, [user('fork'), reply({ id: 'm9', out: 1000, row: { sessionId: C, forkedFrom: { sessionId: A } } }), reply({ id: 'm3', out: 1, row: { sessionId: C } })], wt, 60)
    const { root } = await run()
    expect(shape(root)).toEqual(['Proj', 0, ['One', 0, ['original', 100], ['copy', 7], ['fork', 1]]])
  })

  it('ignores a sub-agent repeating the conversation it started from', async () => {
    main(A, [user('main'), reply({ id: 'm1', out: 100, content: [call('t1')] })], wt, 100)
    sub(A, 'x', [reply({ id: 'm1', req: 'other', out: 100, content: [call('t1')] }), reply({ id: 's1', out: 4 })], { description: 'Fork', toolUseId: 't1' })
    const { root } = await run()
    expect(shape(root)).toEqual(['Proj', 0, ['One', 0, ['main', 100, ['Fork', 4]]]])
  })

  it('nests sub-agents by the call that started them, workflows included', async () => {
    main(A, [user('main'), reply({ id: 'm1', out: 100, content: [call('t1')] })])
    sub(A, 'outer', [reply({ id: 's1', out: 50, content: [call('t2')] })], { description: 'Outer', agentType: 'general-purpose', toolUseId: 't1' })
    sub(A, 'inner', [reply({ id: 's2', out: 20 })], { agentType: 'Explore', toolUseId: 't2' })
    sub(A, 'wf', [reply({ id: 's3', out: 10 })], { description: 'Step' }, 'subagents/workflows/wf_1')
    sub(A, 'bare', [reply({ id: 's4', out: 5 })])
    const { root } = await run()
    expect(shape(root)).toEqual(['Proj', 0, ['One', 0, ['main', 100, ['Outer', 50, ['Explore', 20]], ['Step', 10], ['Sub-agent', 5]]]])
    expect(find(root, 'Outer')).toMatchObject({ kind: 'subagent', detail: 'general-purpose', sessionId: 's1' })
  })

  it('falls back to the launch result for a name, and to the conversation for orphans and cycles', async () => {
    main(A, [user('main'), reply({ id: 'm1', out: 100 }), { type: 'user', message: { content: [{ type: 'tool_result' }] }, toolUseResult: { agentId: 'named', description: 'From result' } }])
    sub(A, 'named', [reply({ id: 's1', out: 40 })])
    sub(A, 'orphan', [reply({ id: 's2', out: 30 })], { description: 'Orphan', toolUseId: 'gone' })
    sub(A, 'c1', [reply({ id: 's3', out: 20, content: [call('t2')] })], { description: 'C1', toolUseId: 't1' })
    sub(A, 'c2', [reply({ id: 's4', out: 10, content: [call('t1')] })], { description: 'C2', toolUseId: 't2' })
    const { root } = await run()
    expect(output(root)).toBe(200)
    expect(find(root, 'main').children.map((c) => c.label)).toEqual(expect.arrayContaining(['From result', 'Orphan']))
    expect(all(root).filter((n) => n.label === 'C1' || n.label === 'C2')).toHaveLength(2)
  })

  it('reads older layouts: agent files beside the conversation, and rows inside it', async () => {
    main(A, [user('main'), reply({ id: 'm1', out: 100 }), reply({ id: 's1', out: 30, row: { isSidechain: true } })])
    write(join(dirOf(wt), 'agent-old.jsonl'), [reply({ id: 's2', out: 20, row: { isSidechain: true, agentId: 'old' } })])
    const { root } = await run()
    expect(shape(root)).toEqual(['Proj', 0, ['One', 0, ['main', 100, ['Sub-agents', 30], ['Sub-agent', 20]]]])
  })
})

describe('whose it is', () => {
  it('names agents by their tab, then their title', async () => {
    main(A, [user('typed this'), { type: 'ai-title', aiTitle: 'Auto' }, { type: 'ai-title', aiTitle: 'Auto 2' }, reply({ id: 'm1', out: 30 })])
    main(B, [{ type: 'custom-title', customTitle: 'Mine' }, { type: 'ai-title', aiTitle: 'Auto' }, reply({ id: 'm2', out: 20 })])
    main(C, [user('<command-name>/clear</command-name>'), user('meta', { isMeta: true }), user(`Fix  the\n${'long '.repeat(30)}`), reply({ id: 'm3', out: 10 })])
    const { root } = await run({ sessions: [session({ conversations: [{ claudeSessionId: A, label: 'Agent' }] })] })
    const [a, b, c] = root.children[0].children
    expect(a).toMatchObject({ label: 'Agent', detail: 'Auto 2' })
    expect(b.label).toBe('Mine')
    expect(c.label).toMatch(/^Fix the long long .*…$/)
    expect(c.label.length).toBeLessThanOrEqual(60)
  })

  it('gives a repo-root session only its own conversations, and the rest to the main checkout', async () => {
    main(A, [user('root tab'), reply({ id: 'm1', out: 10 })], repo)
    main(B, [user('by hand'), reply({ id: 'm2', out: 500 })], repo)
    main(C, [user('worktree'), reply({ id: 'm3', out: 5 })])
    const { root, lifetime } = await run({
      sessions: [
        session({ id: 'r', name: 'Root', worktreePath: repo, repoRoot: true, conversations: [{ claudeSessionId: A, label: 'Agent' }] }),
        session(),
      ],
    })
    // Main checkout last, though it cost most.
    expect(shape(root)).toEqual(['Proj', 0, ['Root', 0, ['Agent', 10]], ['One', 0, ['worktree', 5]], ['Main checkout', 0, ['by hand', 500]]])
    expect(root.children[2]).toMatchObject({ kind: 'other' })
    expect(lifetime.r[0].tokens.output).toBe(10)
  })

  it('finds a listed conversation that ran in another folder, and never counts it twice', async () => {
    main(A, [user('moved'), reply({ id: 'm1', out: 10 })], join(base, 'elsewhere'))
    main(B, [user('not mine'), reply({ id: 'm2', out: 10 })], join(base, 'elsewhere'))
    const conversations = [{ claudeSessionId: A, label: 'Agent' }]
    const { root } = await run({ sessions: [session({ conversations }), session({ id: 's2', name: 'Two', conversations })] })
    expect(shape(root)).toEqual(['Proj', 0, ['One', 0, ['Agent', 10]]])
  })

  it('filters by time, but not the lifetime totals', async () => {
    main(A, [user('main'), reply({ id: 'm1', out: 100, minute: 1 }), reply({ id: 'm2', out: 5, minute: 10 })])
    sub(A, 'x', [reply({ id: 's1', out: 40, minute: 1 })])
    const { root, lifetime } = await run({ since: Date.parse(at(10)) })
    expect(shape(root)).toEqual(['Proj', 0, ['One', 0, ['main', 5]]])
    expect(root.lastAt).toBe(Date.parse(at(10)))
    expect(lifetime.s1[0].tokens.output).toBe(145)
  })
})

describe('reading files', () => {
  it('reads only what was added, and waits for a half-written line', async () => {
    const path = main(A, [user('main'), reply({ id: 'm1', out: 100 })])
    expect(output((await run()).root)).toBe(100)

    const next = JSON.stringify(reply({ id: 'm2', out: 7 }))
    appendFileSync(path, next.slice(0, 60))
    expect(output((await run()).root)).toBe(100)
    appendFileSync(path, `${next.slice(60)}\n`)
    expect(output((await run()).root)).toBe(107)
    // A whole last line counts before its newline comes, and once.
    appendFileSync(path, JSON.stringify(reply({ id: 'm3', out: 1 })))
    expect(output((await run()).root)).toBe(108)
    appendFileSync(path, `\n${JSON.stringify(reply({ id: 'm4', out: 1 }))}\n`)
    expect(output((await run()).root)).toBe(109)
  })

  it('starts again on a file that shrank or was replaced by a longer one', async () => {
    const path = main(A, [reply({ id: 'm1', out: 100 }), reply({ id: 'm2', out: 100 })])
    await run()
    main(A, [reply({ id: 'm3', out: 3 })])
    expect(output((await run()).root)).toBe(3)
    writeFileSync(path, lines([reply({ id: 'm4', out: 1 }), reply({ id: 'm5', out: 1 }), reply({ id: 'm6', out: 2 })]))
    expect(output((await run()).root)).toBe(4)
  })

  it('copes with lines longer than a read, and forgets deleted files', async () => {
    const path = main(A, [user('x'.repeat(700_000)), reply({ id: 'm1', out: 9, content: [{ type: 'text', text: 'é'.repeat(400_000) }] }), reply({ id: 'm2', out: 1 })])
    expect(output((await run()).root)).toBe(10)
    expect(__cachedTranscripts()).toContain(path)
    rmSync(path)
    expect((await run()).root.children).toEqual([])
    expect(__cachedTranscripts()).not.toContain(path)
  })

  it('answers again from the last report until a file changes', async () => {
    const path = main(A, [reply({ id: 'm1', out: 5 })])
    sub(A, 'x', [reply({ id: 's1', out: 1 })])
    const first = await run()
    const count = priced.length
    expect((await run()).root).toBe(first.root)
    expect(priced).toHaveLength(count)
    // A sub-agent's name can come after its first rows.
    writeFileSync(join(dirOf(wt), A, 'subagents', 'agent-x.meta.json'), JSON.stringify({ description: 'Named' }))
    expect(find((await run()).root, 'Named')).toBeTruthy()
    appendFileSync(path, lines([reply({ id: 'm2', out: 2 })]))
    expect(output((await run()).root)).toBe(8)
  })

  it('keeps files through a report that asks for none of them, and through other projects', async () => {
    const path = main(A, [reply({ id: 'm1' })])
    await run()
    await run({ sessions: [] })
    expect(__cachedTranscripts()).toContain(path)
    const elsewhere = { sessions: [], repoPath: join(base, 'other') }
    for (let i = 0; i < 3; i++) {
      main(`other-${i}`, [reply({ id: `o${i}` })], join(base, 'other'))
      await run({ ...elsewhere, projectId: `x${project}-${i}` })
    }
    expect(__cachedTranscripts()).toContain(path)
  })

  it('gives the app a turn while adding up a lot', async () => {
    main(A, Array.from({ length: 30_000 }, (_, i) => reply({ id: `m${i}`, out: 1 })))
    await run()
    let turns = 0
    const timer = setInterval(() => turns++, 0)
    // Another range: nothing to read again, everything to add up.
    const { lifetime } = await getTokenUsage(request({ since: 1 }))
    clearInterval(timer)
    expect(lifetime.s1[0].tokens.output).toBe(30_000)
    expect(turns).toBeGreaterThan(0)
  })

  it('shares one run between identical requests', async () => {
    main(A, [reply({ id: 'm1' })])
    const [a, b] = await Promise.all([getTokenUsage(request()), getTokenUsage(request())])
    expect(a).toBe(b)
  })
})

describe('the request', () => {
  it('gives an empty report when there is nothing on disk', async () => {
    const { root, lifetime } = await run()
    expect(root).toMatchObject({ kind: 'project', label: 'Proj', models: [], own: [], children: [], lastAt: null })
    expect(lifetime).toEqual({ s1: [] })
  })

  it('refuses what is not a request', async () => {
    for (const bad of [null, 'x', [], {}, { projectId: '../x', sessions: [] }, { projectId: 'p' }, request({ configDir: '../etc' }), request({ configDir: '~/../x' })]) {
      await expect(getTokenUsage(bad)).rejects.toThrow()
    }
  })

  it('drops ids and paths that could reach elsewhere', async () => {
    main(A, [reply({ id: 'm1' })])
    const { root, lifetime } = await run({
      sessions: [
        session({ id: '../s' }),
        session({ id: '__proto__' }),
        session({ id: 'rel', worktreePath: 'wt' }),
        session({ id: 'up', worktreePath: `${wt}/../wt`, conversations: [{ claudeSessionId: '../../x', label: 'x' }], cloudSessionId: '../../x' }),
        null as any,
      ],
    })
    expect(root.children).toEqual([])
    expect(Object.keys(lifetime)).toEqual(['rel', 'up'])
  })
})
