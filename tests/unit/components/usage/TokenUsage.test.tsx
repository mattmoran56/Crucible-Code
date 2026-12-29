import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { TokenUsage } from '../../../../src/renderer/components/usage/TokenUsage'
import { useUsageStore } from '../../../../src/renderer/stores/usageStore'
import { useSessionStore } from '../../../../src/renderer/stores/sessionStore'
import { useProjectStore } from '../../../../src/renderer/stores/projectStore'
import type { TokenUsageNode } from '../../../../src/shared/types'
import { makeReport, model, node } from './tokenUsageFixtures'

const OPUS = 'claude-opus-5-6'
const setActiveSession = vi.fn()

const deep = node('subagent', 'x2', [model('mystery', 500, null)])
const helper = node('subagent', 'x1', [model('claude-haiku-5-5', 2000, 0.004)], [deep], { detail: 'Explore' })
const agent = node('agent', 'a1', [model(OPUS, 3000, 2, true)], [helper])
const first = node('session', 's1', [], [agent])
const second = node('session', 's2', [], [node('agent', 'a2', [model(OPUS, 1000, 1)])])

const load = (children: TokenUsageNode[]) => useUsageStore.setState({ tokenUsage: makeReport({}, children) })
const row = (name: RegExp) => screen.getByRole('button', { name })
const list = (name: string) => within(screen.getByRole('list', { name }))
const rows = (name: string) => list(name).getAllByRole('listitem').map((li) => li.textContent)
const crumb = (name: string) => within(screen.getByRole('navigation')).getByRole('button', { name })
const open = async (...names: RegExp[]) => {
  for (const name of names) await userEvent.click(row(name))
}

beforeEach(() => {
  vi.clearAllMocks()
  useUsageStore.setState({ tokenUsageRange: '7d', tokenRange: '7d', tokenUsageLoading: false })
  useSessionStore.setState({
    activeSessionId: 's2',
    setActiveSession,
    sessions: [{ id: 's1' }, { id: 's2' }] as any,
  })
  useProjectStore.setState({ projects: [{ id: 'p1', name: 'P', repoPath: '/repo' }] as any, activeProjectId: 'p1' })
  load([first, second])
})

describe('TokenUsage', () => {
  it('shows the project: total, sessions, models and kinds, with the active session marked', () => {
    render(<TokenUsage />)
    expect(screen.getAllByText('$3.00')[0]).toBeInTheDocument()
    expect(screen.getByText(/isn't your bill/)).toBeInTheDocument()
    expect(rows('Sessions')).toEqual(['session s15.5k tokens, $2.00', 'session s21.0k tokens, $1.00'])
    expect(rows('By model')).toContain('Opus 5.6 fast3.0k tokens, $2.00')
    expect(rows('By type')).toEqual(['Output6.5k tokens, $3.00'])
    expect(row(/session s2/)).toHaveAttribute('aria-current', 'true')
    expect(row(/session s1/)).not.toHaveAttribute('aria-current')
  })

  it('drills down with a row for own work, and focuses the level it opens', async () => {
    render(<TokenUsage />)
    await open(/session s1/, /agent a1/)
    expect(screen.getByRole('heading', { name: 'agent a1' })).toHaveFocus()
    expect(rows('Sub-agents')).toEqual(['Main agent3.0k tokens, $2.00', 'subagent x1Explore2.5k tokens, <$0.01'])
    expect(list('Sub-agents').getAllByRole('button')).toHaveLength(1)
    await open(/subagent x1/)
    expect(rows('Sub-agents')[0]).toMatch(/^This agent/)
  })

  it('goes back to any level above, by keyboard, onto the row it came from', async () => {
    render(<TokenUsage />)
    await open(/session s1/, /agent a1/, /subagent x1/)
    crumb('agent a1').focus()
    await userEvent.keyboard('{Enter}')
    expect(row(/subagent x1/)).toHaveFocus()
    await userEvent.click(crumb('project p1'))
    expect(row(/session s1/)).toHaveFocus()
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument()
  })

  it('never prices what has no known price', async () => {
    render(<TokenUsage />)
    expect(screen.getByText('Cost excludes tokens with no known price.')).toBeInTheDocument()
    await open(/session s1/, /agent a1/, /subagent x1/, /subagent x2/)
    expect(screen.getByText('No known price for these tokens.')).toBeInTheDocument()
    expect(rows('By model')).toEqual(['Mystery500 tokens, No price'])
    expect(screen.queryByText('$0.00')).not.toBeInTheDocument()
  })

  it('offers to open a session unless it is the active one or not a session', async () => {
    load([first, second, node('other', 'main', [model(OPUS, 10, 0.5)])])
    render(<TokenUsage />)
    await open(/session s1/)
    await userEvent.click(row(/Open session/))
    expect(setActiveSession).toHaveBeenCalledWith('s1', '/repo')
    for (const name of [/session s2/, /other main/]) {
      await userEvent.click(crumb('project p1'))
      await open(name)
      expect(screen.queryByRole('button', { name: 'Open session' })).not.toBeInTheDocument()
    }
  })

  it('falls back to the nearest level left when the one on screen goes, and stays there', async () => {
    render(<TokenUsage />)
    await open(/session s1/, /agent a1/, /subagent x1/)
    act(() => load([node('session', 's1', [], [node('agent', 'a1', [model(OPUS, 3000, 2)])])]))
    expect(screen.getByRole('heading', { name: 'agent a1' })).toBeInTheDocument()
    act(() => load([first]))
    expect(screen.getByRole('heading', { name: 'agent a1' })).toBeInTheDocument()
    act(() => load([second]))
    expect(list('Sessions').getAllByRole('button')).toHaveLength(1)
  })

  it('lists the top five until asked for all, and keeps the list open on the way back', async () => {
    load(Array.from({ length: 7 }, (_, i) => node('session', `n${i}`, [model(OPUS, 1000, 7 - i)])))
    render(<TokenUsage />)
    expect(screen.queryByText('session n5')).not.toBeInTheDocument()
    await open(/Show all 7/, /session n5/)
    await userEvent.click(crumb('project p1'))
    expect(row(/session n5/)).toHaveFocus()
  })

  it('says when usage is missing instead of showing nothing', async () => {
    load([second, node('session', 'cloud', [], [], { note: 'It ran in the cloud.' })])
    render(<TokenUsage />)
    expect(row(/session cloud/)).toHaveTextContent('Not counted')
    await open(/session cloud/)
    expect(screen.getByText('It ran in the cloud.')).toBeInTheDocument()
    expect(screen.queryByText('Est. cost')).not.toBeInTheDocument()
  })

  it('switches range, and shows that it is loading', async () => {
    render(<TokenUsage />)
    await userEvent.click(screen.getByRole('radio', { name: 'Today' }))
    expect(useUsageStore.getState().tokenRange).toBe('today')
    act(() => useUsageStore.setState({ tokenUsageLoading: true }))
    expect(screen.getByRole('status', { name: 'Loading usage' })).toBeInTheDocument()
    expect(list('Sessions').getAllByRole('button')).toHaveLength(2)
  })

  it('has a first load, an unknown and an empty state', () => {
    useUsageStore.setState({ tokenUsage: null, tokenUsageLoading: true })
    render(<TokenUsage />)
    expect(screen.getByRole('status', { name: 'Loading token usage' })).toBeInTheDocument()
    act(() => useUsageStore.setState({ tokenUsageLoading: false }))
    expect(screen.getByText('Token usage not known yet')).toBeInTheDocument()
    act(() => load([]))
    expect(screen.getByText('No tokens used in this time')).toBeInTheDocument()
    act(() => useUsageStore.setState({ tokenRange: 'all' }))
    expect(screen.getByText('No tokens used yet')).toBeInTheDocument()
  })
})
