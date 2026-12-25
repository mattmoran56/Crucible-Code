import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { EventEmitter } from 'node:events'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'

const h = vi.hoisted(() => ({ calls: [] as any[], children: [] as any[], makeChild: null as any }))

vi.mock('node:child_process', () => {
  const spawn = (file: string, args: string[], opts: any) => {
    h.calls.push({ file, args, opts })
    const child = h.makeChild()
    h.children.push(child)
    return child
  }
  return { spawn, default: { spawn } }
})

vi.mock('../../../src/main/services/terminal.service', () => ({ AUTO_PERMISSION_MODE_ARGS: [] }))

import { getPlanUsage, parsePlanUsage } from '../../../src/main/services/plan-usage.service'

const RESET = '2026-12-31T10:00:00Z'
const RESET_S = Date.parse(RESET) / 1000
const win = (utilization: unknown, resets_at: unknown = RESET) => ({ utilization, resets_at })

const response = (rate_limits: unknown, over: object = {}) => ({
  session: {},
  subscription_type: 'max',
  rate_limits_available: true,
  rate_limits,
  behaviors: null,
  ...over,
})

describe('parsePlanUsage', () => {
  it('reads the windows, per-model limits and extra usage', () => {
    const usage = parsePlanUsage(
      response({
        five_hour: win(34),
        seven_day: win(12, null),
        seven_day_opus: win(38),
        model_scoped: [{ display_name: 'Fable', ...win(71) }],
        extra_usage: { is_enabled: true, monthly_limit: 5000, used_credits: 1240, utilization: 24.8, currency: 'usd' },
      }),
      123
    )
    expect(usage).toEqual({
      subscriptionType: 'max',
      available: true,
      limits: [
        { id: 'session', label: 'Session (5h)', scope: 'session', usedPercentage: 34, resetsAt: RESET_S },
        { id: 'week', label: 'Week (all models)', scope: 'week', usedPercentage: 12, resetsAt: null },
        { id: 'model:fable', label: 'Fable', scope: 'model', usedPercentage: 71, resetsAt: RESET_S },
        { id: 'model:opus', label: 'Opus', scope: 'model', usedPercentage: 38, resetsAt: RESET_S },
      ],
      extraUsage: { enabled: true, usedAmount: 12.4, limitAmount: 50, currency: 'USD', usedPercentage: 24.8 },
      fetchedAt: 123,
    })
  })

  it('lets model_scoped win over the fixed per-model fields, ignoring case', () => {
    const usage = parsePlanUsage(
      response({
        seven_day_opus: win(1),
        seven_day_sonnet: win(2),
        model_scoped: [{ display_name: 'opus', ...win(40) }],
      })
    )
    expect(usage?.limits.map((l) => [l.label, l.usedPercentage])).toEqual([
      ['opus', 40],
      ['Sonnet', 2],
    ])
  })

  it('drops missing or odd fields', () => {
    const usage = parsePlanUsage(
      response(
        {
          five_hour: win(null),
          seven_day: win(140, 'soon'),
          seven_day_opus: 'nope',
          model_scoped: [null, win(5), { display_name: ' ', ...win(5) }, { display_name: 'Fable', ...win('9') }],
          extra_usage: { is_enabled: 'yes' },
        },
        { subscription_type: 7 }
      )
    )
    expect(usage).toMatchObject({
      subscriptionType: null,
      limits: [{ id: 'week', usedPercentage: 100, resetsAt: null }],
      extraUsage: null,
    })
    expect(parsePlanUsage(response({ model_scoped: {} }))?.limits).toEqual([])
  })

  it('keeps unknown extra-usage amounts null and survives a bad currency', () => {
    const extra = (o: object) => parsePlanUsage(response({ extra_usage: { is_enabled: true, ...o } }))?.extraUsage
    expect(extra({ monthly_limit: null, currency: '???' })).toEqual({
      enabled: true,
      usedAmount: null,
      limitAmount: null,
      currency: 'USD',
      usedPercentage: null,
    })
    // Yen has no minor unit.
    expect(extra({ used_credits: 1240, currency: 'JPY' })?.usedAmount).toBe(1240)
  })

  it('reports an account without plan limits as unavailable', () => {
    expect(parsePlanUsage(response(null, { subscription_type: null, rate_limits_available: false }), 1)).toEqual({
      subscriptionType: null,
      available: false,
      limits: [],
      extraUsage: null,
      fetchedAt: 1,
    })
  })

  it.each([null, undefined, 'x', [], {}])('returns null for %j', (value) => {
    expect(parsePlanUsage(value)).toBeNull()
  })
})

describe('getPlanUsage', () => {
  let kill: ReturnType<typeof vi.spyOn>
  let dir = ''
  let n = 0

  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(1_800_000_000_000)
    h.calls = []
    h.children = []
    h.makeChild = () => {
      const child: any = new EventEmitter()
      child.pid = 4242
      child.killed = false
      child.stdout = Object.assign(new EventEmitter(), { setEncoding: vi.fn() })
      child.stderr = { resume: vi.fn() }
      child.stdin = Object.assign(new EventEmitter(), { write: vi.fn() })
      return child
    }
    kill = vi.spyOn(process, 'kill').mockReturnValue(true)
    dir = `/cfg-${++n}` // the cache is module-level
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllEnvs()
    kill.mockRestore()
  })

  const reply = (used: number | null, i = h.children.length - 1) => {
    const line = JSON.stringify({
      type: 'control_response',
      response: {
        subtype: 'success',
        request_id: JSON.parse(h.children[i].stdin.write.mock.calls[0][0]).request_id,
        response: response(used === null ? null : { five_hour: win(used) }),
      },
    })
    h.children[i].stdout.emit('data', line.slice(0, 40))
    h.children[i].stdout.emit('data', `${line.slice(40)}\n`)
  }
  const used = (u: any) => u?.limits[0]?.usedPercentage

  it('asks the CLI without hooks, MCP servers or permission flags, then kills it', async () => {
    const pending = getPlanUsage(dir)
    const { file, args, opts } = h.calls[0]
    expect(file).toBe('claude')
    expect(args).toEqual(expect.arrayContaining(['--no-session-persistence', '--strict-mcp-config']))
    expect(JSON.parse(args[args.indexOf('--settings') + 1])).toEqual({ disableAllHooks: true })
    expect(args.join(' ')).not.toMatch(/permission/)
    expect(opts.cwd).toBe(tmpdir())
    expect(JSON.parse(h.children[0].stdin.write.mock.calls[0][0])).toMatchObject({
      type: 'control_request',
      request: { subtype: 'get_usage', skip_behaviors: true },
    })
    h.children[0].stdout.emit('data', 'not json\n{"type":"system"}\n')
    reply(34)
    expect(used(await pending)).toBe(34)
    expect(kill).toHaveBeenCalledWith(-4242, 'SIGTERM')
  })

  it('points the CLI at the right account and drops inherited session markers', async () => {
    vi.stubEnv('CLAUDE_CONFIG_DIR', '/inherited')
    vi.stubEnv('CLAUDECODE', '1')
    const a = getPlanUsage()
    const b = getPlanUsage('~/.claude-env-test')
    expect(h.calls[0].opts.env).not.toHaveProperty('CLAUDE_CONFIG_DIR')
    expect(h.calls[0].opts.env).not.toHaveProperty('CLAUDECODE')
    expect(h.calls[1].opts.env.CLAUDE_CONFIG_DIR).toBe(join(homedir(), '.claude-env-test'))
    reply(1, 0)
    reply(2, 1)
    expect([used(await a), used(await b)]).toEqual([1, 2])
  })

  it('shares an in-flight request, caches for a minute, and refetches on force', async () => {
    const both = Promise.all([getPlanUsage(dir), getPlanUsage(dir, { force: true })])
    expect(h.calls).toHaveLength(1)
    reply(10)
    await both
    vi.advanceTimersByTime(59_000)
    expect(used(await getPlanUsage(dir))).toBe(10)
    expect(h.calls).toHaveLength(1)

    const forced = getPlanUsage(dir, { force: true })
    reply(20)
    expect(used(await forced)).toBe(20)

    vi.advanceTimersByTime(61_000)
    const expired = getPlanUsage(dir)
    reply(30)
    expect(used(await expired)).toBe(30)
    expect(h.calls).toHaveLength(3)
  })

  it('times out, kills the child and serves the last good answer', async () => {
    const never = getPlanUsage(dir)
    vi.advanceTimersByTime(15_000)
    expect(await never).toBeNull()
    expect(kill).toHaveBeenCalledTimes(1)

    const good = getPlanUsage(dir, { force: true })
    reply(10)
    const { fetchedAt } = (await good)!

    vi.advanceTimersByTime(5000)
    const failed = getPlanUsage(dir, { force: true })
    vi.advanceTimersByTime(15_000)
    expect(await failed).toMatchObject({ fetchedAt, limits: [{ usedPercentage: 10 }] })

    // Signed in, but the CLI couldn't load the limits this time.
    const empty = getPlanUsage(dir, { force: true })
    reply(null)
    expect(await empty).toMatchObject({ fetchedAt, limits: [{ usedPercentage: 10 }] })
  })

  it.each([
    ['claude is missing', (c: any) => c.emit('error', new Error('ENOENT'))],
    ['it exits without answering', (c: any) => c.emit('close', 1)],
    ['its stdin breaks', (c: any) => c.stdin.emit('error', new Error('EPIPE'))],
  ])('returns null when %s', async (_name, fail) => {
    const pending = getPlanUsage(dir)
    fail(h.children[0])
    expect(await pending).toBeNull()
  })
})
