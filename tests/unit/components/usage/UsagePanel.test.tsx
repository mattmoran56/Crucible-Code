import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { UsagePanel } from '../../../../src/renderer/components/usage/UsagePanel'
import { lastSevenDays } from '../../../../src/renderer/components/usage/WeekActivity'
import { useUsageStore } from '../../../../src/renderer/stores/usageStore'
import { useSessionStore } from '../../../../src/renderer/stores/sessionStore'
import { useProjectStore } from '../../../../src/renderer/stores/projectStore'
import { makeReport, model } from './tokenUsageFixtures'
import type { PlanUsage, SessionUsage } from '../../../../src/shared/types'

const NOW_SEC = Math.floor(Date.now() / 1000)

function makeUsage(overrides: Partial<SessionUsage> = {}, cost: Partial<SessionUsage['cost']> = {}): SessionUsage {
  return {
    sessionId: 's1',
    cost: {
      totalCostUsd: 1.23456,
      totalDurationMs: 65 * 60_000,
      totalApiDurationMs: 0,
      totalLinesAdded: 10,
      totalLinesRemoved: 2,
      ...cost,
    },
    updatedAt: Date.now(),
    ...overrides,
  }
}

const limit = (label: string, usedPercentage: number, resetsAt: number | null = NOW_SEC + 3690): PlanUsage['limits'][number] => ({
  id: label === 'Session (5h)' ? 'session' : `model:${label.toLowerCase()}`,
  label,
  scope: label === 'Session (5h)' ? 'session' : 'model',
  usedPercentage,
  resetsAt,
})

const makePlan = (overrides: Partial<PlanUsage> = {}): PlanUsage => ({
  subscriptionType: 'max',
  available: true,
  limits: [limit('Session (5h)', 42.4), limit('Fable', 71), limit('Opus', 90)],
  extraUsage: null,
  fetchedAt: Date.now() - 2 * 60_000 - 5000,
  ...overrides,
})

const isoDaysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10)
const day = (days: number, messageCount: number, sessionCount = 1, toolCallCount = 1) => ({
  date: isoDaysAgo(days),
  messageCount,
  sessionCount,
  toolCallCount,
})

const fetchStats = vi.fn()
const fetchPlanUsage = vi.fn()
const fetchTokenUsage = vi.fn()
const setActiveSession = vi.fn()
const onClose = vi.fn()

const show = () => render(<UsagePanel onClose={onClose} />)
const row = (name: string) => screen.getByText(name, { exact: true }).closest('li')!

beforeEach(() => {
  vi.clearAllMocks()
  useUsageStore.setState({
    sessionUsages: {},
    stats: null,
    planUsage: null,
    planUsageLoading: false,
    fetchStats,
    fetchPlanUsage,
    fetchTokenUsage,
    tokenUsage: null,
    tokenUsageRange: null,
    tokenUsageLoading: false,
    tokenRange: '7d',
  })
  useSessionStore.setState({
    activeSessionId: null,
    setActiveSession,
    sessions: Array.from({ length: 7 }, (_, i) => ({ id: `s${i + 1}`, name: `Session ${i + 1}` })) as any,
  })
  useProjectStore.setState({
    projects: [{ id: 'p1', name: 'P', repoPath: '/repo' }] as any,
    activeProjectId: 'p1',
    claudeAccounts: [],
  })
})

describe('UsagePanel header', () => {
  it('loads on open, and refresh asks the CLI again', async () => {
    show()
    expect(fetchStats).toHaveBeenCalledTimes(1)
    expect(fetchPlanUsage).toHaveBeenCalledWith()
    await userEvent.click(screen.getByRole('button', { name: 'Refresh usage' }))
    expect(fetchPlanUsage).toHaveBeenLastCalledWith({ force: true })
    expect(fetchTokenUsage.mock.calls).toEqual([[], [{ force: true }]])
    expect(fetchStats).toHaveBeenCalledTimes(2)
  })

  it('names the plan, and the account only when the project has its own', () => {
    useUsageStore.setState({ planUsage: makePlan() })
    const { unmount } = show()
    expect(screen.getByText('Max')).toBeInTheDocument()
    unmount()

    useProjectStore.setState({
      projects: [{ id: 'p1', name: 'P', repoPath: '/repo', claudeAccountId: 'a1' }] as any,
      claudeAccounts: [{ id: 'a1', label: 'Work', configDir: '/cfg' }],
    })
    show()
    expect(screen.getByText('Max · Work')).toBeInTheDocument()
  })

  it('closes', async () => {
    show()
    await userEvent.click(screen.getByRole('button', { name: 'Close panel' }))
    expect(onClose).toHaveBeenCalled()
  })
})

describe('UsagePanel limits', () => {
  it('shows every limit with its percentage, meter, tone and reset', () => {
    useUsageStore.setState({ planUsage: makePlan() })
    show()
    expect(row('Session (5h)')).toHaveTextContent('Resets in 1h 1m')
    expect(row('Session (5h)')).toHaveTextContent('42%')
    expect(screen.getByRole('meter', { name: 'Fable used' })).toHaveAttribute('aria-valuenow', '71')
    expect(within(row('Fable')).getByText('71%')).toHaveClass('text-warning')
    expect(within(row('Opus')).getByText('90%')).toHaveClass('text-danger')
    expect(screen.getByText('Updated 2m ago')).toBeInTheDocument()
  })

  it('does not report a window that has already reset as used', () => {
    useUsageStore.setState({ planUsage: makePlan({ limits: [limit('Fable', 97, NOW_SEC - 10)] }) })
    show()
    expect(row('Fable')).toHaveTextContent('Fable0%')
  })

  it('clamps a reading above 100', () => {
    useUsageStore.setState({ planUsage: makePlan({ limits: [limit('Fable', 250)] }) })
    show()
    expect(screen.getByText('100%')).toBeInTheDocument()
  })

  it('shows extra usage only when it is switched on', () => {
    const extraUsage = { enabled: true, usedAmount: 12.4, limitAmount: 50, currency: 'USD', usedPercentage: 24.8 }
    useUsageStore.setState({ planUsage: makePlan({ extraUsage }) })
    const { unmount } = show()
    expect(row('Extra usage')).toHaveTextContent('$12.40 of $50.00')
    unmount()

    useUsageStore.setState({ planUsage: makePlan({ extraUsage: { ...extraUsage, enabled: false } }) })
    show()
    expect(screen.queryByText('Extra usage')).not.toBeInTheDocument()
  })

  it('leaves out the cap when extra usage has none', () => {
    const extraUsage = { enabled: true, usedAmount: 3, limitAmount: null, currency: 'USD', usedPercentage: null }
    useUsageStore.setState({ planUsage: makePlan({ extraUsage }) })
    show()
    expect(row('Extra usage')).toHaveTextContent('$3.00 spent')
    expect(screen.queryByRole('meter', { name: 'Extra usage used' })).not.toBeInTheDocument()
  })

  it('says why when there is nothing to show', () => {
    const { unmount } = show()
    expect(screen.getByText('Limits not known yet')).toBeInTheDocument()
    unmount()

    useUsageStore.setState({ planUsage: makePlan({ subscriptionType: null, available: false, limits: [] }) })
    show()
    expect(screen.getByText('No plan limits')).toBeInTheDocument()
    expect(screen.getByText(/API key or is signed out/)).toBeInTheDocument()
  })

  it('shows progress, not an explanation, while the first answer loads', () => {
    useUsageStore.setState({ planUsageLoading: true })
    show()
    expect(screen.getByRole('status', { name: 'Loading plan limits' })).toBeInTheDocument()
    expect(screen.queryByText('Limits not known yet')).not.toBeInTheDocument()
  })
})

describe('UsagePanel spend', () => {
  it('shows the active session: cost, time and lines', () => {
    useSessionStore.setState({ activeSessionId: 's1' })
    useUsageStore.setState({ sessionUsages: { s1: makeUsage() } })
    show()
    const section = within(screen.getByRole('region', { name: 'This session' }))
    expect(section.getByText('$1.23')).toBeInTheDocument()
    expect(section.getByText('1h 5m')).toBeInTheDocument()
    expect(section.getByText('+10')).toBeInTheDocument()
    expect(section.getByText('-2')).toBeInTheDocument()
  })

  it('leaves lines out for agent tabs, which do not report them', () => {
    useSessionStore.setState({ activeSessionId: 's1' })
    useUsageStore.setState({ sessionUsages: { s1: makeUsage({ source: 'stream' }) } })
    show()
    expect(screen.queryByText('Lines')).not.toBeInTheDocument()
  })

  it('hides the session block when the active session has reported nothing', () => {
    useSessionStore.setState({ activeSessionId: 's2' })
    useUsageStore.setState({ sessionUsages: { s1: makeUsage() } })
    show()
    expect(screen.queryByRole('region', { name: 'This session' })).not.toBeInTheDocument()
  })

  it('prefers the estimate from the transcripts, and shows it even when that is all there is', () => {
    const lifetime = { s1: [model('claude-opus-5-6', 4_200_000, 3.5)], s2: [model('claude-opus-5-6', 900, 0.001)] }
    useSessionStore.setState({ activeSessionId: 's1' })
    useUsageStore.setState({ sessionUsages: { s1: makeUsage() }, tokenUsage: makeReport(lifetime) })
    const { unmount } = show()
    let section = within(screen.getByRole('region', { name: 'This session' }))
    expect(section.getByText('$3.50')).toBeInTheDocument()
    expect(section.getByText('4.2M')).toBeInTheDocument()
    expect(section.queryByText('$1.23')).not.toBeInTheDocument()
    expect(section.getByText('1h 5m')).toBeInTheDocument()
    unmount()

    useSessionStore.setState({ activeSessionId: 's2' })
    show()
    section = within(screen.getByRole('region', { name: 'This session' }))
    expect(section.getByText('<$0.01')).toBeInTheDocument()
    expect(section.queryByText('Time')).not.toBeInTheDocument()
  })
})

describe('UsagePanel keeps token usage current', () => {
  afterEach(() => vi.useRealTimers())

  it('reads again on a range or session change, then every 30s until closed', () => {
    vi.useFakeTimers()
    const { unmount } = show()
    expect(fetchTokenUsage).toHaveBeenCalledTimes(1)

    act(() => useUsageStore.setState({ tokenRange: 'all' }))
    expect(fetchTokenUsage).toHaveBeenCalledTimes(2)
    act(() => useSessionStore.setState({ sessions: [{ id: 's9', name: 'New', projectId: 'p1' }] as any }))
    expect(fetchTokenUsage).toHaveBeenCalledTimes(3)

    // Cloud sessions and terminals never announce what they use.
    act(() => void vi.advanceTimersByTime(60_000))
    expect(fetchTokenUsage).toHaveBeenCalledTimes(5)

    unmount()
    vi.advanceTimersByTime(300_000)
    expect(fetchTokenUsage).toHaveBeenCalledTimes(5)
  })
})

describe('UsagePanel week', () => {
  const setDays = (dailyActivity: ReturnType<typeof day>[]) =>
    useUsageStore.setState({ stats: { dailyActivity, totalSessions: 0, totalMessages: 0 } })

  it('covers exactly seven days, with quiet days filled in', () => {
    const week = lastSevenDays([day(7, 999), day(6, 3), day(0, 5)], Date.now())
    expect(week.map((d) => d.messageCount)).toEqual([3, 0, 0, 0, 0, 0, 5])
  })

  it('totals the week in one line and names each day in the chart', () => {
    setDays([day(1, 1100, 2, 30), day(3, 50, 1, 20), day(30, 9999, 99, 999)])
    show()
    expect(screen.getByText('1,150 messages · 3 sessions · 50 tool calls')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: /1,100 messages/ })).toBeInTheDocument()
  })

  it('is hidden when there was no activity', () => {
    setDays([day(30, 9999)])
    show()
    expect(screen.queryByText('Last 7 days')).not.toBeInTheDocument()
  })
})
