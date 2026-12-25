import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ReviewLoopPanel } from '../../../../src/renderer/components/review-loop/ReviewLoopPanel'
import { useReviewLoopStore } from '../../../../src/renderer/stores/reviewLoopStore'
import { useSessionStore } from '../../../../src/renderer/stores/sessionStore'
import { useProjectStore } from '../../../../src/renderer/stores/projectStore'
import { usePRStore } from '../../../../src/renderer/stores/prStore'
import { DEFAULT_REVIEW_LOOP_CONFIG, type ReviewLoopRound, type ReviewLoopState } from '../../../../src/shared/types'

// Render the live terminal as a lightweight stub so we don't pull in xterm /
// window.api.terminal — we only care that a column binds to its terminal id.
vi.mock('../../../../src/renderer/components/terminal/TerminalView', () => ({
  TerminalView: ({ terminalId }: { terminalId: string }) => (
    <div data-testid="terminal-view">{terminalId}</div>
  ),
}))

const round = (index: number, slots: ReviewLoopRound['phaseSlots']): ReviewLoopRound => ({
  index,
  startedAt: '2026-04-30T13:00:00Z',
  phase: 'idle',
  phaseSlots: slots,
  rawIssues: [],
  triaged: [],
  log: [],
})

const state = (over: Partial<ReviewLoopState> = {}): ReviewLoopState => ({
  sessionId: 's1',
  branch: 'feat/x',
  baseBranch: 'main',
  worktreePath: '/wt',
  variant: 'lite',
  status: 'running',
  currentPhase: 'triage',
  iteration: 2,
  skippedIssues: [],
  rounds: [
    round(1, [
      { phase: 'review', status: 'completed', terminalId: 't-r1-review', tabId: 'review-loop:r1:review' },
      { phase: 'triage', status: 'completed', terminalId: 't-r1-triage', tabId: 'review-loop:r1:triage' },
      { phase: 'fix', status: 'completed', terminalId: 't-r1-fix', tabId: 'review-loop:r1:fix' },
    ]),
    round(2, [
      { phase: 'review', status: 'completed', terminalId: 't-r2-review', tabId: 'review-loop:r2:review' },
      { phase: 'triage', status: 'running', terminalId: 't-r2-triage', tabId: 'review-loop:r2:triage' },
      { phase: 'fix', status: 'pending' },
    ]),
  ],
  ...over,
})

beforeEach(() => {
  ;(window as any).api = {
    reviewLoop: { getState: vi.fn(async () => null) }, // refreshState keeps the seeded state
  }
  useReviewLoopStore.setState({
    settings: { workspace: { ...DEFAULT_REVIEW_LOOP_CONFIG }, projectOverrides: {} },
    states: { s1: state() },
  })
  useSessionStore.setState({
    activeSessionId: 's1',
    sessions: [
      { id: 's1', name: 'sess', branchName: 'feat/x', worktreePath: '/wt', baseBranch: 'main' } as any,
    ],
  } as any)
  useProjectStore.setState({
    activeProjectId: 'p1',
    projects: [{ id: 'p1', name: 'Proj', repoPath: '/repo' } as any],
  } as any)
  usePRStore.setState({ pullRequests: [] } as any)
})

const phase = (name: string) => screen.getByRole('region', { name })
const issue = (id: string) => ({ id, title: id, description: '' })
const ruled = (id: string, decision: 'fix' | 'defer') => ({
  ...issue(id),
  introducedInPR: true,
  decision,
  justification: '',
})

describe('ReviewLoopPanel', () => {
  it('opens only the active round, with its three phases', () => {
    render(<ReviewLoopPanel />)
    expect(screen.getByRole('button', { name: /^Round 2/ })).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByRole('button', { name: /^Round 1/ })).toHaveAttribute('aria-expanded', 'false')
    expect(phase('Review')).toHaveTextContent('Done')
    expect(phase('Triage')).toHaveTextContent('Running')
    expect(phase('Implementation')).toHaveTextContent('Waiting to start')
  })

  it('binds each spawned phase to its terminal, and brings back a finished round on demand', async () => {
    render(<ReviewLoopPanel />)
    const terminals = () => screen.queryAllByTestId('terminal-view').map((n) => n.textContent)
    expect(terminals()).toEqual(['t-r2-review', 't-r2-triage'])
    await userEvent.click(screen.getByRole('button', { name: /^Round 1/ }))
    expect(terminals()).toEqual(['t-r2-review', 't-r2-triage', 't-r1-review', 't-r1-triage', 't-r1-fix'])
  })

  it('sums the run up in one line while it runs, and cancels it', async () => {
    const cancel = vi.fn()
    useReviewLoopStore.setState({
      cancel,
      states: {
        s1: state({
          variant: 'pro',
          startedAt: new Date(Date.now() - 4 * 60_000 - 5000).toISOString(),
          rounds: [
            {
              ...round(1, [{ phase: 'fix', status: 'completed' }]),
              rawIssues: [issue('a'), issue('b'), issue('c')],
              triaged: [ruled('a', 'fix'), ruled('b', 'fix'), ruled('c', 'defer')],
            },
            // Decided but not fixed yet, so not counted as fixed.
            { ...round(2, [{ phase: 'fix', status: 'running' }]), rawIssues: [issue('d')], triaged: [ruled('d', 'fix')] },
          ],
        }),
      },
    })
    render(<ReviewLoopPanel />)
    expect(screen.getByText('Triaging')).toBeInTheDocument()
    expect(screen.getByText('Round 2 of 5 · 4m · 4 found, 2 fixed, 1 skipped')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(cancel).toHaveBeenCalledWith('s1')
  })

  it('collapses every round once finished, and offers another run', () => {
    useReviewLoopStore.setState({
      states: {
        s1: state({
          status: 'completed',
          stopReason: 'converged',
          currentPhase: 'idle',
          startedAt: '2026-04-30T13:00:00Z',
          endedAt: '2026-04-30T13:12:00Z',
        }),
      },
    })
    render(<ReviewLoopPanel />)
    expect(screen.getByText('Nothing left to fix')).toBeInTheDocument()
    expect(screen.getByText('2 rounds · 12m')).toBeInTheDocument()
    expect(screen.queryByTestId('terminal-view')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Start again' })).toBeInTheDocument()
  })

  it('offers no start while the loop is off for the project', () => {
    useReviewLoopStore.setState({
      states: {},
      settings: { workspace: { ...DEFAULT_REVIEW_LOOP_CONFIG, enabled: false }, projectOverrides: {} },
    })
    render(<ReviewLoopPanel />)
    expect(screen.getByText('The review loop is off for this project')).toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('explains the loop briefly before the first run', () => {
    useReviewLoopStore.setState({ states: {} })
    render(<ReviewLoopPanel />)
    expect(screen.getByRole('button', { name: 'Start review loop' })).toBeInTheDocument()
    expect(screen.getByText(/2 rounds in a row change nothing, or after 5 rounds/)).toBeInTheDocument()
  })

  it('renders a streamed transcript (no xterm) for a headless phase', () => {
    useReviewLoopStore.setState({
      states: {
        s1: state({
          rounds: [
            round(1, [
              {
                phase: 'review',
                status: 'running',
                tabId: 'review-loop:r1:review',
                transcript: ['▶ session started', '🔧 Read src/a.ts'],
              },
              { phase: 'triage', status: 'pending' },
              { phase: 'fix', status: 'pending' },
            ]),
          ],
        }),
      },
    })
    render(<ReviewLoopPanel />)
    // The transcript renders as plain text, not a bound terminal view.
    expect(screen.getByText(/🔧 Read src\/a\.ts/)).toBeInTheDocument()
    expect(screen.queryByTestId('terminal-view')).not.toBeInTheDocument()
  })
})
