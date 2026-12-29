import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useUsageStore } from '../../../src/renderer/stores/usageStore'
import { useProjectStore } from '../../../src/renderer/stores/projectStore'
import { useSessionStore } from '../../../src/renderer/stores/sessionStore'
import { useToastStore } from '../../../src/renderer/stores/toastStore'

const getSession = vi.fn()
const getStats = vi.fn()
const getPlan = vi.fn()
const getTokens = vi.fn()

beforeEach(() => {
  getSession.mockReset()
  getStats.mockReset()
  getPlan.mockReset()
  getTokens.mockReset()
  ;(window as any).api = {
    usage: {
      getSession,
      getStats,
      getPlan,
      getTokens,
      onSessionUpdate: () => () => {},
    },
  }
  useUsageStore.setState({ sessionUsages: {}, stats: null, planUsage: null, planUsageLoading: false })
  useUsageStore.setState({ tokenUsage: null, tokenUsageRange: null, tokenUsageLoading: false, tokenRange: '7d' })
  useSessionStore.setState({ sessions: [] })
  useProjectStore.setState({ projects: [], activeProjectId: null, claudeAccounts: [] } as any)
  useToastStore.setState({ toasts: [] })
})

describe('usageStore.updateSessionUsage', () => {
  it('upserts by sessionId', () => {
    const a: any = { sessionId: 's1', tokens: 10 }
    const b: any = { sessionId: 's1', tokens: 20 }
    const c: any = { sessionId: 's2', tokens: 5 }
    useUsageStore.getState().updateSessionUsage(a)
    useUsageStore.getState().updateSessionUsage(b)
    useUsageStore.getState().updateSessionUsage(c)
    expect(useUsageStore.getState().sessionUsages).toEqual({ s1: b, s2: c })
  })
})

describe('usageStore.fetchSessionUsages', () => {
  it('stores the result on success', async () => {
    const usage: any = { sessionId: 's1', tokens: 7 }
    getSession.mockResolvedValue(usage)
    await useUsageStore.getState().fetchSessionUsages(['s1'])
    expect(getSession).toHaveBeenCalledWith('s1')
    expect(useUsageStore.getState().sessionUsages).toEqual({ s1: usage })
  })

  it('does nothing when api returns null/undefined', async () => {
    getSession.mockResolvedValue(null)
    await useUsageStore.getState().fetchSessionUsages(['s1'])
    expect(useUsageStore.getState().sessionUsages).toEqual({})
  })

  it('loads several at once and never replaces a newer pushed reading', async () => {
    const pushed: any = { sessionId: 's1', updatedAt: 20 }
    useUsageStore.setState({ sessionUsages: { s1: pushed } })
    getSession.mockImplementation(async (id: string) => ({ sessionId: id, updatedAt: 10 }))
    await useUsageStore.getState().fetchSessionUsages(['s1', 's2'])
    expect(useUsageStore.getState().sessionUsages).toEqual({ s1: pushed, s2: { sessionId: 's2', updatedAt: 10 } })
  })

  it('surfaces errors via toast', async () => {
    getSession.mockRejectedValue(new Error('nope'))
    await useUsageStore.getState().fetchSessionUsages(['s1'])
    expect(useToastStore.getState().toasts[0]).toMatchObject({ type: 'error', message: 'nope' })
  })
})

describe('usageStore.fetchStats', () => {
  it('passes the active project account configDir', async () => {
    useProjectStore.setState({
      projects: [{ id: 'p1', name: 'A', repoPath: '/a', claudeAccountId: 'acc-1' } as any],
      activeProjectId: 'p1',
      claudeAccounts: [{ id: 'acc-1', label: 'Personal', configDir: '/cfg' } as any],
    } as any)
    getStats.mockResolvedValue({ daily: [] })
    await useUsageStore.getState().fetchStats()
    expect(getStats).toHaveBeenCalledWith('/cfg')
    expect(useUsageStore.getState().stats).toEqual({ daily: [] })
  })

  it('passes undefined configDir when no active project has an account', async () => {
    getStats.mockResolvedValue({ daily: [] })
    await useUsageStore.getState().fetchStats()
    expect(getStats).toHaveBeenCalledWith(undefined)
  })

  it('shows an error toast when stats fail', async () => {
    getStats.mockRejectedValue(new Error('oops'))
    await useUsageStore.getState().fetchStats()
    expect(useToastStore.getState().toasts[0]).toMatchObject({ type: 'error', message: 'oops' })
  })
})

const plan = (usedPercentage: number): any => ({
  subscriptionType: 'max',
  available: true,
  limits: [{ id: 'model:fable', label: 'Fable', scope: 'model', usedPercentage, resetsAt: null }],
  extraUsage: null,
  fetchedAt: 1,
})

function activateAccount(id: string, configDir: string) {
  useProjectStore.setState({
    projects: [{ id: `p-${id}`, name: id, repoPath: `/${id}`, claudeAccountId: id } as any],
    activeProjectId: `p-${id}`,
    claudeAccounts: [{ id, label: id, configDir } as any],
  } as any)
  useSessionStore.setState({ currentProjectId: `p-${id}` })
}

describe('usageStore.fetchPlanUsage', () => {
  it('stores the answer for the active account and passes force through', async () => {
    activateAccount('work', '/work-cfg')
    getPlan.mockResolvedValue(plan(71))
    const pending = useUsageStore.getState().fetchPlanUsage({ force: true })
    expect(useUsageStore.getState().planUsageLoading).toBe(true)
    await pending
    expect(getPlan).toHaveBeenCalledWith('/work-cfg', { force: true })
    expect(useUsageStore.getState().planUsage).toEqual(plan(71))
    expect(useUsageStore.getState().planUsageLoading).toBe(false)
  })

  it('keeps the previous answer when the CLI has none', async () => {
    getPlan.mockResolvedValueOnce(plan(71)).mockResolvedValueOnce(null)
    await useUsageStore.getState().fetchPlanUsage()
    await useUsageStore.getState().fetchPlanUsage()
    expect(getPlan).toHaveBeenLastCalledWith(undefined, { force: undefined })
    expect(useUsageStore.getState().planUsage).toEqual(plan(71))
  })

  it('ignores a late answer for an account that is no longer active', async () => {
    const answer: Record<string, (v: any) => void> = {}
    getPlan.mockImplementation((dir: string) => new Promise((r) => { answer[dir] = r }))
    activateAccount('a', '/a-cfg')
    const first = useUsageStore.getState().fetchPlanUsage()
    activateAccount('b', '/b-cfg')
    const second = useUsageStore.getState().fetchPlanUsage()

    answer['/a-cfg'](plan(10))
    await first
    expect(useUsageStore.getState().planUsage).toBeNull()
    expect(useUsageStore.getState().planUsageLoading).toBe(true)

    answer['/b-cfg'](plan(20))
    await second
    expect(useUsageStore.getState().planUsage).toEqual(plan(20))
    expect(useUsageStore.getState().planUsageLoading).toBe(false)
  })

  it("clears the previous account's limits as soon as the account changes", async () => {
    activateAccount('a', '/a-cfg')
    getPlan.mockResolvedValueOnce(plan(10)).mockResolvedValueOnce(null)
    await useUsageStore.getState().fetchPlanUsage()
    activateAccount('b', '/b-cfg')
    await useUsageStore.getState().fetchPlanUsage()
    expect(useUsageStore.getState().planUsage).toBeNull()
  })

  it('keeps the previous answer when the call rejects, and toasts only if the person asked', async () => {
    getPlan.mockResolvedValueOnce(plan(10)).mockRejectedValue(new Error('offline'))
    await useUsageStore.getState().fetchPlanUsage()
    await useUsageStore.getState().fetchPlanUsage()
    expect(useToastStore.getState().toasts).toEqual([])
    await useUsageStore.getState().fetchPlanUsage({ force: true })
    expect(useUsageStore.getState().planUsage).toEqual(plan(10))
    expect(useUsageStore.getState().planUsageLoading).toBe(false)
    expect(useToastStore.getState().toasts[0]).toMatchObject({ type: 'error', message: 'offline' })
  })
})

describe('usageStore.fetchPlanUsage forced', () => {
  it('says so when Claude Code has no answer', async () => {
    getPlan.mockResolvedValue(null)
    await useUsageStore.getState().fetchPlanUsage({ force: true })
    expect(useToastStore.getState().toasts[0].message).toMatch(/could not report/)
  })
})

describe('usageStore loading and account resolution', () => {
  it('fetchStats flips statsLoading on while the request is in flight', async () => {
    let resolve: (v: any) => void = () => {}
    getStats.mockImplementationOnce(() => new Promise((r) => { resolve = r }))
    const promise = useUsageStore.getState().fetchStats()
    resolve({ dailyActivity: [], totalSessions: 0, totalMessages: 0 })
    await promise
  })

  it('fetchStats failure keeps the previously fetched stats', async () => {
    const prior: any = { dailyActivity: [], totalSessions: 5, totalMessages: 50 }
    useUsageStore.setState({ stats: prior })
    getStats.mockRejectedValue(new Error('parse error'))
    await useUsageStore.getState().fetchStats()
    expect(useUsageStore.getState().stats).toEqual(prior)
  })

  it('a later fetchStats result replaces the earlier snapshot', async () => {
    getStats
      .mockResolvedValueOnce({ dailyActivity: [], totalSessions: 1, totalMessages: 1 })
      .mockResolvedValueOnce({ dailyActivity: [], totalSessions: 2, totalMessages: 9 })
    await useUsageStore.getState().fetchStats()
    await useUsageStore.getState().fetchStats()
    expect(useUsageStore.getState().stats).toEqual({
      dailyActivity: [],
      totalSessions: 2,
      totalMessages: 9,
    })
  })

  it('resolves no configDir when the referenced account record is missing', async () => {
    useProjectStore.setState({
      projects: [{ id: 'p1', name: 'A', repoPath: '/a', claudeAccountId: 'acc-deleted' } as any],
      activeProjectId: 'p1',
      claudeAccounts: [],
    } as any)
    getStats.mockResolvedValue({ dailyActivity: [], totalSessions: 0, totalMessages: 0 })
    await useUsageStore.getState().fetchStats()
    expect(getStats).toHaveBeenCalledWith(undefined)
  })

  it('resolves no configDir when activeProjectId matches no project', async () => {
    useProjectStore.setState({
      projects: [{ id: 'p1', name: 'A', repoPath: '/a', claudeAccountId: 'acc-1' } as any],
      activeProjectId: 'p-gone',
      claudeAccounts: [{ id: 'acc-1', label: 'Work', configDir: '/work-cfg' } as any],
    } as any)
    getStats.mockResolvedValue({ dailyActivity: [], totalSessions: 0, totalMessages: 0 })
    await useUsageStore.getState().fetchStats()
    expect(getStats).toHaveBeenCalledWith(undefined)
  })
})

describe('usageStore session usage isolation', () => {
  it('fetchSessionUsages preserves usage entries for other sessions', async () => {
    const existing: any = { sessionId: 'other', cost: { totalCostUsd: 1 } }
    useUsageStore.setState({ sessionUsages: { other: existing } })
    const fetched: any = { sessionId: 's1', cost: { totalCostUsd: 2 } }
    getSession.mockResolvedValue(fetched)
    await useUsageStore.getState().fetchSessionUsages(['s1'])
    expect(useUsageStore.getState().sessionUsages).toEqual({ other: existing, s1: fetched })
  })

  it('fetchSessionUsages stringifies non-Error rejections for the toast', async () => {
    getSession.mockRejectedValue('socket closed')
    await useUsageStore.getState().fetchSessionUsages(['s1'])
    expect(useToastStore.getState().toasts[0]).toMatchObject({
      type: 'error',
      message: 'socket closed',
    })
  })

  it('updateSessionUsage leaves stats and plan usage untouched', () => {
    const stats: any = { dailyActivity: [], totalSessions: 1, totalMessages: 2 }
    const planUsage = plan(5)
    useUsageStore.setState({ stats, planUsage })
    useUsageStore.getState().updateSessionUsage({ sessionId: 's1' } as any)
    expect(useUsageStore.getState().stats).toEqual(stats)
    expect(useUsageStore.getState().planUsage).toEqual(planUsage)
  })
})

describe('usageStore.fetchTokenUsage', () => {
  const report = (label: string): any => ({ root: { id: label, label }, lifetime: {}, generatedAt: 1 })
  const store = () => useUsageStore.getState()
  /** Leaves each request open until its answer is given, by call index. */
  const holdAnswers = () => {
    const answers: { resolve: (v: any) => void; reject: (e: Error) => void }[] = []
    getTokens.mockImplementation(() => new Promise((resolve, reject) => answers.push({ resolve, reject })))
    return answers
  }

  it("asks about the active project's own sessions, their conversations and the range", async () => {
    activateAccount('a', '/a-cfg')
    useSessionStore.setState({
      sessions: [
        {
          id: 's1',
          name: 'One',
          worktreePath: '/wt',
          projectId: 'p-a',
          cloud: { sessionId: 'session_1', url: '' },
          visualAgents: {
            agent: { claudeSessionId: 'c1', model: 'm' },
            'agent:2': { claudeSessionId: 'c2', model: 'm' },
          },
        },
        { id: 'other', name: 'Other', worktreePath: '/o', projectId: 'p-b' },
      ] as any,
    })
    getTokens.mockResolvedValue(report('a'))
    await store().fetchTokenUsage()
    const [request] = getTokens.mock.calls[0]
    expect(request).toMatchObject({ projectId: 'p-a', projectName: 'a', repoPath: '/a', configDir: '/a-cfg' })
    expect(request.sessions).toEqual([
      expect.objectContaining({
        id: 's1',
        cloudSessionId: 'session_1',
        conversations: [
          { claudeSessionId: 'c1', label: 'Agent' },
          { claudeSessionId: 'c2', label: 'Agent 2' },
        ],
      }),
    ])
    expect(request.since).toBeLessThan(Date.now())
    expect(store()).toMatchObject({ tokenUsage: report('a'), tokenUsageRange: '7d', tokenUsageLoading: false })

    store().setTokenRange('all')
    await store().fetchTokenUsage()
    expect(getTokens.mock.calls[1][0].since).toBeUndefined()
  })

  it('asks nothing without a project', async () => {
    await store().fetchTokenUsage()
    expect(getTokens).not.toHaveBeenCalled()
    expect(store().tokenUsageLoading).toBe(false)
  })

  it("waits for a project's sessions rather than asking without them", async () => {
    activateAccount('a', '/a-cfg')
    useSessionStore.setState({ currentProjectId: 'p-before' })
    await store().fetchTokenUsage()
    expect(getTokens).not.toHaveBeenCalled()
    expect(store().tokenUsageLoading).toBe(true)
  })

  it('drops answers for another account, another range, and ones overtaken by a newer answer', async () => {
    const answers = holdAnswers()
    activateAccount('a', '/a-cfg')
    const pending = [store().fetchTokenUsage()]
    activateAccount('b', '/b-cfg')
    pending.push(store().fetchTokenUsage())
    store().setTokenRange('30d')
    pending.push(store().fetchTokenUsage(), store().fetchTokenUsage())

    answers[0].resolve(report('other account'))
    answers[1].resolve(report('other range'))
    await Promise.all(pending.slice(0, 2))
    expect(store()).toMatchObject({ tokenUsage: null, tokenUsageLoading: true })

    answers[3].resolve(report('newest'))
    await pending[3]
    answers[2].resolve(report('overtaken'))
    await pending[2]
    expect(store()).toMatchObject({ tokenUsage: report('newest'), tokenUsageLoading: false })
  })

  it('keeps the old figures while it loads, but not across projects', async () => {
    const answers = holdAnswers()
    activateAccount('a', '/a-cfg')
    const first = store().fetchTokenUsage()
    answers[0].resolve(report('a'))
    await first
    void store().fetchTokenUsage()
    expect(store().tokenUsage).toEqual(report('a'))
    activateAccount('b', '/b-cfg')
    void store().fetchTokenUsage()
    expect(store().tokenUsage).toBeNull()
  })

  it('fails quietly unless asked, and never leaves one range under the name of another', async () => {
    activateAccount('a', '/a-cfg')
    getTokens.mockResolvedValueOnce(report('a')).mockRejectedValue(new Error('unreadable'))
    await store().fetchTokenUsage()
    await store().fetchTokenUsage()
    expect(useToastStore.getState().toasts).toEqual([])
    expect(store().tokenUsage).toEqual(report('a'))
    await store().fetchTokenUsage({ force: true })
    expect(useToastStore.getState().toasts[0]).toMatchObject({ type: 'error', message: 'unreadable' })
    store().setTokenRange('all')
    await store().fetchTokenUsage()
    expect(store().tokenUsage).toBeNull()
  })
})
