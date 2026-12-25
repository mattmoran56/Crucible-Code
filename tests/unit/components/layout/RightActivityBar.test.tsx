import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { RightActivityBar } from '../../../../src/renderer/components/layout/RightActivityBar'
import { useProjectStore } from '../../../../src/renderer/stores/projectStore'
import { useSessionStore } from '../../../../src/renderer/stores/sessionStore'
import { useUsageStore } from '../../../../src/renderer/stores/usageStore'

vi.mock('../../../../src/renderer/components/buttons/CustomButtonBar', () => ({ CustomButtonBar: () => null }))

const fetchPlanUsage = vi.fn(async () => {})
const fetchSessionUsages = vi.fn(async () => {})

const setLimit = (usedPercentage: number) =>
  useUsageStore.setState({
    planUsage: {
      subscriptionType: 'max',
      available: true,
      extraUsage: null,
      fetchedAt: Date.now(),
      limits: [{ id: 'model:fable', label: 'Fable', scope: 'model', usedPercentage, resetsAt: null }],
    },
  })

beforeEach(() => {
  vi.clearAllMocks()
  useProjectStore.setState({ projects: [{ id: 'p1', name: 'P', repoPath: '/r' }] as any, activeProjectId: 'p1' })
  useSessionStore.setState({ sessions: [{ id: 's1' }, { id: 's2' }] as any, activeSessionId: null })
  useUsageStore.setState({ planUsage: null, sessionUsages: {}, fetchPlanUsage, fetchSessionUsages })
})

const show = () => render(<RightActivityBar activePanel={null} onToggle={() => {}} />)
const usage = () => screen.getByRole('button', { name: 'Usage' })

describe('RightActivityBar', () => {
  it('stays quiet below 60% and warns with the figure above it', async () => {
    setLimit(59)
    show()
    expect(usage()).not.toHaveAccessibleDescription()
    act(() => setLimit(71))
    expect(usage()).toHaveAccessibleDescription('Fable 71% used')
    expect(usage().querySelector('.bg-warning')).not.toBeNull()
    await userEvent.hover(usage())
    expect(screen.getByRole('tooltip')).toHaveTextContent('Usage: Fable 71% used')
    act(() => setLimit(85))
    expect(usage().querySelector('.bg-danger')).not.toBeNull()
  })

  it("loads the project's sessions, and plan limits at most every five minutes", () => {
    vi.useFakeTimers()
    try {
      show()
      expect(fetchSessionUsages).toHaveBeenCalledWith(['s1', 's2'])
      expect(fetchPlanUsage).toHaveBeenCalledTimes(1)
      document.dispatchEvent(new Event('visibilitychange'))
      act(() => void vi.advanceTimersByTime(4 * 60_000))
      expect(fetchPlanUsage).toHaveBeenCalledTimes(1)
      act(() => void vi.advanceTimersByTime(60_000))
      expect(fetchPlanUsage).toHaveBeenCalledTimes(2)
    } finally {
      vi.useRealTimers()
    }
  })

  it('does not poll while the window is hidden, and catches up when it returns', () => {
    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
    show()
    expect(fetchPlanUsage).not.toHaveBeenCalled()
    visibility.mockReturnValue('visible')
    document.dispatchEvent(new Event('visibilitychange'))
    expect(fetchPlanUsage).toHaveBeenCalledTimes(1)
    visibility.mockRestore()
  })
})
