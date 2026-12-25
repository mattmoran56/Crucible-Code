import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useNotificationStore } from '../../../src/renderer/stores/notificationStore'
import { ACTIVITY_STEP_MS, useSessionStore } from '../../../src/renderer/stores/sessionStore'

const START = new Date('2026-03-01T10:00:00.000Z')
const session = (id: string, projectId = 'p1') =>
  ({ id, name: id, projectId, branchName: '', worktreePath: '/w', createdAt: '2026-01-01T00:00:00.000Z', lastActiveAt: '2026-01-01T00:00:00.000Z' }) as any

/** Only the times: a whole-list save here could undo a delete in progress. */
const touch = vi.fn(async (_projectId: string, _times: Record<string, string>) => {})
const list = vi.fn(async (projectId: string) => [session(`${projectId}-a`, projectId), session(`${projectId}-b`, projectId)])
const hook = (id: string, type: 'prompt' | 'notification' | 'stop') =>
  useNotificationStore.getState().handleHookEvent(id, 'agent', type)
const active = (id: string) => useSessionStore.getState().sessions.find((s) => s.id === id)?.lastActiveAt

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(START)
  touch.mockClear()
  ;(window as any).api = { notification: { setBadge: vi.fn() }, session: { list, touch } }
  useNotificationStore.setState({ contextStatuses: new Map(), sessionProjectMap: new Map(), stoppedWhileAttention: new Set() })
  useSessionStore.setState({ currentProjectId: 'p1', sessions: [session('p1-a'), session('p1-b')] })
})
afterEach(async () => {
  await vi.runAllTimersAsync()
  vi.useRealTimers()
})

describe('session activity', () => {
  it('a hook event moves lastActiveAt, and saves once after the burst', async () => {
    hook('p1-a', 'prompt')
    expect(active('p1-a')).toBe(START.toISOString())
    expect(active('p1-b')).toBe('2026-01-01T00:00:00.000Z')
    hook('p1-a', 'stop')
    expect(touch).not.toHaveBeenCalled()
    await vi.runAllTimersAsync()
    expect(touch).toHaveBeenCalledTimes(1)
    expect(touch).toHaveBeenCalledWith('p1', { 'p1-a': START.toISOString() })
  })

  it('leaves the list alone for events closer together than a step', () => {
    hook('p1-a', 'prompt')
    const before = useSessionStore.getState().sessions
    vi.advanceTimersByTime(1000)
    hook('p1-a', 'notification')
    expect(useSessionStore.getState().sessions).toBe(before)
    vi.advanceTimersByTime(ACTIVITY_STEP_MS)
    hook('p1-a', 'prompt')
    expect(active('p1-a')! > START.toISOString()).toBe(true)
  })

  it("records a session of a project that isn't on screen", async () => {
    useNotificationStore.getState().registerSessions([{ id: 'p2-b', projectId: 'p2' }])
    hook('p2-b', 'stop')
    await vi.runAllTimersAsync()
    expect(touch).toHaveBeenCalledTimes(1)
    expect(touch).toHaveBeenCalledWith('p2', { 'p2-b': START.toISOString() })
    expect(useSessionStore.getState().currentProjectId).toBe('p1')
  })

  it('ignores contexts that are not sessions', async () => {
    useNotificationStore.getState().registerSessions([{ id: '__pr__:4', projectId: 'p1' }])
    hook('__pr__:4', 'stop')
    await vi.runAllTimersAsync()
    expect(touch).not.toHaveBeenCalled()
  })
})
