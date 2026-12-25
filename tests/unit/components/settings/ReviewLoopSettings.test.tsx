import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ReviewLoopSettings } from '../../../../src/renderer/components/settings/ReviewLoopSettings'
import { useReviewLoopStore } from '../../../../src/renderer/stores/reviewLoopStore'
import { useToastStore } from '../../../../src/renderer/stores/toastStore'
import { DEFAULT_REVIEW_LOOP_CONFIG, type Project } from '../../../../src/shared/types'

const projectA: Project = { id: 'proj-a', name: 'Alpha', repoPath: '/repos/alpha' }

let setSettingsMock: ReturnType<typeof vi.fn>

beforeEach(() => {
  setSettingsMock = vi.fn(async () => {})
  ;(window as any).api = {
    reviewLoop: { setSettings: setSettingsMock },
  }
  useReviewLoopStore.setState({
    settings: { workspace: { ...DEFAULT_REVIEW_LOOP_CONFIG }, projectOverrides: {} },
    states: {},
  })
  useToastStore.setState({ toasts: [] })
})

function card(name: string): HTMLElement {
  return screen.getByRole('region', { name })
}

describe('ReviewLoopSettings', () => {
  it('renders the heading and intro copy', () => {
    render(<ReviewLoopSettings />)
    expect(screen.getByRole('heading', { name: 'Review loop' })).toBeInTheDocument()
    expect(screen.getByText(/Reviews a branch, triages what it finds/)).toBeInTheDocument()
  })

  it('shows On as checked when the workspace loop is enabled', () => {
    render(<ReviewLoopSettings />)
    const ws = card('Defaults')
    expect(within(ws).getByRole('switch', { name: 'Show review loop' })).toBeChecked()
  })

  it('turning the workspace loop Off updates the store and persists', async () => {
    const user = userEvent.setup()
    render(<ReviewLoopSettings />)
    await user.click(within(card('Defaults')).getByRole('switch', { name: 'Show review loop' }))
    expect(useReviewLoopStore.getState().settings.workspace.enabled).toBe(false)
    expect(setSettingsMock).toHaveBeenCalledWith(
      expect.objectContaining({
        workspace: expect.objectContaining({ enabled: false }),
      })
    )
  })

  it('switching the workspace variant to Pro persists variant pro', async () => {
    const user = userEvent.setup()
    render(<ReviewLoopSettings />)
    await user.click(within(card('Defaults')).getByRole('radio', { name: 'Pro' }))
    expect(useReviewLoopStore.getState().settings.workspace.variant).toBe('pro')
  })

  it('shows the two numeric stop-condition fields with defaults', () => {
    render(<ReviewLoopSettings />)
    const ws = card('Defaults')
    expect(within(ws).getByLabelText(/Max iterations/)).toHaveValue(5)
    expect(within(ws).getByLabelText(/Clean rounds to stop/)).toHaveValue(2)
  })

  it('number inputs carry their min/max constraints', () => {
    render(<ReviewLoopSettings />)
    const ws = card('Defaults')
    const maxIter = within(ws).getByLabelText(/Max iterations/)
    expect(maxIter).toHaveAttribute('min', '1')
    expect(maxIter).toHaveAttribute('max', '20')
    const cleanRounds = within(ws).getByLabelText(/Clean rounds to stop/)
    expect(cleanRounds).toHaveAttribute('min', '1')
    expect(cleanRounds).toHaveAttribute('max', '5')
  })

  it('changing workspace max iterations updates the store', () => {
    render(<ReviewLoopSettings />)
    const input = within(card('Defaults')).getByLabelText(/Max iterations/)
    fireEvent.change(input, { target: { value: '9' } })
    expect(useReviewLoopStore.getState().settings.workspace.maxIterations).toBe(9)
  })

  it('changing a project value stores only the delta as an override', () => {
    render(<ReviewLoopSettings project={projectA} />)
    const input = within(card('Alpha')).getByLabelText(/Max iterations/)
    fireEvent.change(input, { target: { value: '7' } })
    expect(useReviewLoopStore.getState().settings.projectOverrides['proj-a']).toEqual({
      maxIterations: 7,
    })
  })

  it('project cards inherit workspace values when no override exists', () => {
    useReviewLoopStore.setState({
      settings: {
        workspace: { ...DEFAULT_REVIEW_LOOP_CONFIG, maxIterations: 12 },
        projectOverrides: {},
      },
    })
    render(<ReviewLoopSettings project={projectA} />)
    expect(within(card('Alpha')).getByLabelText(/Max iterations/)).toHaveValue(12)
  })

  it('an overridden project card shows the merged effective config', () => {
    useReviewLoopStore.setState({
      settings: {
        workspace: { ...DEFAULT_REVIEW_LOOP_CONFIG, variant: 'lite' },
        projectOverrides: { 'proj-a': { variant: 'pro', consecutiveCleanRounds: 4 } },
      },
    })
    render(<ReviewLoopSettings project={projectA} />)
    const alpha = card('Alpha')
    expect(within(alpha).getByRole('radio', { name: 'Pro' })).toHaveAttribute('aria-checked', 'true')
    expect(within(alpha).getByLabelText(/Clean rounds to stop/)).toHaveValue(4)
    // Workspace card is unaffected by the project override.
    const ws = card('Defaults')
    expect(within(ws).getByRole('radio', { name: 'Lite' })).toHaveAttribute('aria-checked', 'true')
  })

  it('setting a project value back to the workspace value collapses the override', async () => {
    const user = userEvent.setup()
    useReviewLoopStore.setState({
      settings: {
        workspace: { ...DEFAULT_REVIEW_LOOP_CONFIG, variant: 'lite' },
        projectOverrides: { 'proj-a': { variant: 'pro' } },
      },
    })
    render(<ReviewLoopSettings project={projectA} />)
    await user.click(within(card('Alpha')).getByRole('radio', { name: 'Lite' }))
    expect(useReviewLoopStore.getState().settings.projectOverrides['proj-a']).toBeUndefined()
    expect(screen.queryByRole('button', { name: /^Reset/ })).not.toBeInTheDocument()
  })

  it('disabling the loop for one project leaves the workspace config untouched', async () => {
    const user = userEvent.setup()
    render(<ReviewLoopSettings project={projectA} />)
    await user.click(within(card('Alpha')).getByRole('switch', { name: 'Show review loop' }))
    const { settings } = useReviewLoopStore.getState()
    expect(settings.workspace.enabled).toBe(true)
    expect(settings.projectOverrides['proj-a']).toEqual({ enabled: false })
  })

  it('changing multiple project fields accumulates all deltas in the override', async () => {
    const user = userEvent.setup()
    render(<ReviewLoopSettings project={projectA} />)
    const alpha = card('Alpha')
    await user.click(within(alpha).getByRole('radio', { name: 'Pro' }))
    fireEvent.change(within(card('Alpha')).getByLabelText(/Clean rounds to stop/), {
      target: { value: '3' },
    })
    expect(useReviewLoopStore.getState().settings.projectOverrides['proj-a']).toEqual({
      variant: 'pro',
      consecutiveCleanRounds: 3,
    })
  })

  it('marks what a project inherits and resets one override at a time', async () => {
    const user = userEvent.setup()
    useReviewLoopStore.setState({
      settings: {
        workspace: { ...DEFAULT_REVIEW_LOOP_CONFIG },
        projectOverrides: { 'proj-a': { enabled: false, maxIterations: 9 } },
      },
    })
    render(<ReviewLoopSettings project={projectA} />)
    expect(within(card('Alpha')).getAllByText('Inherited')).toHaveLength(3)
    expect(within(card('Defaults')).queryByText('Inherited')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Reset max iterations to the default' }))
    expect(useReviewLoopStore.getState().settings.projectOverrides['proj-a']).toEqual({ enabled: false })
    expect(within(card('Alpha')).getAllByText('Inherited')).toHaveLength(4)
  })

  it('Reset all clears every override', async () => {
    const user = userEvent.setup()
    useReviewLoopStore.setState({
      settings: {
        workspace: { ...DEFAULT_REVIEW_LOOP_CONFIG },
        projectOverrides: { 'proj-a': { enabled: false, variant: 'pro' } },
      },
    })
    render(<ReviewLoopSettings project={projectA} />)
    await user.click(screen.getByRole('button', { name: 'Reset all' }))
    expect(useReviewLoopStore.getState().settings.projectOverrides['proj-a']).toBeUndefined()
    expect(setSettingsMock).toHaveBeenCalledWith(expect.objectContaining({ projectOverrides: {} }))
  })

  it('never stores an empty or out-of-range number', () => {
    render(<ReviewLoopSettings />)
    const input = within(card('Defaults')).getByLabelText('Max iterations')
    const stored = () => useReviewLoopStore.getState().settings.workspace.maxIterations
    fireEvent.change(input, { target: { value: '' } })
    expect(stored()).toBe(5)
    fireEvent.change(input, { target: { value: '99' } })
    expect(stored()).toBe(5)
    fireEvent.blur(input)
    expect(stored()).toBe(20)
  })

  it('describes each variant, and fixes the run mode for Efficient', async () => {
    const user = userEvent.setup()
    render(<ReviewLoopSettings />)
    expect(screen.getByRole('radio', { name: 'Pro' })).toHaveAccessibleDescription(/issue list/)
    await user.click(screen.getByRole('radio', { name: 'Efficient' }))
    expect(screen.queryByRole('radio', { name: 'Headless' })).not.toBeInTheDocument()
    expect(screen.getByText('Fixed')).toBeInTheDocument()
  })
})
