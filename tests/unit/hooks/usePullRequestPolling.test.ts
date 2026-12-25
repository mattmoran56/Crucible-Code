import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { PR_POLL_INTERVAL, usePullRequestPolling } from '../../../src/renderer/hooks/usePullRequestPolling'
import { usePRStore } from '../../../src/renderer/stores/prStore'
import { useSessionStore } from '../../../src/renderer/stores/sessionStore'

const project = { id: 'p1', name: 'acme', repoPath: '/repo' }
const loadPRs = vi.fn(async () => {})
const followWorktreeBranches = vi.fn(async () => {})
let hidden = false

beforeEach(() => {
  vi.useFakeTimers()
  vi.clearAllMocks()
  hidden = false
  vi.spyOn(document, 'hidden', 'get').mockImplementation(() => hidden)
  usePRStore.setState({ loadPRs, loadSeenPRs: vi.fn(async () => {}), loadCurrentUser: vi.fn(async () => {}) } as any)
  useSessionStore.setState({ followWorktreeBranches, reconcilePRWorktrees: vi.fn(async () => {}) } as any)
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
})

const tick = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))

describe('usePullRequestPolling', () => {
  it('after a manual refresh, keeps following branches and still pauses while hidden', async () => {
    const { result } = renderHook(() => usePullRequestPolling(project))
    await tick(0)
    await act(() => result.current.refresh())
    expect(loadPRs).toHaveBeenCalledTimes(2)
    expect(followWorktreeBranches).toHaveBeenCalledTimes(2)

    await tick(PR_POLL_INTERVAL)
    expect(loadPRs).toHaveBeenCalledTimes(3)
    expect(followWorktreeBranches).toHaveBeenCalledTimes(3)

    hidden = true
    await tick(PR_POLL_INTERVAL * 3)
    expect(loadPRs).toHaveBeenCalledTimes(3)
  })

  it('a manual refresh restarts the interval rather than adding a second one', async () => {
    const { result, unmount } = renderHook(() => usePullRequestPolling(project))
    await tick(PR_POLL_INTERVAL - 1000)
    await act(() => result.current.refresh())
    await tick(2000)
    expect(loadPRs).toHaveBeenCalledTimes(2)
    await tick(PR_POLL_INTERVAL)
    expect(loadPRs).toHaveBeenCalledTimes(3)
    unmount()
    await tick(PR_POLL_INTERVAL * 2)
    expect(loadPRs).toHaveBeenCalledTimes(3)
  })
})
