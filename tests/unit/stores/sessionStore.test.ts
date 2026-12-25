import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useCloudSessionStore } from '../../../src/renderer/stores/cloudSessionStore'
import { useSessionStore, nextRepoAgentName } from '../../../src/renderer/stores/sessionStore'
import { useProjectStore } from '../../../src/renderer/stores/projectStore'

const sessionApi = {
  list: vi.fn(),
  save: vi.fn(),
  dispose: vi.fn(),
  suggestName: vi.fn(),
  saveContext: vi.fn(),
  getContext: vi.fn(),
}
const gitApi = {
  status: vi.fn(),
  checkout: vi.fn(),
  restoreWorktree: vi.fn(),
  listBranches: vi.fn(),
}
const worktreeApi = {
  create: vi.fn(),
  remove: vi.fn(),
  deleteRemoteBranch: vi.fn(),
  createFromBranch: vi.fn(),
  listPR: vi.fn(),
  removePR: vi.fn(),
  renameBranch: vi.fn(),
}
const terminalApi = {
  killSession: vi.fn(),
}

beforeEach(() => {
  for (const o of [sessionApi, gitApi, worktreeApi, terminalApi]) {
    for (const fn of Object.values(o)) (fn as any).mockReset()
  }
  ;(window as any).api = {
    session: sessionApi,
    git: gitApi,
    worktree: worktreeApi,
    terminal: terminalApi,
  }
  useSessionStore.setState({
    sessions: [],
    currentProjectId: null,
    activeSessionId: null,
    activePRNumber: null,
    activeWorkspaceTab: 'agent',
    didStash: false,
    detachedWorktree: null,
    openedAsMainBranch: null,
    previousMainBranch: null,
    pendingStartup: null,
    pendingFocusSessionId: null,
  } as any)
})

describe('sessionStore.consumePendingStartup', () => {
  it('returns and clears the queued command for a matching session', () => {
    useSessionStore.setState({
      pendingStartup: { sessionId: 's1', command: 'npm test' },
    } as any)
    expect(useSessionStore.getState().consumePendingStartup('s1')).toBe('npm test')
    expect(useSessionStore.getState().pendingStartup).toBeNull()
  })

  it('returns null for non-matching sessions and leaves the queue intact', () => {
    useSessionStore.setState({
      pendingStartup: { sessionId: 's1', command: 'npm test' },
    } as any)
    expect(useSessionStore.getState().consumePendingStartup('s2')).toBeNull()
    expect(useSessionStore.getState().pendingStartup).not.toBeNull()
  })
})

describe('sessionStore.consumePendingFocus', () => {
  it('returns true (and clears) only for a matching session id', () => {
    useSessionStore.setState({ pendingFocusSessionId: 's1' } as any)
    expect(useSessionStore.getState().consumePendingFocus('s2')).toBe(false)
    expect(useSessionStore.getState().consumePendingFocus('s1')).toBe(true)
    expect(useSessionStore.getState().pendingFocusSessionId).toBeNull()
  })
})

describe('sessionStore.setActiveWorkspaceTab', () => {
  it('sets the active workspace tab', () => {
    useSessionStore.getState().setActiveWorkspaceTab('git' as any)
    expect(useSessionStore.getState().activeWorkspaceTab).toBe('git')
  })
})

// ───────────────────────────────────────────────────────────────────────────
// Extended coverage (appended). Imports below are hoisted by ESM semantics.
// ───────────────────────────────────────────────────────────────────────────
import { useToastStore } from '../../../src/renderer/stores/toastStore'
import { useTerminalStore } from '../../../src/renderer/stores/terminalStore'

const S = (id: string, overrides: Record<string, unknown> = {}) => ({
  id,
  name: `name-${id}`,
  branchName: `session/name-${id}`,
  worktreePath: `/wt/${id}`,
  projectId: 'p1',
  createdAt: '2024-01-01T00:00:00.000Z',
  lastActiveAt: '2024-01-01T00:00:00.000Z',
  ...overrides,
}) as any

const savedCtx = (overrides: Record<string, unknown> = {}) => ({
  sessionId: null,
  prNumber: null,
  openedAsMainBranch: null,
  previousMainBranch: null,
  detachedWorktree: null,
  didStash: false,
  ...overrides,
})

describe('sessionStore.loadSessions', () => {
  beforeEach(() => {
    useToastStore.setState({ toasts: [] })
  })

  it('stores sessions sorted by createdAt descending and sets currentProjectId', async () => {
    sessionApi.list.mockResolvedValue([
      S('old', { createdAt: '2024-01-01T00:00:00.000Z' }),
      S('new', { createdAt: '2024-03-01T00:00:00.000Z' }),
      S('mid', { createdAt: '2024-02-01T00:00:00.000Z' }),
    ])
    await useSessionStore.getState().loadSessions('p1')
    const s = useSessionStore.getState()
    expect(s.sessions.map((x) => x.id)).toEqual(['new', 'mid', 'old'])
    expect(s.currentProjectId).toBe('p1')
  })

  it('falls back to the first (newest) session when there is no saved context', async () => {
    sessionApi.list.mockResolvedValue([
      S('a', { createdAt: '2024-01-01T00:00:00.000Z' }),
      S('b', { createdAt: '2024-02-01T00:00:00.000Z' }),
    ])
    await useSessionStore.getState().loadSessions('p1')
    expect(useSessionStore.getState().activeSessionId).toBe('b')
    expect(useSessionStore.getState().activePRNumber).toBeNull()
    expect(useSessionStore.getState().activeWorkspaceTab).toBe('agent')
  })

  it('leaves activeSessionId null when the project has no sessions', async () => {
    sessionApi.list.mockResolvedValue([])
    await useSessionStore.getState().loadSessions('p1')
    expect(useSessionStore.getState().activeSessionId).toBeNull()
    expect(useSessionStore.getState().sessions).toEqual([])
  })

  it('keeps the current selection and tab on a same-project reload', async () => {
    useSessionStore.setState({
      currentProjectId: 'p1',
      activeSessionId: 's1',
      activePRNumber: 3,
      activeWorkspaceTab: 'pr',
      didStash: true,
      openedAsMainBranch: 's1',
      previousMainBranch: 'main',
      detachedWorktree: { worktreePath: '/wt/s1', branch: 'b' },
    } as any)
    sessionApi.list.mockResolvedValue([S('s1')])
    await useSessionStore.getState().loadSessions('p1')
    const s = useSessionStore.getState()
    expect(s.activeSessionId).toBe('s1')
    expect(s.activePRNumber).toBe(3)
    expect(s.activeWorkspaceTab).toBe('pr')
    expect(s.didStash).toBe(true)
    expect(s.openedAsMainBranch).toBe('s1')
    expect(s.previousMainBranch).toBe('main')
    expect(s.detachedWorktree).toEqual({ worktreePath: '/wt/s1', branch: 'b' })
  })

  it('does not save the outgoing context when reloading the same project', async () => {
    useSessionStore.setState({ currentProjectId: 'p1', activeSessionId: 's1' } as any)
    sessionApi.list.mockResolvedValue([S('s1')])
    await useSessionStore.getState().loadSessions('p1')
    expect(sessionApi.saveContext).not.toHaveBeenCalled()
  })

  it('saves the outgoing project context when switching to a different project', async () => {
    useSessionStore.setState({
      currentProjectId: 'p1',
      activeSessionId: 's1',
      activePRNumber: 9,
      didStash: true,
    } as any)
    sessionApi.list.mockResolvedValue([])
    await useSessionStore.getState().loadSessions('p2')
    expect(sessionApi.saveContext).toHaveBeenCalledWith('p1', expect.objectContaining({
      sessionId: 's1',
      prNumber: 9,
      didStash: true,
    }))
  })

  it('restores a saved session selection when returning to a project', async () => {
    sessionApi.list.mockResolvedValue([S('s1'), S('s2')])
    sessionApi.getContext.mockResolvedValue(savedCtx({ sessionId: 's2' }))
    await useSessionStore.getState().loadSessions('p1')
    expect(useSessionStore.getState().activeSessionId).toBe('s2')
    expect(useSessionStore.getState().activeWorkspaceTab).toBe('agent')
  })

  it('restores a saved PR context with the pr workspace tab', async () => {
    sessionApi.list.mockResolvedValue([S('s1')])
    sessionApi.getContext.mockResolvedValue(savedCtx({ prNumber: 7 }))
    await useSessionStore.getState().loadSessions('p1')
    const s = useSessionStore.getState()
    expect(s.activeSessionId).toBeNull()
    expect(s.activePRNumber).toBe(7)
    expect(s.activeWorkspaceTab).toBe('pr')
  })

  it('restores saved main-branch bookkeeping when returning to a project', async () => {
    sessionApi.list.mockResolvedValue([S('s1')])
    sessionApi.getContext.mockResolvedValue(savedCtx({
      sessionId: 's1',
      openedAsMainBranch: 's1',
      previousMainBranch: 'develop',
      detachedWorktree: { worktreePath: '/wt/s1', branch: 'session/name-s1' },
      didStash: true,
    }))
    await useSessionStore.getState().loadSessions('p1')
    const s = useSessionStore.getState()
    expect(s.openedAsMainBranch).toBe('s1')
    expect(s.previousMainBranch).toBe('develop')
    expect(s.detachedWorktree).toEqual({ worktreePath: '/wt/s1', branch: 'session/name-s1' })
    expect(s.didStash).toBe(true)
  })

  it('falls back to the first session when the saved session id is stale and no PR is saved', async () => {
    sessionApi.list.mockResolvedValue([S('real')])
    sessionApi.getContext.mockResolvedValue(savedCtx({ sessionId: 'ghost' }))
    await useSessionStore.getState().loadSessions('p1')
    expect(useSessionStore.getState().activeSessionId).toBe('real')
  })

  it('still restores main-branch state from a stale saved context (current behavior)', async () => {
    sessionApi.list.mockResolvedValue([S('real')])
    sessionApi.getContext.mockResolvedValue(savedCtx({
      sessionId: 'ghost',
      openedAsMainBranch: 'ghost',
      didStash: true,
    }))
    await useSessionStore.getState().loadSessions('p1')
    expect(useSessionStore.getState().openedAsMainBranch).toBe('ghost')
    expect(useSessionStore.getState().didStash).toBe(true)
  })

  it('discards a stale list response when a newer loadSessions started afterwards', async () => {
    let resolveFirst: (v: any) => void = () => {}
    sessionApi.list.mockImplementationOnce(() => new Promise((r) => { resolveFirst = r }))
    const first = useSessionStore.getState().loadSessions('p1')
    sessionApi.list.mockResolvedValueOnce([S('b1', { projectId: 'p2' })])
    await useSessionStore.getState().loadSessions('p2')
    resolveFirst([S('a1')])
    await first
    const s = useSessionStore.getState()
    expect(s.currentProjectId).toBe('p2')
    expect(s.sessions.map((x) => x.id)).toEqual(['b1'])
  })

  describe('abandoned teleports', () => {
    const link = { sessionId: 'session_01abc', url: 'https://claude.ai/code/session_01abc', branch: 'session/x' }
    // The bad state left by a teleport abandoned before Claude saved anything.
    const stuck = (id: string, extra: Record<string, unknown> = {}) =>
      S(id, { location: 'local', cloud: { ...link, teleportedAt: '2026-10-21T09:00:00.000Z', localResumeResolved: true }, ...extra })
    let cloudApi: { discoverLocal: ReturnType<typeof vi.fn>; teleportState: ReturnType<typeof vi.fn> }

    beforeEach(() => {
      cloudApi = { discoverLocal: vi.fn(async () => null), teleportState: vi.fn(async () => null) }
      ;(window as any).api.cloudSession = cloudApi
      useProjectStore.setState({
        projects: [{ id: 'p1', name: 'acme', repoPath: '/repo', claudeAccountId: 'a1' }],
        claudeAccounts: [{ id: 'a1', label: 'Work', configDir: '/cfg/work' }],
      } as any)
      useCloudSessionStore.setState({ teleports: {} })
    })

    it('moves a teleported session with no transcript and no Claude session back to the cloud, and saves it', async () => {
      sessionApi.list.mockResolvedValue([stuck('a')])
      await useSessionStore.getState().loadSessions('p1')
      expect(cloudApi.discoverLocal).toHaveBeenCalledWith({
        worktreePath: '/wt/a',
        configDir: '/cfg/work',
        since: '2026-10-21T09:00:00.000Z',
      })
      const a = useSessionStore.getState().sessions[0]
      expect(a.location).toBe('cloud')
      expect(a.cloud).toEqual({ ...link, teleportIncomplete: true })
      expect(sessionApi.save).toHaveBeenCalledWith('p1', [expect.objectContaining({ id: 'a', location: 'cloud' })])
    })

    it('leaves sessions with a transcript, a Claude session, a live run, or no teleport alone', async () => {
      sessionApi.list.mockResolvedValue([
        stuck('has-transcript'),
        stuck('has-agent', { visualAgents: { agent: { claudeSessionId: 'c1', model: 'opus' } } }),
        stuck('live-run'),
        stuck('this-run'),
        S('plain'),
      ])
      useCloudSessionStore.setState({ teleports: { 'this-run': 'term-1' } })
      cloudApi.discoverLocal.mockImplementation(async (o: any) => (o.worktreePath === '/wt/has-transcript' ? 'local-1' : null))
      cloudApi.teleportState.mockImplementation(async (id: string) => (id === 'live-run' ? { status: 'needs-input' } : null))
      await useSessionStore.getState().loadSessions('p1')
      for (const s of useSessionStore.getState().sessions) {
        expect(s.cloud?.teleportIncomplete).toBeUndefined()
        if (s.id !== 'plain') expect(s.location).toBe('local')
      }
      expect(cloudApi.discoverLocal).toHaveBeenCalledTimes(1)
      expect(sessionApi.save).not.toHaveBeenCalled()
    })
  })
})

describe('sessionStore.createSession', () => {
  beforeEach(() => {
    useSessionStore.setState({ currentProjectId: 'p1' } as any)
    worktreeApi.create.mockResolvedValue({ path: '/wt/new', branch: 'session/feat' })
    useToastStore.setState({ toasts: [] })
  })

  it('creates a worktree, appends the session and makes it active on the agent tab', async () => {
    await useSessionStore.getState().createSession('p1', '/repo', 'feat')
    const s = useSessionStore.getState()
    expect(worktreeApi.create).toHaveBeenCalledWith('/repo', 'feat', undefined, undefined)
    expect(s.sessions).toHaveLength(1)
    expect(s.sessions[0]).toMatchObject({
      name: 'feat',
      branchName: 'session/feat',
      worktreePath: '/wt/new',
      projectId: 'p1',
      ownsBranch: true,
    })
    expect(s.activeSessionId).toBe(s.sessions[0].id)
    expect(s.activePRNumber).toBeNull()
    expect(s.activeWorkspaceTab).toBe('agent')
    expect(sessionApi.save).toHaveBeenCalledWith('p1', s.sessions)
  })

  it('passes a custom branch name through to the worktree', async () => {
    worktreeApi.create.mockResolvedValue({ path: '/wt/new', branch: 'feature/login' })
    await useSessionStore.getState().createSession('p1', '/repo', 'feat', 'main', undefined, undefined, { branchName: 'feature/login' })
    expect(worktreeApi.create).toHaveBeenCalledWith('/repo', 'feat', 'main', 'feature/login')
    expect(useSessionStore.getState().sessions[0]).toMatchObject({ branchName: 'feature/login', ownsBranch: true })
  })

  it('saves a local orchestrator session with its mode', async () => {
    await useSessionStore.getState().createSession('p1', '/repo', 'feat', 'main', undefined, undefined, { mode: 'orchestrator' })
    const s = useSessionStore.getState().sessions[0]
    expect(s.mode).toBe('orchestrator')
    expect(s.location).toBeUndefined()
    expect(s.cloudPending).toBeUndefined()
  })

  it("saves a local session on the project's default effort unless the dialog picked one", async () => {
    const projects = useProjectStore.getState().projects
    useProjectStore.setState({ projects: [{ id: 'p1', name: 'acme', repoPath: '/repo', defaultLocalEffort: 'high' }] } as any)
    try {
      await useSessionStore.getState().createSession('p1', '/repo', 'a', 'main')
      expect(useSessionStore.getState().sessions.find((x) => x.name === 'a')!.effort).toBe('high')
      await useSessionStore.getState().createSession('p1', '/repo', 'b', 'main', undefined, undefined, { localEffort: 'low' })
      expect(useSessionStore.getState().sessions.find((x) => x.name === 'b')!.effort).toBe('low')
      // Explicitly the account default: no effort saved, whatever the project says.
      await useSessionStore.getState().createSession('p1', '/repo', 'c', 'main', undefined, undefined, { localEffort: null })
      expect(useSessionStore.getState().sessions.find((x) => x.name === 'c')!.effort).toBeUndefined()
    } finally {
      useProjectStore.setState({ projects } as any)
    }
  })

  it('leaves a single-branch local session without a mode', async () => {
    await useSessionStore.getState().createSession('p1', '/repo', 'feat', 'main', undefined, undefined, { mode: 'single-branch' })
    expect(useSessionStore.getState().sessions[0].mode).toBeUndefined()
  })

  it('sorts the new session ahead of older ones', async () => {
    useSessionStore.setState({
      sessions: [S('old', { createdAt: '2000-01-01T00:00:00.000Z' })],
    } as any)
    await useSessionStore.getState().createSession('p1', '/repo', 'feat')
    expect(useSessionStore.getState().sessions[0].name).toBe('feat')
    expect(useSessionStore.getState().sessions[1].id).toBe('old')
  })

  it('queues a pending startup command and focus for the new session', async () => {
    await useSessionStore.getState().createSession('p1', '/repo', 'feat', 'main', 'claude --resume')
    const s = useSessionStore.getState()
    expect(s.pendingStartup).toEqual({ sessionId: s.activeSessionId, command: 'claude --resume' })
    expect(s.pendingFocusSessionId).toBe(s.activeSessionId)
  })

  it('leaves pendingStartup null when no startup command is given', async () => {
    await useSessionStore.getState().createSession('p1', '/repo', 'feat')
    expect(useSessionStore.getState().pendingStartup).toBeNull()
  })

  it('records baseBranch and notionTicket on the created session', async () => {
    const ticket = { pageId: 'pg1', url: 'https://notion.so/pg1', title: 'Ticket' }
    await useSessionStore.getState().createSession('p1', '/repo', 'feat', 'develop', undefined, ticket as any)
    const created = useSessionStore.getState().sessions[0] as any
    expect(created.baseBranch).toBe('develop')
    expect(created.notionTicket).toEqual(ticket)
  })

  it('persists a fresh last-active context for the project', async () => {
    await useSessionStore.getState().createSession('p1', '/repo', 'feat')
    const id = useSessionStore.getState().activeSessionId
    expect(sessionApi.saveContext).toHaveBeenCalledWith('p1', {
      sessionId: id,
      prNumber: null,
      openedAsMainBranch: null,
      previousMainBranch: null,
      detachedWorktree: null,
      didStash: false,
    })
  })

  it('restores a previously detached worktree and clears it before activating', async () => {
    useSessionStore.setState({
      detachedWorktree: { worktreePath: '/wt/other', branch: 'feature/z' },
    } as any)
    await useSessionStore.getState().createSession('p1', '/repo', 'feat')
    expect(gitApi.restoreWorktree).toHaveBeenCalledWith('/wt/other', 'feature/z')
    expect(useSessionStore.getState().detachedWorktree).toBeNull()
  })

  it('saves but does not activate when the user switched projects mid-create', async () => {
    useSessionStore.setState({ currentProjectId: 'p2', activeSessionId: null } as any)
    await useSessionStore.getState().createSession('p1', '/repo', 'feat')
    expect(sessionApi.save).toHaveBeenCalled()
    expect(useSessionStore.getState().sessions).toEqual([])
    expect(useSessionStore.getState().activeSessionId).toBeNull()
  })
})

describe('sessionStore.removeSession', () => {
  beforeEach(() => {
    useSessionStore.setState({
      currentProjectId: 'p1',
      sessions: [S('s1'), S('s2')],
      activeSessionId: 's1',
    } as any)
    useTerminalStore.setState({ terminals: {} })
  })

  it('removes the worktree, kills session terminals and persists the filtered list', async () => {
    await useSessionStore.getState().removeSession('p1', '/repo', 's1')
    expect(worktreeApi.remove).toHaveBeenCalledWith('/repo', '/wt/s1', undefined)
    expect(worktreeApi.deleteRemoteBranch).not.toHaveBeenCalled()
    expect(terminalApi.killSession).toHaveBeenCalledWith('s1')
    expect(sessionApi.save).toHaveBeenCalledWith('p1', [expect.objectContaining({ id: 's2' })])
    expect(useSessionStore.getState().sessions.map((x) => x.id)).toEqual(['s2'])
    // The main process drops what it held for the session.
    expect(sessionApi.dispose).toHaveBeenCalledWith('s1')
  })

  it('asks the worktree removal to delete an app-created custom branch', async () => {
    useSessionStore.setState({ sessions: [S('s1', { branchName: 'feature/x', ownsBranch: true })] } as any)
    await useSessionStore.getState().removeSession('p1', '/repo', 's1')
    expect(worktreeApi.remove).toHaveBeenCalledWith('/repo', '/wt/s1', { deleteBranch: 'feature/x' })
  })

  it('deletes the remote branch when asked, following the session branch (reality after a teleport)', async () => {
    useSessionStore.setState({
      sessions: [S('s1', { branchName: 'claude/s1-x', cloud: { sessionId: 'session_1', url: 'u', branch: 'session/s1' } })],
    } as any)
    await useSessionStore.getState().removeSession('p1', '/repo', 's1', { deleteRemoteBranch: true })
    expect(worktreeApi.deleteRemoteBranch).toHaveBeenCalledWith('/repo', 'claude/s1-x')
  })

  it('toasts but still removes the session when the remote delete fails', async () => {
    worktreeApi.deleteRemoteBranch.mockRejectedValue(new Error('no such ref'))
    useToastStore.setState({ toasts: [] })
    await useSessionStore.getState().removeSession('p1', '/repo', 's1', { deleteRemoteBranch: true })
    expect(worktreeApi.deleteRemoteBranch).toHaveBeenCalledWith('/repo', 'session/name-s1')
    expect(useToastStore.getState().toasts[0].message).toMatch(/origin\/session\/name-s1.*no such ref/)
    expect(useSessionStore.getState().sessions.map((x) => x.id)).toEqual(['s2'])
  })

  it('activates the first remaining session when removing the active one', async () => {
    await useSessionStore.getState().removeSession('p1', '/repo', 's1')
    expect(useSessionStore.getState().activeSessionId).toBe('s2')
  })

  it('keeps the current active session when removing a different one', async () => {
    await useSessionStore.getState().removeSession('p1', '/repo', 's2')
    expect(useSessionStore.getState().activeSessionId).toBe('s1')
  })

  it('clears activeSessionId when the last session is removed', async () => {
    useSessionStore.setState({ sessions: [S('s1')], activeSessionId: 's1' } as any)
    await useSessionStore.getState().removeSession('p1', '/repo', 's1')
    expect(useSessionStore.getState().activeSessionId).toBeNull()
  })

  it('hides the session immediately, before the worktree removal finishes', async () => {
    let finish!: () => void
    worktreeApi.remove.mockImplementation(() => new Promise<void>((r) => (finish = r)))
    const pending = useSessionStore.getState().removeSession('p1', '/repo', 's1')
    expect(useSessionStore.getState().sessions.map((x) => x.id)).toEqual(['s2'])
    expect(useSessionStore.getState().activeSessionId).toBe('s2')
    await vi.waitFor(() => expect(worktreeApi.remove).toHaveBeenCalled())
    expect(sessionApi.save).not.toHaveBeenCalled()
    finish()
    await pending
    expect(sessionApi.save).toHaveBeenCalledWith('p1', [expect.objectContaining({ id: 's2' })])
  })

  it('brings the session back, in place, when the worktree removal fails', async () => {
    worktreeApi.remove.mockRejectedValue(new Error('Worktree directory was not fully removed'))
    useToastStore.setState({ toasts: [] })
    await useSessionStore.getState().removeSession('p1', '/repo', 's1')
    expect(useSessionStore.getState().sessions.map((x) => x.id)).toEqual(['s1', 's2'])
    expect(sessionApi.save).not.toHaveBeenCalled()
    // Still a session: nothing of it is dropped.
    expect(sessionApi.dispose).not.toHaveBeenCalled()
    expect(useToastStore.getState().toasts[0].message).toMatch(/Couldn't delete .*not fully removed.*try again/)
  })

  it('still removes a cloud session from the list when its local worktree removal fails', async () => {
    worktreeApi.remove.mockRejectedValue(new Error('Worktree directory was not fully removed'))
    useToastStore.setState({ toasts: [] })
    useSessionStore.setState({
      sessions: [S('s1', { location: 'cloud', cloud: { sessionId: 'session_1', url: 'u', branch: 'session/s1' } }), S('s2')],
    } as any)
    await useSessionStore.getState().removeSession('p1', '/repo', 's1')
    expect(useSessionStore.getState().sessions.map((x) => x.id)).toEqual(['s2'])
    expect(sessionApi.save).toHaveBeenCalledWith('p1', [expect.objectContaining({ id: 's2' })])
    expect(useToastStore.getState().toasts[0].message).toMatch(/Removed .*local worktree is still on disk.*not fully removed/)
  })

  it('skips the worktree removal for an unknown session id but still persists', async () => {
    await useSessionStore.getState().removeSession('p1', '/repo', 'ghost')
    expect(worktreeApi.remove).not.toHaveBeenCalled()
    expect(terminalApi.killSession).toHaveBeenCalledWith('ghost')
    expect(sessionApi.save).toHaveBeenCalled()
    expect(useSessionStore.getState().sessions).toHaveLength(2)
  })

  it('drops renderer terminal registrations belonging to the removed session', async () => {
    useTerminalStore.setState({
      terminals: {
        's1:claude': { terminalId: 't1', sessionId: 's1', sessionName: 'n', mode: 'claude', contextId: 's1', tabId: 'agent' },
        's2:shell': { terminalId: 't2', sessionId: 's2', sessionName: 'n', mode: 'shell', contextId: 's2', tabId: 'agent' },
      },
    } as any)
    await useSessionStore.getState().removeSession('p1', '/repo', 's1')
    expect(Object.keys(useTerminalStore.getState().terminals)).toEqual(['s2:shell'])
  })

  it('does not touch visible state when the project changed mid-removal', async () => {
    useSessionStore.setState({ currentProjectId: 'p9' } as any)
    await useSessionStore.getState().removeSession('p1', '/repo', 's1')
    expect(sessionApi.save).toHaveBeenCalled()
    expect(useSessionStore.getState().sessions).toHaveLength(2)
  })
})

describe('sessionStore.assignSessionPR', () => {
  beforeEach(() => {
    sessionApi.save.mockClear()
    useSessionStore.setState({
      currentProjectId: 'p1',
      sessions: [S('root', { repoRoot: true, branchName: '' }), S('wt', { branchName: 'session/wt' })],
    } as any)
  })

  it('assigns and clears a PR on a repo-root session and saves it', async () => {
    await useSessionStore.getState().assignSessionPR('p1', 'root', 42)
    expect(useSessionStore.getState().sessions[0].prNumber).toBe(42)
    expect(sessionApi.save).toHaveBeenCalledWith('p1', expect.arrayContaining([expect.objectContaining({ id: 'root', prNumber: 42 })]))
    await useSessionStore.getState().assignSessionPR('p1', 'root', null)
    expect('prNumber' in useSessionStore.getState().sessions[0]).toBe(false)
  })

  it('refuses a worktree session and unknown sessions', async () => {
    await expect(useSessionStore.getState().assignSessionPR('p1', 'wt', 42)).rejects.toThrow('no worktree')
    await expect(useSessionStore.getState().assignSessionPR('p1', 'ghost', 42)).rejects.toThrow('Session not found')
    expect(sessionApi.save).not.toHaveBeenCalled()
  })
})

describe('sessionStore.renameSession', () => {
  beforeEach(() => {
    ;(worktreeApi as any).renameBranch = vi.fn()
    ;(window as any).api.worktree.renameBranch = (worktreeApi as any).renameBranch
    useSessionStore.setState({
      currentProjectId: 'p1',
      sessions: [S('s1', { name: 'alpha', branchName: 'session/alpha' }), S('s2', { name: 'beta' })],
    } as any)
  })

  it('rejects an empty (whitespace-only) name', async () => {
    await expect(useSessionStore.getState().renameSession('p1', '/repo', 's1', '   '))
      .rejects.toThrow('Name cannot be empty')
  })

  it('rejects names with characters outside the allowed set', async () => {
    await expect(useSessionStore.getState().renameSession('p1', '/repo', 's1', 'has space'))
      .rejects.toThrow('Name can only contain letters, numbers, dots, dashes, underscores and slashes')
  })

  it('rejects renames of unknown sessions', async () => {
    await expect(useSessionStore.getState().renameSession('p1', '/repo', 'ghost', 'x'))
      .rejects.toThrow('Session not found')
  })

  it('rejects a name already used by another session', async () => {
    await expect(useSessionStore.getState().renameSession('p1', '/repo', 's1', 'beta'))
      .rejects.toThrow('Another session already uses this name')
  })

  it('returns early without touching git when the name is unchanged', async () => {
    await useSessionStore.getState().renameSession('p1', '/repo', 's1', 'alpha')
    expect(worktreeApi.renameBranch).not.toHaveBeenCalled()
    expect(sessionApi.save).not.toHaveBeenCalled()
  })

  it('renames the branch to session/<name> and persists the updated session', async () => {
    worktreeApi.renameBranch = vi.fn().mockResolvedValue({ newBranch: 'session/gamma' })
    ;(window as any).api.worktree.renameBranch = worktreeApi.renameBranch
    await useSessionStore.getState().renameSession('p1', '/repo', 's1', 'gamma')
    expect(worktreeApi.renameBranch).toHaveBeenCalledWith('/repo', '/wt/s1', 'session/alpha', 'session/gamma')
    const renamed = useSessionStore.getState().sessions.find((x) => x.id === 's1')!
    expect(renamed.name).toBe('gamma')
    expect(renamed.branchName).toBe('session/gamma')
    expect(sessionApi.save).toHaveBeenCalled()
  })

  it('keeps a custom branch on a local session and only renames the session', async () => {
    useSessionStore.setState({ sessions: [S('s1', { name: 'alpha', branchName: 'feature/mine' })] } as any)
    await useSessionStore.getState().renameSession('p1', '/repo', 's1', 'gamma')
    expect(worktreeApi.renameBranch).not.toHaveBeenCalled()
    expect(useSessionStore.getState().sessions[0]).toMatchObject({ name: 'gamma', branchName: 'feature/mine' })
    expect(sessionApi.save).toHaveBeenCalled()
  })

  it('never renames the branch of a cloud (or teleported) session', async () => {
    useSessionStore.setState({
      sessions: [S('s1', { name: 'alpha', branchName: 'session/alpha', cloud: { sessionId: 'session_1', url: 'u' } })],
    } as any)
    await useSessionStore.getState().renameSession('p1', '/repo', 's1', 'gamma')
    expect(worktreeApi.renameBranch).not.toHaveBeenCalled()
    expect(useSessionStore.getState().sessions[0]).toMatchObject({ name: 'gamma', branchName: 'session/alpha' })
  })

  it('trims surrounding whitespace before validating and renaming', async () => {
    worktreeApi.renameBranch = vi.fn().mockResolvedValue({ newBranch: 'session/neat' })
    ;(window as any).api.worktree.renameBranch = worktreeApi.renameBranch
    await useSessionStore.getState().renameSession('p1', '/repo', 's1', '  neat  ')
    expect(useSessionStore.getState().sessions.find((x) => x.id === 's1')!.name).toBe('neat')
  })

  it('accepts dots, dashes, underscores and slashes in names', async () => {
    worktreeApi.renameBranch = vi.fn().mockResolvedValue({ newBranch: 'session/feat/x-1.2_z' })
    ;(window as any).api.worktree.renameBranch = worktreeApi.renameBranch
    await useSessionStore.getState().renameSession('p1', '/repo', 's1', 'feat/x-1.2_z')
    expect(useSessionStore.getState().sessions.find((x) => x.id === 's1')!.name).toBe('feat/x-1.2_z')
  })
})

describe('sessionStore.setActiveSession', () => {
  beforeEach(() => {
    useSessionStore.setState({ currentProjectId: 'p1' } as any)
    useToastStore.setState({ toasts: [] })
  })

  it('activates the session, clears PR state and resets stash/detached bookkeeping', async () => {
    useSessionStore.setState({
      activePRNumber: 4,
      activeWorkspaceTab: 'pr',
      didStash: true,
      detachedWorktree: { worktreePath: '/wt/x', branch: 'b' },
    } as any)
    await useSessionStore.getState().setActiveSession('s1')
    const s = useSessionStore.getState()
    expect(s.activeSessionId).toBe('s1')
    expect(s.activePRNumber).toBeNull()
    expect(s.activeWorkspaceTab).toBe('agent')
    expect(s.didStash).toBe(false)
    expect(s.detachedWorktree).toBeNull()
    expect(gitApi.restoreWorktree).toHaveBeenCalledWith('/wt/x', 'b')
  })

  it('preserves main-branch mode without restoring the worktree', async () => {
    useSessionStore.setState({
      openedAsMainBranch: 's9',
      didStash: true,
      detachedWorktree: { worktreePath: '/wt/x', branch: 'b' },
    } as any)
    await useSessionStore.getState().setActiveSession('s1')
    const s = useSessionStore.getState()
    expect(s.activeSessionId).toBe('s1')
    expect(s.openedAsMainBranch).toBe('s9')
    expect(s.didStash).toBe(true)
    expect(s.detachedWorktree).toEqual({ worktreePath: '/wt/x', branch: 'b' })
    expect(gitApi.restoreWorktree).not.toHaveBeenCalled()
  })

  it('persists the selection in the project context', async () => {
    await useSessionStore.getState().setActiveSession('s1')
    expect(sessionApi.saveContext).toHaveBeenCalledWith('p1', expect.objectContaining({
      sessionId: 's1',
      prNumber: null,
    }))
  })

  it('does not persist a context when no project is current', async () => {
    useSessionStore.setState({ currentProjectId: null } as any)
    await useSessionStore.getState().setActiveSession('s1')
    expect(sessionApi.saveContext).not.toHaveBeenCalled()
  })

  it('toasts but still activates when restoring the detached worktree fails', async () => {
    useSessionStore.setState({
      detachedWorktree: { worktreePath: '/wt/x', branch: 'b' },
    } as any)
    gitApi.restoreWorktree.mockRejectedValue(new Error('locked'))
    await useSessionStore.getState().setActiveSession('s1')
    expect(useToastStore.getState().toasts[0]).toMatchObject({
      type: 'error',
      message: 'Failed to restore worktree branch: locked',
    })
    expect(useSessionStore.getState().activeSessionId).toBe('s1')
  })
})

describe('sessionStore.openPR / closePR', () => {
  const PR = { number: 5, headRefName: 'feat/x' } as any

  beforeEach(() => {
    useSessionStore.setState({ currentProjectId: 'p1', activeSessionId: 's1' } as any)
    useToastStore.setState({ toasts: [] })
  })

  it('switches to the pr tab without creating a worktree or checking anything out', async () => {
    await useSessionStore.getState().openPR('/repo', PR)
    const s = useSessionStore.getState()
    expect(s.activeSessionId).toBeNull()
    expect(s.activePRNumber).toBe(5)
    expect(s.activeWorkspaceTab).toBe('pr')
    expect(s.didStash).toBe(false)
    expect(s.detachedWorktree).toBeNull()
    // PRs are view-only: no worktree and no git operations at all.
    for (const fn of Object.values(worktreeApi)) expect(fn).not.toHaveBeenCalled()
    for (const fn of Object.values(gitApi)) expect(fn).not.toHaveBeenCalled()
    expect(useToastStore.getState().toasts).toHaveLength(0)
  })

  it('persists the PR number in the project context', async () => {
    await useSessionStore.getState().openPR('/repo', PR)
    expect(sessionApi.saveContext).toHaveBeenCalledWith('p1', expect.objectContaining({
      sessionId: null,
      prNumber: 5,
    }))
  })

  it('closePR clears the PR and persists without restoring', async () => {
    useSessionStore.setState({ activePRNumber: 5, activeSessionId: 's1' } as any)
    await useSessionStore.getState().closePR()
    expect(gitApi.restoreWorktree).not.toHaveBeenCalled()
    expect(useSessionStore.getState().activePRNumber).toBeNull()
    expect(sessionApi.saveContext).toHaveBeenCalledWith('p1', expect.objectContaining({
      sessionId: 's1',
      prNumber: null,
    }))
  })
})

describe('sessionStore.openAsMainBranch / returnToWorktree', () => {
  beforeEach(() => {
    useSessionStore.setState({
      currentProjectId: 'p1',
      sessions: [S('s1', { branchName: 'session/alpha' })],
    } as any)
    useToastStore.setState({ toasts: [] })
  })

  it('remembers the previous main branch and flags the session as opened-as-main', async () => {
    gitApi.status.mockResolvedValue({ current: 'main' })
    gitApi.checkout.mockResolvedValue({ stashed: true, detachedWorktree: '/wt/s1' })
    await useSessionStore.getState().openAsMainBranch('/repo', 's1')
    const s = useSessionStore.getState()
    expect(gitApi.checkout).toHaveBeenCalledWith('/repo', 'session/alpha')
    expect(s.openedAsMainBranch).toBe('s1')
    expect(s.previousMainBranch).toBe('main')
    expect(s.activeSessionId).toBe('s1')
    expect(s.activePRNumber).toBeNull()
    expect(s.didStash).toBe(true)
    expect(s.detachedWorktree).toEqual({ worktreePath: '/wt/s1', branch: 'session/alpha' })
  })

  it('is a no-op for unknown session ids', async () => {
    await useSessionStore.getState().openAsMainBranch('/repo', 'ghost')
    expect(gitApi.status).not.toHaveBeenCalled()
    expect(useSessionStore.getState().openedAsMainBranch).toBeNull()
  })

  it('toasts and leaves main-branch state untouched when the checkout throws', async () => {
    gitApi.status.mockResolvedValue({ current: 'main' })
    gitApi.checkout.mockRejectedValue(new Error('conflict'))
    await useSessionStore.getState().openAsMainBranch('/repo', 's1')
    expect(useToastStore.getState().toasts[0]).toMatchObject({ type: 'error', message: 'conflict' })
    expect(useSessionStore.getState().openedAsMainBranch).toBeNull()
  })

  it('returnToWorktree restores the main branch first, then the worktree, then clears state', async () => {
    const calls: string[] = []
    gitApi.checkout.mockImplementation(async (_repo: string, branch: string) => {
      calls.push(`checkout:${branch}`)
      return { stashed: false, detachedWorktree: null }
    })
    gitApi.restoreWorktree.mockImplementation(async (path: string) => {
      calls.push(`restore:${path}`)
    })
    useSessionStore.setState({
      openedAsMainBranch: 's1',
      previousMainBranch: 'main',
      detachedWorktree: { worktreePath: '/wt/s1', branch: 'session/alpha' },
      didStash: true,
    } as any)
    await useSessionStore.getState().returnToWorktree('/repo')
    expect(calls).toEqual(['checkout:main', 'restore:/wt/s1'])
    const s = useSessionStore.getState()
    expect(s.openedAsMainBranch).toBeNull()
    expect(s.previousMainBranch).toBeNull()
    expect(s.detachedWorktree).toBeNull()
    expect(s.didStash).toBe(false)
  })

  it('returnToWorktree skips the checkout when no previous branch was recorded', async () => {
    useSessionStore.setState({ openedAsMainBranch: 's1', previousMainBranch: null } as any)
    await useSessionStore.getState().returnToWorktree('/repo')
    expect(gitApi.checkout).not.toHaveBeenCalled()
    expect(useSessionStore.getState().openedAsMainBranch).toBeNull()
  })

  it('returnToWorktree toasts on checkout failure but still clears state', async () => {
    gitApi.checkout.mockRejectedValue(new Error('nope'))
    useSessionStore.setState({ openedAsMainBranch: 's1', previousMainBranch: 'main', didStash: true } as any)
    await useSessionStore.getState().returnToWorktree('/repo')
    expect(useToastStore.getState().toasts[0]).toMatchObject({
      type: 'error',
      message: 'Failed to restore main branch: nope',
    })
    expect(useSessionStore.getState().didStash).toBe(false)
  })
})

describe('sessionStore.clearActiveContext', () => {
  it('resets all selection and main-branch state and persists an empty context', async () => {
    useSessionStore.setState({
      currentProjectId: 'p1',
      activeSessionId: 's1',
      activePRNumber: 4,
      activeWorkspaceTab: 'pr',
      didStash: true,
      detachedWorktree: { worktreePath: '/wt/x', branch: 'b' },
      openedAsMainBranch: 's1',
      previousMainBranch: 'main',
    } as any)
    await useSessionStore.getState().clearActiveContext()
    const s = useSessionStore.getState()
    expect(gitApi.restoreWorktree).toHaveBeenCalledWith('/wt/x', 'b')
    expect(s.activeSessionId).toBeNull()
    expect(s.activePRNumber).toBeNull()
    expect(s.activeWorkspaceTab).toBe('agent')
    expect(s.didStash).toBe(false)
    expect(s.detachedWorktree).toBeNull()
    expect(s.openedAsMainBranch).toBeNull()
    expect(s.previousMainBranch).toBeNull()
    expect(sessionApi.saveContext).toHaveBeenCalledWith('p1', {
      sessionId: null,
      prNumber: null,
      openedAsMainBranch: null,
      previousMainBranch: null,
      detachedWorktree: null,
      didStash: false,
    })
  })

  it('skips context persistence when no project is current', async () => {
    useSessionStore.setState({ currentProjectId: null, activeSessionId: 's1' } as any)
    await useSessionStore.getState().clearActiveContext()
    expect(sessionApi.saveContext).not.toHaveBeenCalled()
    expect(useSessionStore.getState().activeSessionId).toBeNull()
  })
})

describe('sessionStore.openBranch / importWorktree', () => {
  beforeEach(() => {
    useSessionStore.setState({ currentProjectId: 'p1' } as any)
  })

  it('openBranch creates a worktree from the branch and activates the new session', async () => {
    worktreeApi.createFromBranch.mockResolvedValue({ path: '/wt/legacy', branch: 'feature/legacy' })
    await useSessionStore.getState().openBranch('p1', '/repo', 'feature/legacy', 'legacy-work')
    const s = useSessionStore.getState()
    expect(worktreeApi.createFromBranch).toHaveBeenCalledWith('/repo', 'legacy-work', 'feature/legacy')
    expect(s.sessions[0]).toMatchObject({
      name: 'legacy-work',
      branchName: 'feature/legacy',
      worktreePath: '/wt/legacy',
    })
    expect(s.activeSessionId).toBe(s.sessions[0].id)
    expect(s.activeWorkspaceTab).toBe('agent')
    expect(sessionApi.save).toHaveBeenCalled()
    expect(sessionApi.saveContext).toHaveBeenCalledWith('p1', expect.objectContaining({ sessionId: s.sessions[0].id }))
  })

  it('openBranch does not activate when the project changed mid-flight', async () => {
    worktreeApi.createFromBranch.mockResolvedValue({ path: '/wt/x', branch: 'b' })
    useSessionStore.setState({ currentProjectId: 'p2' } as any)
    await useSessionStore.getState().openBranch('p1', '/repo', 'b', 'n')
    expect(useSessionStore.getState().sessions).toEqual([])
  })

  it('importWorktree derives the session name from the directory basename', async () => {
    await useSessionStore.getState().importWorktree('p1', { path: '/repos/wt/my-feature', branch: 'feat/import' } as any)
    const s = useSessionStore.getState()
    expect(s.sessions[0]).toMatchObject({
      name: 'my-feature',
      branchName: 'feat/import',
      worktreePath: '/repos/wt/my-feature',
    })
    expect(s.activeSessionId).toBe(s.sessions[0].id)
  })

  it('importWorktree falls back to the branch name when the path ends with a slash', async () => {
    await useSessionStore.getState().importWorktree('p1', { path: '/repos/wt/', branch: 'feat/slashy' } as any)
    expect(useSessionStore.getState().sessions[0].name).toBe('feat/slashy')
  })
})

describe('sessionStore.queuePendingStartup', () => {
  it('overwrites any previously queued startup command', () => {
    useSessionStore.getState().queuePendingStartup('s1', 'first')
    useSessionStore.getState().queuePendingStartup('s2', 'second')
    expect(useSessionStore.getState().pendingStartup).toEqual({ sessionId: 's2', command: 'second' })
  })

  it('queued command is consumable by the matching session', () => {
    useSessionStore.getState().queuePendingStartup('s1', 'npm run dev')
    expect(useSessionStore.getState().consumePendingStartup('s1')).toBe('npm run dev')
  })

  it('consumePendingStartup returns null when nothing is queued', () => {
    expect(useSessionStore.getState().consumePendingStartup('s1')).toBeNull()
  })

  it('consumePendingFocus returns false when nothing is pending', () => {
    expect(useSessionStore.getState().consumePendingFocus('s1')).toBe(false)
  })
})

describe('sessionStore visual agents', () => {
  beforeEach(() => {
    useSessionStore.setState({ currentProjectId: 'p1', sessions: [S('s1'), S('s2')] } as any)
  })

  it('createSession queues the startup prompt for the Agent tab without any view field', async () => {
    worktreeApi.create.mockResolvedValue({ path: '/wt/new', branch: 'session/feat' })
    await useSessionStore.getState().createSession('p1', '/repo', 'feat', undefined, 'go')
    const created = useSessionStore.getState().sessions.find((s) => s.name === 'feat')!
    expect('agentView' in created).toBe(false)
    // The visual agent takes the startup prompt as its first message.
    expect(useSessionStore.getState().pendingStartup).toEqual({ sessionId: created.id, command: 'go' })
  })

  it('setSessionVisualAgent saves, updates and forgets the resume record per tab', async () => {
    const store = useSessionStore.getState()
    await store.setSessionVisualAgent('p1', 's1', 'agent', { claudeSessionId: 'cs-1', model: 'claude-opus-5-5' })
    await useSessionStore.getState().setSessionVisualAgent('p1', 's1', 'visual-agent:2', { claudeSessionId: 'cs-2', model: 'claude-haiku-5-5' })
    expect(useSessionStore.getState().sessions[0].visualAgents).toEqual({
      agent: { claudeSessionId: 'cs-1', model: 'claude-opus-5-5' },
      'visual-agent:2': { claudeSessionId: 'cs-2', model: 'claude-haiku-5-5' },
    })
    expect(sessionApi.save).toHaveBeenLastCalledWith('p1', useSessionStore.getState().sessions)

    // Same values: nothing to save.
    const saves = sessionApi.save.mock.calls.length
    await useSessionStore.getState().setSessionVisualAgent('p1', 's1', 'agent', { claudeSessionId: 'cs-1', model: 'claude-opus-5-5' })
    expect(sessionApi.save.mock.calls.length).toBe(saves)

    // A model change is recorded.
    await useSessionStore.getState().setSessionVisualAgent('p1', 's1', 'agent', { claudeSessionId: 'cs-1', model: 'claude-sonnet-5-5' })
    expect(useSessionStore.getState().sessions[0].visualAgents?.agent.model).toBe('claude-sonnet-5-5')

    await useSessionStore.getState().setSessionVisualAgent('p1', 's1', 'visual-agent:2', null)
    await useSessionStore.getState().setSessionVisualAgent('p1', 's1', 'agent', null)
    expect('visualAgents' in useSessionStore.getState().sessions[0]).toBe(false)
    // The other session is untouched.
    expect(useSessionStore.getState().sessions[1]).toEqual(S('s2'))
  })

  it('removeSession stops the session’s visual agents', async () => {
    const { useVisualAgentStore } = await import('../../../src/renderer/stores/visualAgentStore')
    const releaseSession = vi.fn().mockResolvedValue(undefined)
    const original = useVisualAgentStore.getState().releaseSession
    useVisualAgentStore.setState({ releaseSession } as any)
    vi.spyOn(useTerminalStore.getState(), 'killAllForSession').mockResolvedValue(undefined)
    try {
      await useSessionStore.getState().removeSession('p1', '/repo', 's1')
      expect(releaseSession).toHaveBeenCalledWith('s1')
    } finally {
      useVisualAgentStore.setState({ releaseSession: original } as any)
    }
  })
})

describe('sessionStore.createSession — cloud', () => {
  const cloudApi = { start: vi.fn(), create: vi.fn() }
  beforeEach(() => {
    cloudApi.start.mockReset()
    cloudApi.create.mockReset()
    ;(window as any).api.cloudSession = cloudApi
    worktreeApi.create.mockResolvedValue({ path: '/wt/fix', branch: 'session/fix' })
    useSessionStore.setState({ currentProjectId: 'p1' } as any)
    useCloudSessionStore.setState({ autoStart: {}, creates: {} })
  })

  it('saves the session as pending (no cloud id yet) and leaves creation to its Agent tab', async () => {
    await useSessionStore.getState().createSession('p1', '/repo', 'fix', 'main', ' fix the bug ', undefined, { location: 'cloud' })
    const [session] = useSessionStore.getState().sessions
    expect(session.location).toBe('cloud')
    expect(session.cloud).toBeUndefined()
    expect(session.cloudPending).toEqual({ task: 'fix the bug', branch: 'session/fix', createdAt: expect.any(String) })
    // The dialog no longer waits on the CLI: nothing cloud-side ran yet.
    expect(cloudApi.start).not.toHaveBeenCalled()
    expect(cloudApi.create).not.toHaveBeenCalled()
    expect(sessionApi.save).toHaveBeenCalled()
    expect(useSessionStore.getState().pendingStartup).toBeNull()
    expect(useCloudSessionStore.getState().consumeAutoStart(session.id)).toBe(true)
    expect(useCloudSessionStore.getState().consumeAutoStart(session.id)).toBe(false)
  })

  it('keeps the advanced cloud options (auto mode off, effort) on the pending session', async () => {
    await useSessionStore.getState().createSession('p1', '/repo', 'fix', 'main', 'fix the bug', undefined, {
      location: 'cloud',
      cloudAutoMode: false,
      cloudEffort: 'high',
    })
    const [session] = useSessionStore.getState().sessions
    expect(session.cloudPending).toEqual({
      task: 'fix the bug',
      branch: 'session/fix',
      autoMode: false,
      effort: 'high',
      createdAt: expect.any(String),
    })
  })

  it('saves Voice chat on the session itself, so it outlives the pending state', async () => {
    await useSessionStore.getState().createSession('p1', '/repo', 'fix', 'main', 'fix the bug', undefined, {
      location: 'cloud',
      cloudVoice: true,
    })
    const [session] = useSessionStore.getState().sessions
    expect(session.cloudVoice).toBe(true)
    expect(session.cloudPending).not.toHaveProperty('voice')
  })

  it('requires a task before creating anything', async () => {
    await expect(
      useSessionStore.getState().createSession('p1', '/repo', 'fix', 'main', '  ', undefined, { location: 'cloud' })
    ).rejects.toThrow(/needs a task/)
    expect(worktreeApi.create).not.toHaveBeenCalled()
  })

  it('a local create never touches the cloud API', async () => {
    await useSessionStore.getState().createSession('p1', '/repo', 'fix', 'main', 'go')
    expect(cloudApi.start).not.toHaveBeenCalled()
    const [session] = useSessionStore.getState().sessions
    expect(session.location).toBeUndefined()
    expect(session.cloudPending).toBeUndefined()
    expect(useCloudSessionStore.getState().autoStart).toEqual({})
    expect(useSessionStore.getState().pendingStartup).toEqual({ sessionId: expect.any(String), command: 'go' })
  })
})

describe('sessionStore.patchSession', () => {
  it('merges and persists', async () => {
    useSessionStore.setState({
      currentProjectId: 'p1',
      sessions: [{ id: 's1', name: 'a', branchName: 'b', worktreePath: '/w', projectId: 'p1', createdAt: '' }],
    } as any)
    await useSessionStore.getState().patchSession('p1', 's1', { location: 'local' })
    expect(useSessionStore.getState().sessions[0].location).toBe('local')
    expect(sessionApi.save).toHaveBeenCalledWith('p1', [expect.objectContaining({ id: 's1', location: 'local' })])
  })
})

describe('sessionStore repo-root agents', () => {
  beforeEach(() => {
    useSessionStore.setState({ currentProjectId: 'p1', sessions: [S('s1')], activeSessionId: 's1' } as any)
    useTerminalStore.setState({ terminals: {} })
  })

  it('creates an agent in the main checkout without a worktree and makes it active', async () => {
    await useSessionStore.getState().createRepoAgent('p1', '/repo')
    expect(worktreeApi.create).not.toHaveBeenCalled()
    const created = useSessionStore.getState().sessions.find((s) => s.repoRoot)!
    expect(created).toMatchObject({ name: 'agent-1', branchName: '', worktreePath: '/repo', projectId: 'p1', namePending: true })
    expect(useSessionStore.getState().activeSessionId).toBe(created.id)
    expect(useSessionStore.getState().activeWorkspaceTab).toBe('agent')
    expect(sessionApi.save).toHaveBeenCalledWith('p1', expect.arrayContaining([expect.objectContaining({ repoRoot: true })]))
  })

  it('picks the first free agent-N name', () => {
    expect(nextRepoAgentName([S('a', { name: 'agent-1' }), S('b', { name: 'agent-3' })] as any)).toBe('agent-2')
  })

  it('never removes the repo when a repo-root agent is deleted', async () => {
    useSessionStore.setState({ sessions: [S('r1', { repoRoot: true, branchName: '', worktreePath: '/repo' })], activeSessionId: 'r1' } as any)
    await useSessionStore.getState().removeSession('p1', '/repo', 'r1')
    expect(worktreeApi.remove).not.toHaveBeenCalled()
    expect(terminalApi.killSession).toHaveBeenCalledWith('r1')
    expect(useSessionStore.getState().sessions).toEqual([])
  })

  it('does not check anything out for "open as main branch"', async () => {
    useSessionStore.setState({ sessions: [S('r1', { repoRoot: true, branchName: '', worktreePath: '/repo' })] } as any)
    await useSessionStore.getState().openAsMainBranch('/repo', 'r1')
    expect(gitApi.checkout).not.toHaveBeenCalled()
    expect(useSessionStore.getState().openedAsMainBranch).toBeNull()
  })
})

describe('sessionStore.nameFromFirstMessage', () => {
  const pending = () => S('r1', { name: 'agent-1', repoRoot: true, branchName: '', worktreePath: '/repo', namePending: true })
  beforeEach(() => {
    useSessionStore.setState({ currentProjectId: 'p1', sessions: [pending(), S('s2', { name: 'Fix login' })] } as any)
    useProjectStore.setState({
      projects: [{ id: 'p1', name: 'acme', repoPath: '/repo', claudeAccountId: 'a1' }],
      claudeAccounts: [{ id: 'a1', label: 'Work', configDir: '/cfg/work' }],
    } as any)
  })
  const r1 = () => useSessionStore.getState().sessions.find((s) => s.id === 'r1')!

  it('renames a pending session to the suggested name, on the project account, and clears the flag', async () => {
    sessionApi.suggestName.mockResolvedValue({ name: 'review-pr-42', branch: null })
    await useSessionStore.getState().nameFromFirstMessage('r1', 'Review PR 42 please')
    expect(sessionApi.suggestName).toHaveBeenCalledWith('Review PR 42 please', '/cfg/work')
    expect(r1().name).toBe('review-pr-42')
    expect(r1()).not.toHaveProperty('namePending')
    expect(sessionApi.save).toHaveBeenCalledWith('p1', expect.arrayContaining([expect.objectContaining({ id: 'r1', name: 'review-pr-42' })]))
  })

  it('only names a session once', async () => {
    sessionApi.suggestName.mockResolvedValue({ name: 'first-task', branch: null })
    await useSessionStore.getState().nameFromFirstMessage('r1', 'first')
    await useSessionStore.getState().nameFromFirstMessage('r1', 'second')
    expect(sessionApi.suggestName).toHaveBeenCalledTimes(1)
    expect(r1().name).toBe('first-task')
  })

  it('never asks for sessions without the flag', async () => {
    await useSessionStore.getState().nameFromFirstMessage('s2', 'hello')
    expect(sessionApi.suggestName).not.toHaveBeenCalled()
  })

  it.each(['/init', '/clear', '  /init  ', '/model haiku'])('waits past %j for a real message, which then names it', async (command) => {
    await useSessionStore.getState().nameFromFirstMessage('r1', command)
    expect(sessionApi.suggestName).not.toHaveBeenCalled()
    expect(r1()).toMatchObject({ name: 'agent-1', namePending: true })

    sessionApi.suggestName.mockResolvedValue({ name: 'Add dark mode', branch: null })
    await useSessionStore.getState().nameFromFirstMessage('r1', 'add dark mode')
    expect(r1().name).toBe('Add dark mode')
    expect(r1()).not.toHaveProperty('namePending')
  })

  it('names from a slash command with arguments, sending the command too', async () => {
    sessionApi.suggestName.mockResolvedValue({ name: 'Babysit pr 178', branch: null })
    await useSessionStore.getState().nameFromFirstMessage('r1', '/babysit-pr 178')
    expect(sessionApi.suggestName).toHaveBeenCalledWith('/babysit-pr 178', '/cfg/work')
    expect(r1().name).toBe('Babysit pr 178')
  })

  it('makes the name unique against other sessions', async () => {
    sessionApi.suggestName.mockResolvedValue({ name: 'Fix login', branch: null })
    await useSessionStore.getState().nameFromFirstMessage('r1', 'fix the login')
    expect(r1().name).toBe('Fix login 2')
  })

  it('keeps a name the user picked while the suggestion was in flight', async () => {
    let resolve!: (v: { name: string; branch: null }) => void
    sessionApi.suggestName.mockReturnValue(new Promise((r) => (resolve = r)))
    const naming = useSessionStore.getState().nameFromFirstMessage('r1', 'do a thing')
    await useSessionStore.getState().renameSession('p1', '/repo', 'r1', 'mine')
    resolve({ name: 'suggested-name', branch: null })
    await naming
    expect(r1().name).toBe('mine')
    expect(r1()).not.toHaveProperty('namePending')
  })

  it('keeps the placeholder and stops asking when naming fails', async () => {
    sessionApi.suggestName.mockRejectedValue(new Error('claude not found'))
    await useSessionStore.getState().nameFromFirstMessage('r1', 'hello there')
    expect(r1().name).toBe('agent-1')
    expect(r1()).not.toHaveProperty('namePending')
  })
})

describe('sessionStore — naming a worktree session from its first prompt', () => {
  beforeEach(() => {
    useSessionStore.setState({ currentProjectId: 'p1', sessions: [] } as any)
    useProjectStore.setState({
      projects: [{ id: 'p1', name: 'acme', repoPath: '/repo', claudeAccountId: 'a1' }],
      claudeAccounts: [{ id: 'a1', label: 'Work', configDir: '/cfg/work' }],
    } as any)
    worktreeApi.create.mockImplementation(async (_r: string, _n: string, _b?: string, branch?: string) => ({ path: '/wt/x', branch }))
    worktreeApi.renameBranch.mockImplementation(async (_r: string, _w: string, oldBranch: string, newBranch: string) => ({ oldBranch, newBranch }))
    gitApi.listBranches.mockResolvedValue(['main'])
  })
  const only = () => useSessionStore.getState().sessions[0]

  it('starts a blank-named, blank-branch session on a placeholder, then renames both from the first message', async () => {
    await useSessionStore.getState().createSession('p1', '/repo', '', undefined, undefined, undefined, { autoBranch: true })
    const placeholder = only()
    expect(placeholder.name).toMatch(/^new-session-[0-9a-f]{6}$/)
    expect(placeholder.branchName).toBe(`session/${placeholder.name}`)
    expect(placeholder).toMatchObject({ namePending: true, branchPending: true, ownsBranch: true })
    expect(worktreeApi.create).toHaveBeenCalledWith('/repo', placeholder.name, undefined, placeholder.branchName)

    sessionApi.suggestName.mockResolvedValue({ name: 'Fix login redirect', branch: 'fix/login-redirect' })
    await useSessionStore.getState().nameFromFirstMessage(placeholder.id, 'the login redirect loops forever')
    expect(sessionApi.suggestName).toHaveBeenCalledWith('the login redirect loops forever', '/cfg/work')
    expect(worktreeApi.renameBranch).toHaveBeenCalledWith('/repo', '/wt/x', placeholder.branchName, 'fix/login-redirect', { placeholder: true })
    expect(only()).toMatchObject({ name: 'Fix login redirect', branchName: 'fix/login-redirect', worktreePath: '/wt/x' })
    expect(only()).not.toHaveProperty('namePending')
    expect(only()).not.toHaveProperty('branchPending')
  })

  it('names straight away from a startup prompt', async () => {
    sessionApi.suggestName.mockResolvedValue({ name: 'Add dark mode', branch: 'feat/dark-mode' })
    await useSessionStore.getState().createSession('p1', '/repo', '', undefined, 'add a dark mode toggle', undefined, { autoBranch: true })
    await vi.waitFor(() => expect(only().name).toBe('Add dark mode'))
    expect(only().branchName).toBe('feat/dark-mode')
    expect(useSessionStore.getState().pendingStartup?.command).toBe('add a dark mode toggle')
  })

  it('names from a startup slash command with arguments before the worktree exists', async () => {
    sessionApi.suggestName.mockResolvedValue({ name: 'Add dark mode', branch: 'feat/dark-mode' })
    const command = '/human-workflow add dark mode to settings'
    await useSessionStore.getState().createSession('p1', '/repo', '', undefined, command, undefined, { autoBranch: true })
    expect(sessionApi.suggestName).toHaveBeenCalledTimes(1)
    expect(sessionApi.suggestName).toHaveBeenCalledWith(command, '/cfg/work')
    expect(worktreeApi.create).toHaveBeenCalledWith('/repo', 'Add dark mode', undefined, 'feat/dark-mode')
    expect(useSessionStore.getState().pendingStartup?.command).toBe(command)
  })

  it('keeps its placeholders after a bare startup slash command, then renames both from the next message', async () => {
    await useSessionStore.getState().createSession('p1', '/repo', '', undefined, '/init', undefined, { autoBranch: true })
    expect(sessionApi.suggestName).not.toHaveBeenCalled()
    const placeholder = only()
    expect(placeholder).toMatchObject({ namePending: true, branchPending: true })

    sessionApi.suggestName.mockResolvedValue({ name: 'Fix login', branch: 'fix/login' })
    await useSessionStore.getState().nameFromFirstMessage(placeholder.id, 'fix the login')
    expect(worktreeApi.renameBranch).toHaveBeenCalledWith('/repo', '/wt/x', placeholder.branchName, 'fix/login', { placeholder: true })
    expect(only()).toMatchObject({ name: 'Fix login', branchName: 'fix/login' })
  })

  it('creates the worktree on the named branch before the agent starts, never renaming it later', async () => {
    // Renaming after the agent starts races it (it branches or pushes first).
    sessionApi.suggestName.mockResolvedValue({ name: 'Add dark mode', branch: 'feat/dark-mode' })
    await useSessionStore.getState().createSession('p1', '/repo', '', undefined, 'add a dark mode toggle', undefined, { autoBranch: true })
    expect(worktreeApi.create).toHaveBeenCalledWith('/repo', 'Add dark mode', undefined, 'feat/dark-mode')
    expect(worktreeApi.renameBranch).not.toHaveBeenCalled()
    expect(sessionApi.suggestName).toHaveBeenCalledTimes(1)
    expect(only()).not.toHaveProperty('namePending')
    expect(only()).not.toHaveProperty('branchPending')
  })

  it('names the branch up front even when the user typed a name', async () => {
    sessionApi.suggestName.mockResolvedValue({ name: 'Ignored', branch: 'fix/login' })
    await useSessionStore.getState().createSession('p1', '/repo', 'login', undefined, 'fix the login redirect', undefined, { autoBranch: true })
    expect(worktreeApi.create).toHaveBeenCalledWith('/repo', 'login', undefined, 'fix/login')
    expect(only()).toMatchObject({ name: 'login', branchName: 'fix/login' })
  })

  it('keeps a typed name and only names the branch', async () => {
    await useSessionStore.getState().createSession('p1', '/repo', 'login', undefined, undefined, undefined, { autoBranch: true })
    expect(only().name).toBe('login')
    expect(only().branchName).toMatch(/^session\/login-[0-9a-f]{6}$/)
    expect(only()).not.toHaveProperty('namePending')
    sessionApi.suggestName.mockResolvedValue({ name: 'Something else', branch: 'fix/login' })
    await useSessionStore.getState().nameFromFirstMessage(only().id, 'fix login')
    expect(only()).toMatchObject({ name: 'login', branchName: 'fix/login' })
  })

  it('keeps a typed branch and only names the session', async () => {
    await useSessionStore.getState().createSession('p1', '/repo', '', undefined, undefined, undefined, { branchName: 'mine/branch', autoBranch: false })
    expect(only().branchName).toBe('mine/branch')
    expect(only()).not.toHaveProperty('branchPending')
    sessionApi.suggestName.mockResolvedValue({ name: 'Do thing', branch: 'chore/do-thing' })
    await useSessionStore.getState().nameFromFirstMessage(only().id, 'do the thing')
    expect(worktreeApi.renameBranch).not.toHaveBeenCalled()
    expect(only()).toMatchObject({ name: 'Do thing', branchName: 'mine/branch' })
  })

  it('picks a free branch when the suggested one exists', async () => {
    gitApi.listBranches.mockResolvedValue(['main', 'fix/login', 'fix/login-2'])
    await useSessionStore.getState().createSession('p1', '/repo', '', undefined, undefined, undefined, { autoBranch: true })
    sessionApi.suggestName.mockResolvedValue({ name: 'Fix login', branch: 'fix/login' })
    await useSessionStore.getState().nameFromFirstMessage(only().id, 'fix login')
    expect(only().branchName).toBe('fix/login-3')
  })

  it('keeps the branch the main process reports when it refused to move a pushed placeholder', async () => {
    await useSessionStore.getState().createSession('p1', '/repo', '', undefined, undefined, undefined, { autoBranch: true })
    const placeholderBranch = only().branchName
    worktreeApi.renameBranch.mockResolvedValue({ oldBranch: placeholderBranch, newBranch: placeholderBranch })
    sessionApi.suggestName.mockResolvedValue({ name: 'Fix login', branch: 'fix/login' })
    await useSessionStore.getState().nameFromFirstMessage(only().id, 'fix login')
    expect(only()).toMatchObject({ name: 'Fix login', branchName: placeholderBranch })
    expect(only()).not.toHaveProperty('branchPending')
  })

  it('keeps the placeholders and stops asking when naming fails', async () => {
    await useSessionStore.getState().createSession('p1', '/repo', '', undefined, undefined, undefined, { autoBranch: true })
    const before = only()
    sessionApi.suggestName.mockRejectedValue(new Error('claude not found'))
    await useSessionStore.getState().nameFromFirstMessage(before.id, 'hello')
    expect(worktreeApi.renameBranch).not.toHaveBeenCalled()
    expect(only()).toMatchObject({ name: before.name, branchName: before.branchName })
    expect(only()).not.toHaveProperty('namePending')
    expect(only()).not.toHaveProperty('branchPending')
  })

  it('a manual rename moves the placeholder branch and stops the suggestion replacing either', async () => {
    await useSessionStore.getState().createSession('p1', '/repo', '', undefined, undefined, undefined, { autoBranch: true })
    await useSessionStore.getState().renameSession('p1', '/repo', only().id, 'my-name')
    expect(only()).toMatchObject({ name: 'my-name', branchName: 'session/my-name' })
    expect(only()).not.toHaveProperty('branchPending')
    worktreeApi.renameBranch.mockClear()
    await useSessionStore.getState().nameFromFirstMessage(only().id, 'fix login')
    expect(sessionApi.suggestName).not.toHaveBeenCalled()
    expect(worktreeApi.renameBranch).not.toHaveBeenCalled()
  })

  it('names a cloud session from its task before creating the worktree, and never renames it later', async () => {
    ;(window as any).api.cloudSession = { start: vi.fn(), create: vi.fn() }
    sessionApi.suggestName.mockResolvedValue({ name: 'Fix login', branch: 'fix/login' })
    await useSessionStore.getState().createSession('p1', '/repo', '', 'main', 'fix the login', undefined, { location: 'cloud', autoBranch: true })
    expect(worktreeApi.create).toHaveBeenCalledWith('/repo', 'Fix login', 'main', 'fix/login')
    expect(only()).toMatchObject({ name: 'Fix login', branchName: 'fix/login' })
    expect(only().cloudPending?.branch).toBe('fix/login')
    expect(only()).not.toHaveProperty('namePending')
    expect(only()).not.toHaveProperty('branchPending')
  })

  it('an orchestrator without a startup prompt keeps its placeholder branch (it is told its branch at start)', async () => {
    await useSessionStore.getState().createSession('p1', '/repo', '', undefined, undefined, undefined, { mode: 'orchestrator', autoBranch: true })
    expect(sessionApi.suggestName).not.toHaveBeenCalled()
    expect(only()).toMatchObject({ namePending: true, mode: 'orchestrator' })
    expect(only()).not.toHaveProperty('branchPending')
  })
})

describe('sessionStore.startSession (background create)', () => {
  const bg = () => useSessionStore.getState()

  beforeEach(() => {
    useSessionStore.setState({
      currentProjectId: 'p1',
      sessions: [S('s1')],
      activeSessionId: 's1',
      creatingSessions: [],
      backgroundSessionIds: [],
      backgroundStartups: {},
    } as any)
    gitApi.defaultBranch = vi.fn(async () => 'main')
    gitApi.listBranches.mockResolvedValue([])
    sessionApi.save.mockResolvedValue(undefined)
  })

  it('shows a loading card while the branch is made, then runs the session without taking focus', async () => {
    let finish!: (v: { path: string; branch: string }) => void
    worktreeApi.create.mockReturnValue(new Promise((r) => (finish = r)))
    const done = bg().startSession({
      projectId: 'p1',
      repoPath: '/repo',
      name: 'feat',
      startupCommand: 'add dark mode',
      options: { branchName: 'feat/dark' },
    })
    await vi.waitFor(() => expect(worktreeApi.create).toHaveBeenCalled())
    expect(bg().creatingSessions).toEqual([
      expect.objectContaining({ projectId: 'p1', label: 'feat', location: 'local', phase: 'branch' }),
    ])
    // The base branch was looked up in the background.
    expect(worktreeApi.create).toHaveBeenCalledWith('/repo', 'feat', 'main', 'feat/dark')
    finish({ path: '/wt/feat', branch: 'feat/dark' })
    await done
    const created = bg().sessions.find((s) => s.name === 'feat')!
    expect(bg().creatingSessions).toEqual([])
    expect(bg().activeSessionId).toBe('s1')
    expect(bg().backgroundSessionIds).toEqual([created.id])
    expect(bg().pendingStartup).toBeNull()
    // The hidden Agent tab takes the prompt as its first message.
    expect(bg().consumePendingStartup(created.id)).toBe('add dark mode')
    expect(bg().consumePendingStartup(created.id)).toBeNull()
  })

  it('opens the session when its loading card was clicked', async () => {
    let finish!: (v: { path: string; branch: string }) => void
    worktreeApi.create.mockReturnValue(new Promise((r) => (finish = r)))
    const done = bg().startSession({ projectId: 'p1', repoPath: '/repo', name: 'feat', baseBranch: 'main' })
    await vi.waitFor(() => expect(bg().creatingSessions).toHaveLength(1))
    bg().openWhenReady(bg().creatingSessions[0].id)
    finish({ path: '/wt/feat', branch: 'session/feat' })
    await done
    const created = bg().sessions.find((s) => s.name === 'feat')!
    expect(bg().activeSessionId).toBe(created.id)
    expect(bg().backgroundSessionIds).toEqual([])
  })

  it('keeps both sessions when two are started back to back', async () => {
    worktreeApi.create.mockImplementation(async (_repo: string, name: string) => ({ path: `/wt/${name}`, branch: `session/${name}` }))
    await Promise.all([
      bg().startSession({ projectId: 'p1', repoPath: '/repo', name: 'one', baseBranch: 'main', startupCommand: 'first' }),
      bg().startSession({ projectId: 'p1', repoPath: '/repo', name: 'two', baseBranch: 'main', startupCommand: 'second' }),
    ])
    const names = bg().sessions.map((s) => s.name).sort()
    expect(names).toEqual(['name-s1', 'one', 'two'])
    const lastSaved = sessionApi.save.mock.calls.at(-1)![1].map((s: any) => s.name).sort()
    expect(lastSaved).toEqual(['name-s1', 'one', 'two'])
    const one = bg().sessions.find((s) => s.name === 'one')!
    const two = bg().sessions.find((s) => s.name === 'two')!
    expect(bg().consumePendingStartup(one.id)).toBe('first')
    expect(bg().consumePendingStartup(two.id)).toBe('second')
  })

  it('leaves a failure on the card, with a toast, and never throws', async () => {
    worktreeApi.create.mockRejectedValue(new Error('branch exists'))
    await expect(
      bg().startSession({ projectId: 'p1', repoPath: '/repo', name: 'feat', baseBranch: 'main' })
    ).resolves.toBeUndefined()
    expect(bg().creatingSessions).toEqual([expect.objectContaining({ label: 'feat', error: 'branch exists' })])
    bg().dismissCreatingSession(bg().creatingSessions[0].id)
    expect(bg().creatingSessions).toEqual([])
  })

  it('labels the card from the task when there is no name', async () => {
    worktreeApi.create.mockReturnValue(new Promise(() => {}))
    void bg().startSession({ projectId: 'p1', repoPath: '/repo', name: '', baseBranch: 'main', startupCommand: 'Fix the login redirect\nand more' })
    await vi.waitFor(() => expect(bg().creatingSessions).toHaveLength(1))
    expect(bg().creatingSessions[0].label).toBe('Fix the login redirect')
  })
})

describe('sessionStore.followWorktreeBranches', () => {
  const base = {
    projectId: 'p1',
    createdAt: '2026-01-01T00:00:00.000Z',
    lastActiveAt: '2026-01-01T00:00:00.000Z',
  }
  beforeEach(() => {
    ;(worktreeApi as any).currentBranch = vi.fn()
  })

  it('points a local session at the branch the agent switched its worktree to', async () => {
    useSessionStore.setState({
      currentProjectId: 'p1',
      sessions: [{ ...base, id: 's1', name: 'Fix login', branchName: 'session/new-session-abc123', worktreePath: '/wt/s1', ownsBranch: true, branchPending: true }],
    } as any)
    ;(worktreeApi as any).currentBranch.mockResolvedValue('fix/login-redirect')
    await useSessionStore.getState().followWorktreeBranches('p1')
    const s = useSessionStore.getState().sessions[0]
    expect(s).toMatchObject({ branchName: 'fix/login-redirect', ownsBranch: false })
    expect(s).not.toHaveProperty('branchPending')
    expect(sessionApi.save).toHaveBeenCalledTimes(1)
  })

  it('leaves sessions alone when the worktree is on their branch, detached, or unreadable', async () => {
    useSessionStore.setState({
      currentProjectId: 'p1',
      sessions: [
        { ...base, id: 'same', name: 'a', branchName: 'fix/a', worktreePath: '/wt/a' },
        { ...base, id: 'detached', name: 'b', branchName: 'fix/b', worktreePath: '/wt/b' },
        { ...base, id: 'gone', name: 'c', branchName: 'fix/c', worktreePath: '/wt/c' },
      ],
    } as any)
    ;(worktreeApi as any).currentBranch.mockImplementation(async (p: string) => {
      if (p === '/wt/a') return 'fix/a'
      if (p === '/wt/b') return null
      throw new Error('not a git repo')
    })
    await useSessionStore.getState().followWorktreeBranches('p1')
    expect(sessionApi.save).not.toHaveBeenCalled()
  })

  it('skips repo-root agents and cloud sessions', async () => {
    useSessionStore.setState({
      currentProjectId: 'p1',
      sessions: [
        { ...base, id: 'root', name: 'agent-1', branchName: '', worktreePath: '/repo', repoRoot: true },
        { ...base, id: 'cloud', name: 'c', branchName: 'session/c', worktreePath: '/wt/c', location: 'cloud', cloud: { sessionId: 'session_x', url: 'u', branch: 'session/c' } },
      ],
    } as any)
    ;(worktreeApi as any).currentBranch.mockResolvedValue('something/else')
    await useSessionStore.getState().followWorktreeBranches('p1')
    expect((worktreeApi as any).currentBranch).not.toHaveBeenCalled()
    expect(sessionApi.save).not.toHaveBeenCalled()
  })
})
