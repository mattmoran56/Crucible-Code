// A cloud session's Agent tab shown natively: its cloud agent (`<id>:cloud`)
// runs whichever view is up, the page stands in when native can't work, a
// browser check keeps the transcript up and asks only once, and a teleport
// stops the agent before it starts.
import React from 'react'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { CloudNativeStatus } from '../../../../src/shared/cloud-native'
import type { VisualAgentStartOptions } from '../../../../src/shared/visual-agent'

vi.mock('../../../../src/renderer/components/visual-agent/VisualAgentPanel', () => ({
  VisualAgentPanel: ({ agentId }: { agentId: string; startOptions: VisualAgentStartOptions }) => (
    <div data-testid="visual-agent" data-agent={agentId} />
  ),
}))
vi.mock('../../../../src/renderer/components/terminal/TerminalView', () => ({ TerminalView: () => null }))
vi.mock('../../../../src/renderer/components/terminal/useTerminal', () => ({ destroyTerminal: vi.fn(), focusTerminal: vi.fn() }))

import { CloudAgentHost } from '../../../../src/renderer/components/cloud/CloudAgentHost'
import { CHALLENGE_TOAST } from '../../../../src/renderer/components/cloud/useCloudNativeView'
import { _resetCloudAgents, useCloudAgentsBootstrap } from '../../../../src/renderer/lib/cloudAgents'
import { CHALLENGE_ASK_MS } from '../../../../src/renderer/lib/cloudView'
import { useCloudSessionStore } from '../../../../src/renderer/stores/cloudSessionStore'
import { useCloudWebPoolStore } from '../../../../src/renderer/stores/cloudWebPoolStore'
import { useNotificationStore } from '../../../../src/renderer/stores/notificationStore'
import { useProjectStore } from '../../../../src/renderer/stores/projectStore'
import { useSessionStore } from '../../../../src/renderer/stores/sessionStore'
import { useSettingsStore } from '../../../../src/renderer/stores/settingsStore'
import { useToastStore } from '../../../../src/renderer/stores/toastStore'
import { __resetVisualAgentSubscription, useVisualAgentStore } from '../../../../src/renderer/stores/visualAgentStore'

const cloudSession = {
  id: 's1',
  name: 'feat',
  branchName: 'session/feat',
  worktreePath: '/wt/feat',
  projectId: 'p1',
  createdAt: '2026-10-21T00:00:00Z',
  location: 'cloud' as const,
  cloud: { sessionId: 'session_01abcdefgh', url: 'https://claude.ai/code/session_01abcdefgh' },
}

const AGENT = 's1:cloud'

const visualAgent = {
  start: vi.fn(async (opts: VisualAgentStartOptions) => ({
    agentId: opts.agentId,
    claudeSessionId: null,
    model: 'opus',
    state: 'idle' as const,
    events: [],
    partial: null,
    usage: null,
    forks: [],
    turnStartedAt: null,
    cloudStatus: { kind: 'live' as const },
  })),
  getState: vi.fn(async () => null),
  stop: vi.fn(async () => {}),
  send: vi.fn(),
  interrupt: vi.fn(),
  answer: vi.fn(),
  setModel: vi.fn(),
  setEffort: vi.fn(),
  fork: vi.fn(),
  forkSend: vi.fn(),
  forkStop: vi.fn(),
  onFrame: vi.fn(() => () => {}),
  cloudRetry: vi.fn(async () => {}),
  cloudFocus: vi.fn(async () => {}),
}
const cloudApi = {
  teleport: vi.fn(async (): Promise<any> => ({ ok: false, files: ['src/a.ts'] })),
  openUrl: vi.fn(async () => {}),
}

const setStatus = (status: CloudNativeStatus) =>
  act(() => useVisualAgentStore.getState().applyFrame(AGENT, { t: 'cloud-status', status }))

const banner = () => screen.queryByTestId('cloud-native-banner')

beforeEach(() => {
  for (const fn of [...Object.values(visualAgent), ...Object.values(cloudApi)]) fn.mockClear()
  __resetVisualAgentSubscription()
  _resetCloudAgents()
  useVisualAgentStore.setState({ agents: {}, errors: {}, ui: {}, options: {} })
  ;(window as any).api = {
    visualAgent,
    cloudSession: cloudApi,
    terminal: { onExit: () => () => {}, onData: () => () => {} },
    session: { save: vi.fn(async () => {}) },
    notification: { setBadge: vi.fn() },
  }
  useNotificationStore.setState({ contextStatuses: new Map(), stoppedWhileAttention: new Set() })
  useProjectStore.setState({ projects: [{ id: 'p1', name: 'acme', repoPath: '/repo' }], claudeAccounts: [] } as any)
  useSessionStore.setState({ sessions: [cloudSession], currentProjectId: 'p1' } as any)
  useCloudSessionStore.setState({ teleports: {}, teleportRuns: {}, branchNotices: {}, creates: {}, viewOverrides: {} })
  useCloudWebPoolStore.setState({ entries: {}, claims: {}, pinned: {} })
  useSettingsStore.setState({ cloudViewMode: 'native' })
  useToastStore.setState({ toasts: [] } as any)
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

const mount = () => render(<CloudAgentHost sessionId="s1" visible />)

describe('native cloud session view', () => {
  it('starts the cloud agent on its own id and shows it natively', async () => {
    mount()
    await waitFor(() => expect(visualAgent.start).toHaveBeenCalled())
    expect(visualAgent.start.mock.calls[0][0]).toMatchObject({ agentId: AGENT, sessionId: 's1', cloud: { cloudSessionId: 'session_01abcdefgh' } })
    expect(screen.getByTestId('visual-agent').dataset.agent).toBe(AGENT)
    expect(screen.queryByTestId('cloud-web-view')).toBeNull()
    // The tab on screen is the one the main process polls fastest.
    await waitFor(() => expect(visualAgent.cloudFocus).toHaveBeenCalledWith(AGENT, true))
  })

  it('the Page toggle shows the page but keeps the agent running for notifications', async () => {
    mount()
    await waitFor(() => expect(visualAgent.start).toHaveBeenCalled())
    fireEvent.click(screen.getByRole('radio', { name: 'Page' }))
    expect(screen.getByTestId('cloud-web-stub')).toBeTruthy()
    expect(screen.queryByTestId('visual-agent')).toBeNull()
    expect(visualAgent.stop).not.toHaveBeenCalled()
    expect(useCloudSessionStore.getState().viewOverrides.s1).toBe('web')
    // Back to what the setting says: no override left.
    fireEvent.click(screen.getByRole('radio', { name: 'Native' }))
    expect(useCloudSessionStore.getState().viewOverrides.s1).toBeUndefined()
    expect(screen.getByTestId('visual-agent')).toBeTruthy()
  })

  it('the claude.ai page setting still runs the agent', async () => {
    useSettingsStore.setState({ cloudViewMode: 'web' })
    mount()
    await waitFor(() => expect(visualAgent.start).toHaveBeenCalled())
    expect(screen.getByTestId('cloud-web-stub')).toBeTruthy()
    expect(banner()).toBeNull()
  })

  it('falls back to the page when unsupported, until Try native again works', async () => {
    mount()
    await waitFor(() => expect(visualAgent.start).toHaveBeenCalled())
    setStatus({ kind: 'unsupported', reason: 'events endpoint returned 404' })
    expect(screen.getByTestId('cloud-web-stub')).toBeTruthy()
    expect(banner()?.textContent).toMatch("Couldn't read this session natively")
    expect(banner()?.textContent).toMatch('events endpoint returned 404')
    fireEvent.click(screen.getByRole('button', { name: 'Try native again' }))
    expect(visualAgent.cloudRetry).toHaveBeenCalledWith(AGENT)
    setStatus({ kind: 'live' })
    expect(screen.getByTestId('visual-agent')).toBeTruthy()
    expect(banner()).toBeNull()
  })

  it('shows the page to sign in, and native again once live', async () => {
    mount()
    await waitFor(() => expect(visualAgent.start).toHaveBeenCalled())
    setStatus({ kind: 'signed-out' })
    expect(screen.getByTestId('cloud-web-stub')).toBeTruthy()
    expect(banner()?.dataset.kind).toBe('signed-out')
    setStatus({ kind: 'live' })
    expect(screen.getByTestId('visual-agent')).toBeTruthy()
  })

  it('stays native with a reconnecting line on a transient error', async () => {
    mount()
    await waitFor(() => expect(visualAgent.start).toHaveBeenCalled())
    setStatus({ kind: 'error', message: '503', retryingAt: null })
    expect(screen.getByTestId('visual-agent')).toBeTruthy()
    expect(banner()?.textContent).toMatch('Reconnecting')
  })

  it('a browser check keeps the transcript, loads the page once to clear it, then asks (and toasts) once', async () => {
    // Inside Electron, so there is a page to load.
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 Electron/30.0.0')
    mount()
    await waitFor(() => expect(visualAgent.start).toHaveBeenCalled())
    vi.useFakeTimers()
    setStatus({ kind: 'challenge', since: '2026-10-21T08:50:00.000Z' })
    expect(screen.getByTestId('visual-agent')).toBeTruthy()
    expect(banner()?.dataset.kind).toBe('challenge-checking')
    const pool = () => useCloudWebPoolStore.getState()
    expect(pool().entries.s1).toMatchObject({ url: cloudSession.cloud.url, attempt: 0, load: { kind: 'loading' } })
    expect(pool().pinned.s1).toBe(true)
    expect(visualAgent.cloudRetry).not.toHaveBeenCalled()

    // Loaded: check again, once.
    act(() => pool().setLoad('s1', 0, { kind: 'ready' }))
    expect(visualAgent.cloudRetry).toHaveBeenCalledTimes(1)
    // Still challenged after that re-check: no second load, no loop.
    setStatus({ kind: 'challenge', since: '2026-10-21T08:50:05.000Z' })
    expect(pool().entries.s1.attempt).toBe(0)
    expect(visualAgent.cloudRetry).toHaveBeenCalledTimes(1)

    act(() => {
      vi.advanceTimersByTime(CHALLENGE_ASK_MS)
    })
    expect(banner()?.dataset.kind).toBe('challenge-ask')
    const toasts = () => useToastStore.getState().toasts.filter((t) => t.message === CHALLENGE_TOAST)
    expect(toasts()).toHaveLength(1)

    fireEvent.click(screen.getByRole('button', { name: 'Open the check' }))
    expect(screen.getByTestId('cloud-web-view')).toBeTruthy()
    expect(screen.queryByTestId('visual-agent')).toBeNull()
    expect(banner()?.dataset.kind).toBe('challenge-open')
    expect(toasts()).toHaveLength(1)

    // Passed: back to native, and the page is no longer held.
    setStatus({ kind: 'live' })
    expect(screen.getByTestId('visual-agent')).toBeTruthy()
    expect(banner()).toBeNull()
    expect(pool().pinned.s1).toBeUndefined()
  })

  it('stops the cloud agent before a teleport starts, and restarts it when the teleport is refused', async () => {
    mount()
    await waitFor(() => expect(visualAgent.start).toHaveBeenCalledTimes(1))
    fireEvent.click(screen.getByRole('button', { name: /Teleport/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Teleport session' }))
    await waitFor(() => expect(cloudApi.teleport).toHaveBeenCalled())
    expect(visualAgent.stop).toHaveBeenCalledWith(AGENT)
    expect(visualAgent.stop.mock.invocationCallOrder[0]).toBeLessThan(cloudApi.teleport.mock.invocationCallOrder[0])
    // Refused (dirty tree): still a cloud session, so its agent comes back.
    await waitFor(() => expect(visualAgent.start).toHaveBeenCalledTimes(2))
  })

  it('nothing starts the agent again while a teleport is being started', async () => {
    let answer: (v: any) => void = () => {}
    cloudApi.teleport.mockImplementationOnce(() => new Promise((r) => (answer = r)))
    render(
      <>
        <Bootstrap />
        <CloudAgentHost sessionId="s1" visible />
      </>,
    )
    await waitFor(() => expect(visualAgent.start).toHaveBeenCalledTimes(1))
    fireEvent.click(screen.getByRole('button', { name: /Teleport/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Teleport session' }))
    await waitFor(() => expect(cloudApi.teleport).toHaveBeenCalled())
    expect(useVisualAgentStore.getState().agents[AGENT]?.cloudStatus).toBeUndefined()
    // Any change to the sessions re-runs the bootstrap mid-teleport.
    act(() => useSessionStore.setState({ sessions: [{ ...cloudSession }] } as any))
    await act(async () => {})
    expect(visualAgent.start).toHaveBeenCalledTimes(1)
    await act(async () => answer({ ok: false, files: ['src/a.ts'] }))
    await waitFor(() => expect(visualAgent.start).toHaveBeenCalledTimes(2))
  })

  it('deleting the session stops its cloud agent', async () => {
    mount()
    await waitFor(() => expect(visualAgent.start).toHaveBeenCalled())
    await useVisualAgentStore.getState().releaseSession('s1')
    expect(visualAgent.stop).toHaveBeenCalledWith(AGENT)
  })
})

function Bootstrap() {
  useCloudAgentsBootstrap()
  return null
}

describe('background cloud agents', () => {
  it('runs one for every live cloud session of the project, and stops it once the session is local', async () => {
    const other = { ...cloudSession, id: 's2', cloud: { sessionId: 'session_02other', url: 'https://claude.ai/code/session_02other' } }
    const local = { ...cloudSession, id: 's3', location: 'local' as const }
    useSessionStore.setState({ sessions: [cloudSession, other, local] } as any)
    render(<Bootstrap />)
    await waitFor(() => expect(visualAgent.start).toHaveBeenCalledTimes(2))
    expect(visualAgent.start.mock.calls.map((c) => c[0].agentId).sort()).toEqual(['s1:cloud', 's2:cloud'])

    act(() => useSessionStore.setState({ sessions: [{ ...cloudSession, location: 'local' }, other, local] } as any))
    await waitFor(() => expect(visualAgent.stop).toHaveBeenCalledWith('s1:cloud'))
    expect(visualAgent.stop).not.toHaveBeenCalledWith('s2:cloud')
  })

  it('uses the lighter background ensure where the bridge has it, and stops that agent directly', async () => {
    const cloudEnsure = vi.fn(async () => {})
    ;(window as any).api.visualAgent = { ...visualAgent, cloudEnsure }
    render(<Bootstrap />)
    await waitFor(() => expect(cloudEnsure).toHaveBeenCalledTimes(1))
    expect((cloudEnsure.mock.calls[0] as any)[0]).toMatchObject({ agentId: AGENT, cloud: { cloudSessionId: 'session_01abcdefgh' } })
    expect(visualAgent.start).not.toHaveBeenCalled()

    setStatus({ kind: 'live' })
    act(() => useSessionStore.setState({ sessions: [{ ...cloudSession, location: 'local' }] } as any))
    await waitFor(() => expect(visualAgent.stop).toHaveBeenCalledWith(AGENT))
    // Its page's notifications are no longer dropped as covered.
    expect(useVisualAgentStore.getState().agents[AGENT].cloudStatus).toBeUndefined()
  })

  it("clears the browser check's attention dot once the link is back", async () => {
    render(<Bootstrap />)
    await waitFor(() => expect(visualAgent.start).toHaveBeenCalled())
    const tab = () => useNotificationStore.getState().contextStatuses.get('s1')?.get('agent')
    setStatus({ kind: 'challenge', since: '2026-10-21T00:00:00Z' })
    act(() => useNotificationStore.getState().handleHookEvent('s1', 'agent', 'notification'))
    expect(tab()).toBe('attention')
    setStatus({ kind: 'live' })
    expect(tab()).toBeUndefined()
    // Still waiting on a person: the dot stays.
    act(() => useVisualAgentStore.getState().applyFrame(AGENT, { t: 'state', state: 'needs-input', turnStartedAt: null }))
    setStatus({ kind: 'challenge', since: '2026-10-21T00:00:00Z' })
    act(() => useNotificationStore.getState().handleHookEvent('s1', 'agent', 'notification'))
    setStatus({ kind: 'live' })
    expect(tab()).toBe('attention')
  })
})
