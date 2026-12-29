import {
  mockProjects,
  mockAccounts,
  mockSessions,
  mockCommits,
  mockFileDiffs,
  mockWorkingFiles,
  mockUnifiedDiff,
  mockPullRequests,
  mockDeskPRs,
  mockDeskTickets,
  mockDeskProjects,
  mockPRDetailFor,
  mockPRFiles,
  mockPRConversationComments,
  mockPRChecksFor,
  mockPRReviewThreads,
  mockPRComments,
  mockPRCommits,
  mockSessionUsages,
  mockUsageStats,
  mockPlanUsage,
  mockTokenUsage,
  mockNotes,
  mockFileTree,
  mockFileTreeSrc,
  mockFileTreeRenderer,
  mockFileContent,
  mockTerminalOutput,
  mockButtons,
  mockButtonGroups,
  mockStartupPrompts,
  mockReviewLoopSettings,
  mockReviewLoopRunning,
} from './mockData'
import { demoVisualAgentSnapshot } from '../src/renderer/components/visual-agent/__fixtures__/demo'
import type {
  VisualAgentEvent,
  VisualAgentFrame,
  VisualAgentSnapshot,
  VisualAgentStartOptions,
} from '../src/shared/visual-agent'
import { DEFAULT_VISUAL_AGENT_MODEL } from '../src/shared/visual-agent'
import type { ClaudeEffort, Session, TokenUsageRequest } from '../src/shared/types'

// Collect terminal.onData callbacks so we can push fake output
const terminalDataCallbacks: Array<(terminalId: string, data: string) => void> = []

/** A fake PTY that prints `lines` and returns its terminal id. */
function mockPty(lines: string[]): string {
  const terminalId = `mock-term-${++terminalCounter}`
  setTimeout(() => {
    lines.forEach((line, i) =>
      setTimeout(() => {
        for (const cb of terminalDataCallbacks) cb(terminalId, line)
      }, i * 80)
    )
  }, 200)
  return terminalId
}
const terminalExitCallbacks: Array<(terminalId: string, exitCode: number) => void> = []
let terminalCounter = 0
const cloudCreateCallbacks: Array<(state: any) => void> = []
const cloudTeleportCallbacks: Array<(state: any) => void> = []

function noop() { return () => {} }

// Scheduler mock state. Mirrors src/main/services/scheduler.service.ts but
// simpler: stores in-memory, broadcasts via callbacks, fires via setTimeout.
// Exposed on window for Playwright assertions.
type QueuedSession = {
  id: string
  projectId: string
  name: string
  baseBranch?: string
  startupPrompt: string
  scheduledFor: number
  createdAt: string
}
type QueuedMessage = {
  id: string
  sessionId: string
  message: string
  scheduledFor: number
  createdAt: string
  reason: 'usage-reset' | 'manual'
}
const queuedSessions: QueuedSession[] = []
const queuedMessages: QueuedMessage[] = []
const sessionsUpdateListeners: Array<(list: QueuedSession[]) => void> = []
const messagesUpdateListeners: Array<(list: QueuedMessage[]) => void> = []
const fireSessionListeners: Array<(item: QueuedSession) => void> = []
const fireMessageListeners: Array<(item: QueuedMessage) => void> = []
const sessionTimers = new Map<string, ReturnType<typeof setTimeout>>()
const messageTimers = new Map<string, ReturnType<typeof setTimeout>>()

function broadcastQueuedSessions() {
  for (const cb of sessionsUpdateListeners) cb([...queuedSessions])
}
function broadcastQueuedMessages() {
  for (const cb of messagesUpdateListeners) cb([...queuedMessages])
}
function scheduleSessionFire(item: QueuedSession) {
  const t = sessionTimers.get(item.id)
  if (t) clearTimeout(t)
  const delay = Math.max(0, item.scheduledFor - Date.now())
  sessionTimers.set(
    item.id,
    setTimeout(() => {
      const idx = queuedSessions.findIndex((s) => s.id === item.id)
      if (idx < 0) return
      const [fired] = queuedSessions.splice(idx, 1)
      sessionTimers.delete(item.id)
      broadcastQueuedSessions()
      for (const cb of fireSessionListeners) cb(fired)
    }, delay)
  )
}
function scheduleMessageFire(item: QueuedMessage) {
  const t = messageTimers.get(item.id)
  if (t) clearTimeout(t)
  const delay = Math.max(0, item.scheduledFor - Date.now())
  messageTimers.set(
    item.id,
    setTimeout(() => {
      const idx = queuedMessages.findIndex((m) => m.id === item.id)
      if (idx < 0) return
      const [fired] = queuedMessages.splice(idx, 1)
      messageTimers.delete(item.id)
      broadcastQueuedMessages()
      for (const cb of fireMessageListeners) cb(fired)
    }, delay)
  )
}

// Surface terminal write calls to Playwright for assertions on prompt
// injection. Keys by terminalId; arrays append in arrival order.
const terminalWrites: Array<{ terminalId: string; data: string }> = []
;(window as any).__terminalWrites = terminalWrites
;(window as any).__queuedSessions = queuedSessions
;(window as any).__queuedMessages = queuedMessages

/** The one mock patch, repeated for each file as a whole-branch diff would. */
const mockFullDiff = (paths = mockPRFiles.map((f) => f.path)) =>
  paths
    .map((p) => mockUnifiedDiff.replaceAll('src/renderer/components/pullrequests/PRReviewPanel.tsx', p))
    .join('\n')

// Build the mock window.api matching src/preload/index.ts
// Visual Agent mock: an in-memory snapshot per agent plus frame listeners, so
// the chat UI can be driven in Storybook / e2e without a real claude process.
const visualAgentListeners = new Set<(agentId: string, frame: VisualAgentFrame) => void>()
const visualAgentSnapshots = new Map<string, VisualAgentSnapshot>()
function vaEmit(agentId: string, frame: VisualAgentFrame) {
  const snap = visualAgentSnapshots.get(agentId)
  if (snap) {
    if (frame.t === 'event') snap.events.push(frame.event)
    else if (frame.t === 'state') {
      snap.state = frame.state
      snap.turnStartedAt = frame.turnStartedAt
    } else if (frame.t === 'session') snap.model = frame.model
    else if (frame.t === 'forks') snap.forks = frame.forks
    else if (frame.t === 'cloud-status') snap.cloudStatus = frame.status
    else if (frame.t === 'partial') snap.partial = frame.text ? { messageId: frame.messageId, threadId: frame.threadId, text: frame.text } : null
  }
  for (const cb of visualAgentListeners) cb(agentId, frame)
}
function vaEvent(agentId: string, body: Record<string, unknown>, threadId = 'main'): VisualAgentEvent {
  const snap = visualAgentSnapshots.get(agentId)
  const seq = snap ? snap.events.length : 0
  return { uuid: `mock-${agentId}-${seq}-${Math.random().toString(36).slice(2, 8)}`, seq, threadId, at: new Date().toISOString(), ...body } as VisualAgentEvent
}
// Surface visual-agent starts and sent messages to Playwright, so e2e tests can
// assert a startup prompt reached the Agent tab.
const visualAgentStarts: VisualAgentStartOptions[] = []
const visualAgentSends: Array<{ agentId: string; text: string; attachments?: Array<{ name: string; type: string; size: number }> }> = []
;(window as any).__visualAgentStarts = visualAgentStarts
;(window as any).__visualAgentSends = visualAgentSends

/** A user turn plus a streamed mock reply. */
function vaReply(agentId: string, text: string) {
  const turnStartedAt = new Date().toISOString()
  vaEmit(agentId, { t: 'event', event: vaEvent(agentId, { kind: 'text', role: 'user', text }) })
  vaEmit(agentId, { t: 'state', state: 'running', turnStartedAt })
  const reply = `This is a mock reply to: **${text.slice(0, 80)}**. In the real app Claude Code would answer here, streaming token by token.`
  vaStream(agentId, reply, () => {
    vaEmit(agentId, { t: 'event', event: vaEvent(agentId, { kind: 'text', role: 'assistant', text: reply }) })
    vaEmit(agentId, {
      t: 'event',
      event: vaEvent(agentId, { kind: 'result', ok: true, costUsd: 0.0123, durationMs: 1800, usage: { input: 12, output: 48, cacheRead: 9000, cacheWrite: 0 }, text: reply }),
    })
    vaEmit(agentId, { t: 'state', state: 'idle', turnStartedAt: null })
  })
}

function vaStream(agentId: string, text: string, done: () => void) {
  const messageId = `msg_mock_${Date.now()}`
  const words = text.split(/(?<= )/)
  let acc = ''
  words.forEach((w, i) => {
    setTimeout(() => {
      acc += w
      vaEmit(agentId, { t: 'partial', messageId, threadId: 'main', text: acc })
      if (i === words.length - 1) {
        vaEmit(agentId, { t: 'partial', messageId, threadId: 'main', text: '' })
        done()
      }
    }, 300 + i * 40)
  })
}

export const mockApi = {
  /** Story-only helpers, reached through window.api so stories need no mock imports. */
  __mock: {
    demoVisualAgentSnapshot,
    /** A fake PTY that prints `lines`; returns its terminal id. */
    pty: mockPty,
  },

  git: {
    status: async () => ({ current: 'session/add-pr-review', tracking: 'origin/session/add-pr-review', files: [] }),
    log: async () => mockCommits,
    diff: async () => mockFileDiffs,
    fileDiff: async () => mockUnifiedDiff,
    checkout: async () => ({ stashed: false }),
    restoreWorktree: async () => {},
    workingFiles: async () => mockWorkingFiles,
    workingFileDiff: async () => mockUnifiedDiff,
    showFile: async () => mockFileContent,
    showFileBase64: async () => btoa(unescape(encodeURIComponent(mockFileContent))),
    commitStatuses: async () => ({ unpushedHashes: ['a1b2c3d', 'e4f5g6h'], newBranchHashes: mockCommits.slice(0, 5).map((c) => c.hash) }),
    push: async () => {},
    openPR: async () => {},
    listBranches: async () => ['main', 'session/add-pr-review', 'session/fix-terminal-resize', 'session/usage-tracking', 'session/editor-view'],
    defaultBranch: async () => 'main',
    mergeCheck: async () => ({ hasConflicts: false }),
    merge: async () => {},
    compareFiles: async () => mockPRFiles,
    compareDiff: async () => mockFullDiff(),
    compareCommits: async () => mockCommits.slice(0, 5),
    commitFullDiff: async () => mockFullDiff(),
    workingFilesPR: async () =>
      mockWorkingFiles.map((f) => ({ path: f.filePath, status: f.status, additions: f.insertions, deletions: f.deletions })),
    workingDiff: async () => mockFullDiff(mockWorkingFiles.map((f) => f.filePath)),
    revealFile: async () => {},
    stageFile: async () => {},
    unstageFile: async () => {},
    stashFile: async () => {},
    discardFile: async () => {},
  },

  worktree: {
    create: async (_repoPath: string, sessionName: string, _baseBranch?: string, branchName?: string) => ({
      path: '/mock/worktree',
      branch: branchName || `session/${sessionName}`,
    }),
    list: async () => [],
    remove: async () => ({ removed: [], failed: [] }),
    createFromBranch: async () => ({ path: '/mock/worktree', branch: 'session/new' }),
    // A mock worktree is on its session's own branch, as a real one is unless
    // the agent switched it (which the sidebar's PR poll would then follow).
    currentBranch: async (worktreePath: string) => {
      const all = [
        ...Object.values(((globalThis as any).__mockSessions ?? {}) as Record<string, Session[]>),
        ...Object.values(mockSessions as Record<string, Session[]>),
      ].flat()
      return all.find((s) => s.worktreePath === worktreePath)?.branchName || null
    },
    deleteLocalBranch: async () => {},
    deleteRemoteBranch: async () => {},
    renameBranch: async (_repoPath: string, _worktreePath: string, oldBranch: string, newBranch: string) => ({ oldBranch, newBranch }),
  },

  terminal: {
    spawn: async (sessionId: string) => {
      const terminalId = `mock-term-${++terminalCounter}`
      // Push fake output after a short delay
      setTimeout(() => {
        for (let i = 0; i < mockTerminalOutput.length; i++) {
          setTimeout(() => {
            for (const cb of terminalDataCallbacks) {
              cb(terminalId, mockTerminalOutput[i])
            }
          }, i * 80) // stagger output for realism
        }
      }, 300)
      return terminalId
    },
    write: async (terminalId: string, data: string) => {
      terminalWrites.push({ terminalId, data })
    },
    resize: async () => {},
    kill: async () => {},
    onData: (callback: (terminalId: string, data: string) => void) => {
      terminalDataCallbacks.push(callback)
      return () => {
        const idx = terminalDataCallbacks.indexOf(callback)
        if (idx >= 0) terminalDataCallbacks.splice(idx, 1)
      }
    },
    onExit: (callback: (terminalId: string, exitCode: number) => void) => {
      terminalExitCallbacks.push(callback)
      return () => {
        const idx = terminalExitCallbacks.indexOf(callback)
        if (idx >= 0) terminalExitCallbacks.splice(idx, 1)
      }
    },
    killSession: async () => {},
    getRecoveryList: async () => [],
  },

  notification: {
    show: async () => {},
    getPort: async () => null,
    triggerForSession: async () => {},
    onSessionStatus: () => noop(),
    onFocusRequest: () => noop(),
    onCloudWebNotification: () => noop(),
    relayCloudNotification: async () => {},
    registerSession: async () => {},
    unregisterSession: async () => {},
    setBadge: async () => {},
  },

  project: {
    list: async () => mockProjects,
    add: async () => mockProjects,
    remove: async () => mockProjects,
    reorder: async () => mockProjects,
    selectFolder: async () => null,
    update: async (project: (typeof mockProjects)[number]) => {
      const i = mockProjects.findIndex((p) => p.id === project.id)
      if (i >= 0) mockProjects[i] = project
      return [...mockProjects]
    },
  },

  account: {
    list: async () => mockAccounts,
    save: async () => {},
    authStatus: async () => ({ email: 'dev@example.com', orgName: null }),
    authSpawn: async () => 'mock-auth-id',
    authKill: async () => {},
    onAuthData: () => noop(),
    onAuthExit: () => noop(),
  },

  prDesk: (() => {
    const parkedByProject: Record<string, number[]> = {}
    return {
      list: async () => mockDeskPRs,
      tickets: async () => ({ configured: true, tickets: mockDeskTickets, projects: mockDeskProjects }),
      getParked: async (projectId: string) => parkedByProject[projectId] ?? [],
      setParked: async (projectId: string, numbers: number[]) => {
        parkedByProject[projectId] = numbers
      },
      openExternal: async () => {},
    }
  })(),

  github: {
    listRepoLabels: async () => [
      { name: 'bug', color: 'd73a4a' },
      { name: 'enhancement', color: 'a2eeef' },
      { name: 'documentation', color: '0075ca' },
      { name: 'help wanted', color: '008672' },
    ],
    listPRs: async () => mockPullRequests,
    getCurrentUser: async () => 'alice',
    getSeenPRs: async () => [],
    markPRSeen: async () => {},
    getDiff: async () => mockUnifiedDiff,
    getFilePatch: async () => mockUnifiedDiff,
    getFiles: async () => mockPRFiles,
    getComments: async () => mockPRComments,
    createComment: async () => mockPRComments[0],
    submitReview: async () => {},
    getMergeability: async (_repo: string, n: number) => ({
      mergeable: n === 35 ? ('CONFLICTING' as const) : ('MERGEABLE' as const),
    }),
    merge: async () => {},
    getDetail: async (_repo: string, n: number) => mockPRDetailFor(n),
    getConversationComments: async () => mockPRConversationComments,
    getChecks: async (_repo: string, n: number) => mockPRChecksFor(n),
    getViewedFiles: async () => [],
    setViewedFiles: async () => {},
    getCommits: async () => mockPRCommits,
    getCommitDiff: async () => mockUnifiedDiff,
    getReviewThreads: async () => mockPRReviewThreads,
    getFileBlob: async () => mockFileContent,
  },

  session: {
    /**
     * Stories can pin a project's session list with
     * `(window as any).__mockSessions = { [projectId]: sessions }` before mount.
     */
    list: async (projectId: string) =>
      (globalThis as any).__mockSessions?.[projectId] ?? mockSessions[projectId] ?? [],
    save: async () => {},
    touch: async () => {},
    dispose: async () => {},
    saveContext: async () => {},
    /** Stories pin what was open last with `window.__mockContexts = { [projectId]: context }`. */
    getContext: async (projectId: string) => (globalThis as any).__mockContexts?.[projectId] ?? null,
    suggestName: async () => ({ name: 'Fix login redirect', branch: 'fix/login-redirect' }),
  },

  notes: {
    list: async () => mockNotes,
    save: async () => {},
    delete: async () => {},
  },

  usage: {
    getSession: async (id: string) => mockSessionUsages[id] ?? null,
    getStats: async () => mockUsageStats,
    getPlan: async () => ({ ...mockPlanUsage, fetchedAt: Date.now() }),
    getTokens: async ({ projectId, since }: TokenUsageRequest) => mockTokenUsage(projectId, since),
    onSessionUpdate: () => noop(),
    onLimitReached: () => noop(),
  },

  file: {
    listDir: async (dirPath: string) => {
      if (dirPath.endsWith('/src')) return mockFileTreeSrc
      if (dirPath.endsWith('/renderer')) return mockFileTreeRenderer
      return mockFileTree
    },
    read: async () => mockFileContent,
    write: async () => {},
    create: async () => {},
    stat: async () => ({ size: 1234, exists: true }),
    move: async () => {},
    trash: async () => {},
    readBase64: async () => btoa('<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96"><circle cx="48" cy="48" r="40" fill="#7aa2f7"/></svg>'),
    watch: async () => {},
    unwatch: async () => {},
    onChanged: () => noop(),
  },

  sandboxer: {
    checkConfig: async (repoPath: string) => ({
      path: `${repoPath}/sandboxer.yaml`,
      exists: true,
      gitState: 'ignored' as const,
      cliVersion: '0.1.0',
    }),
    status: async (worktreePath: string) => [
      {
        project: 'acme',
        slug: 'new-feature',
        branch: 'session/new-feature',
        worktree: worktreePath,
        state: 'running',
        container: 'sandboxer-acme-new-feature',
        ttl: '43200',
        urls: {
          app: 'https://new-feature--app--acme.sbx.localhost',
          admin: 'https://new-feature--admin--acme.sbx.localhost',
          storybook: 'https://new-feature--storybook--acme.sbx.localhost',
          api: 'https://new-feature--api--acme.sbx.localhost',
        },
        links: { app: 'ready' as const, admin: 'starting' as const, storybook: 'not-built' as const, api: 'ready' as const },
      },
    ],
    stop: async () => {},
    start: async () => {},
    down: async () => ({ removed: ['acme/new-feature'], failed: [] }),
    openUrl: async () => {},
    up: async (_repoPath: string, worktreePath: string) => ({
      worktreePath,
      title: 'Starting sandbox',
      state: 'running' as const,
      lines: ['$ sandboxer up', '==> Building sandboxer/acme:f6eb644f49b7'],
      step: 'Building sandboxer/acme:f6eb644f49b7',
      startedAt: new Date().toISOString(),
    }),
    build: async (sandbox: { worktree: string }, label: string) => ({
      worktreePath: sandbox.worktree,
      title: `Building ${label}`,
      state: 'running' as const,
      lines: [],
      step: null,
      startedAt: new Date().toISOString(),
    }),
    job: async () => null,
    cancelJob: async () => {},
    onJobEvent: () => () => {},
  },

  agentBrowser: {
    openExternal: async (url: string) => {
      window.open(url, '_blank', 'noopener')
    },
    onOpenLink: () => () => {},
  },

  button: {
    list: async () => mockButtons,
    save: async () => {},
    groupList: async () => mockButtonGroups,
    groupSave: async () => {},
    execute: async () => {
      const terminalId = `mock-btn-term-${++terminalCounter}`
      // Mirror the real terminal.spawn behaviour — emit fake output so the
      // renderer's `>`-detection-then-write helper sees a prompt and fires.
      // Used by both custom buttons and the queued-session fire flow.
      setTimeout(() => {
        for (let i = 0; i < mockTerminalOutput.length; i++) {
          setTimeout(() => {
            for (const cb of terminalDataCallbacks) {
              cb(terminalId, mockTerminalOutput[i])
            }
          }, i * 80)
        }
      }, 300)
      return terminalId
    },
  },

  startupPrompt: {
    list: async (projectId: string) => mockStartupPrompts[projectId] ?? [],
    save: async () => {},
  },

  dictation: {
    isDictatedPaste: async () => false,
  },

  visualAgent: {
    start: async (opts: VisualAgentStartOptions): Promise<VisualAgentSnapshot> => {
      visualAgentStarts.push(opts)
      let snap = visualAgentSnapshots.get(opts.agentId)
      if (!snap) {
        // A fresh agent idles on its empty state (deterministic for visual
        // baselines); stories that want the demo conversation seed it.
        snap = {
          agentId: opts.agentId,
          claudeSessionId: `mock-claude-${opts.agentId}`,
          model: opts.model ?? DEFAULT_VISUAL_AGENT_MODEL,
          state: 'idle',
          events: [],
          partial: null,
          usage: null,
          forks: [],
          turnStartedAt: null,
          // A cloud-backed agent reads the session from claude.ai: the mock one
          // comes with the demo conversation, and its link is always fine.
          ...(opts.cloud
            ? { claudeSessionId: null, events: demoVisualAgentSnapshot(opts.agentId).events, cloudStatus: { kind: 'live' as const } }
            : {}),
        }
        visualAgentSnapshots.set(opts.agentId, snap)
        const prompt = opts.initialPrompt
        if (prompt) setTimeout(() => vaReply(opts.agentId, prompt), 50)
      }
      return { ...snap, events: [...snap.events], forks: [...snap.forks] }
    },
    send: async (agentId: string, text: string, attachments?: Array<{ name: string; type: string; size: number }>) => {
      visualAgentSends.push({ agentId, text, ...(attachments ? { attachments: attachments.map(({ name, type, size }) => ({ name, type, size })) } : {}) })
      vaReply(agentId, attachments?.length ? `${text}\n\n${attachments.map((a) => `[Attached file: /tmp/crucible-code-attachments/${agentId}/mock00-0-${a.name}]`).join('\n')}`.trim() : text)
    },
    interrupt: async (agentId: string) => {
      vaEmit(agentId, { t: 'event', event: vaEvent(agentId, { kind: 'note', source: 'interrupt', label: 'Interrupted', text: '[Request interrupted by user]' }) })
      vaEmit(agentId, { t: 'state', state: 'idle', turnStartedAt: null })
    },
    stop: async (agentId: string) => {
      vaEmit(agentId, { t: 'state', state: 'done', turnStartedAt: null })
    },
    answer: async (agentId: string, requestId: string, decision: 'allow' | 'always' | 'deny') => {
      vaEmit(agentId, { t: 'event', event: vaEvent(agentId, { kind: 'ask-result', id: requestId, decision }) })
      const snap = visualAgentSnapshots.get(agentId)
      const ask = snap?.events.find((e) => e.kind === 'ask' && e.id === requestId)
      const toolId = ask && ask.kind === 'ask' ? ask.toolUseId : ''
      vaEmit(agentId, { t: 'state', state: 'running', turnStartedAt: new Date().toISOString() })
      setTimeout(() => {
        if (toolId) {
          vaEmit(agentId, {
            t: 'event',
            event: vaEvent(agentId, decision === 'deny'
              ? { kind: 'tool-result', id: toolId, ok: false, text: 'Denied from CodeCrucible.' }
              : { kind: 'tool-result', id: toolId, ok: true, text: 'To github.com:acme/acme-web.git\n * [new branch]  fix/safari-signin -> fix/safari-signin' }),
          })
        }
        const text = decision === 'deny' ? "OK, I won't push. The fix is committed locally." : 'Pushed `fix/safari-signin` to origin.'
        vaEmit(agentId, { t: 'event', event: vaEvent(agentId, { kind: 'text', role: 'assistant', text }) })
        vaEmit(agentId, { t: 'event', event: vaEvent(agentId, { kind: 'result', ok: true, costUsd: 0.02, durationMs: 2100, usage: null, text }) })
        vaEmit(agentId, { t: 'state', state: 'idle', turnStartedAt: null })
      }, 600)
    },
    setModel: async (agentId: string, model: string) => {
      const snap = visualAgentSnapshots.get(agentId)
      vaEmit(agentId, { t: 'session', claudeSessionId: snap?.claudeSessionId ?? '', model })
    },
    setEffort: async (agentId: string, effort: ClaudeEffort | null) => {
      vaEmit(agentId, { t: 'effort', effort })
    },
    fork: async (agentId: string, question: string) => {
      const snap = visualAgentSnapshots.get(agentId)
      const forkId = `fork-mock-${Date.now()}`
      const fork = { id: forkId, question, startedAt: new Date().toISOString(), afterSeq: snap?.events.length ?? 0, state: 'running' as const, events: [] as VisualAgentEvent[] }
      const forks = () => visualAgentSnapshots.get(agentId)?.forks ?? []
      vaEmit(agentId, { t: 'forks', forks: [...forks(), fork] })
      setTimeout(() => {
        const answer: VisualAgentEvent = { uuid: `${forkId}-0`, seq: 0, threadId: 'main', at: new Date().toISOString(), kind: 'text', role: 'assistant', text: `(mock side answer) Good question — "${question.slice(0, 60)}". From the conversation so far, I'd check the relevant file before changing anything.` }
        const result: VisualAgentEvent = { uuid: `${forkId}-1`, seq: 1, threadId: 'main', at: new Date().toISOString(), kind: 'result', ok: true, costUsd: 0.004, durationMs: 1200, usage: null, text: '' }
        vaEmit(agentId, { t: 'fork-event', forkId, event: answer })
        vaEmit(agentId, { t: 'fork-event', forkId, event: result })
        vaEmit(agentId, { t: 'forks', forks: forks().map((f) => (f.id === forkId ? { ...f, state: 'done' as const, events: [answer, result] } : f)) })
      }, 900)
      return { forkId }
    },
    forkSend: async (agentId: string, forkId: string, text: string) => {
      const forks = () => visualAgentSnapshots.get(agentId)?.forks ?? []
      const fork = forks().find((f) => f.id === forkId)
      if (!fork) return
      const n = fork.events.length
      const asked: VisualAgentEvent = { uuid: `${forkId}-${n}`, seq: n, threadId: 'main', at: new Date().toISOString(), kind: 'text', role: 'user', text }
      vaEmit(agentId, { t: 'fork-event', forkId, event: asked })
      vaEmit(agentId, { t: 'forks', forks: forks().map((f) => (f.id === forkId ? { ...f, state: 'running' as const, events: [...f.events, asked] } : f)) })
      setTimeout(() => {
        const answer: VisualAgentEvent = { uuid: `${forkId}-${n + 1}`, seq: n + 1, threadId: 'main', at: new Date().toISOString(), kind: 'text', role: 'assistant', text: `(mock follow-up) On "${text.slice(0, 60)}": still answering from the conversation as it stood when you asked aside.` }
        const result: VisualAgentEvent = { uuid: `${forkId}-${n + 2}`, seq: n + 2, threadId: 'main', at: new Date().toISOString(), kind: 'result', ok: true, costUsd: 0.003, durationMs: 900, usage: null, text: '' }
        vaEmit(agentId, { t: 'fork-event', forkId, event: answer })
        vaEmit(agentId, { t: 'fork-event', forkId, event: result })
        vaEmit(agentId, { t: 'forks', forks: forks().map((f) => (f.id === forkId ? { ...f, state: 'done' as const, events: [...f.events, answer, result] } : f)) })
      }, 900)
    },
    forkStop: async (agentId: string, forkId: string) => {
      const forks = visualAgentSnapshots.get(agentId)?.forks ?? []
      vaEmit(agentId, { t: 'forks', forks: forks.map((f) => (f.id === forkId && f.state === 'running' ? { ...f, state: 'done' as const } : f)) })
    },
    cloudRetry: async (agentId: string) => {
      vaEmit(agentId, { t: 'cloud-status', status: { kind: 'live' } })
    },
    cloudFocus: async () => {},
    cloudEnsure: async () => {},
    getState: async (agentId: string): Promise<VisualAgentSnapshot | null> => {
      const snap = visualAgentSnapshots.get(agentId)
      return snap ? { ...snap, events: [...snap.events], forks: [...snap.forks] } : null
    },
    onFrame: (cb: (agentId: string, frame: VisualAgentFrame) => void) => {
      visualAgentListeners.add(cb)
      return () => {
        visualAgentListeners.delete(cb)
      }
    },
  },

  // Cloud sessions: nothing leaves the machine. The teleport "PTY" just
  // prints a canned transcript so stories and the mock app show the flow.
  cloudSession: {
    // Interactive create: a PTY that shows the CLI's setup checklist, then the
    // session URL; the 'created' event follows, like the main process's watcher.
    start: async (opts: { sessionId: string; projectId: string; branch: string; task: string }) => {
      const sessionId = 'session_01MockCloudSession'
      const url = `https://claude.ai/code/${sessionId}`
      const terminalId = mockPty([
        `\x1b[90m$ claude --cloud '<task>' --on-branch ${opts.branch}\x1b[0m\r\n`,
        'Setting up remote session…\r\n',
        '  \x1b[32m✓\x1b[0m Checked this checkout\r\n',
        '  \x1b[32m✓\x1b[0m Created cloud session\r\n',
        `Cloud session active · code here or at ${url}?from=cli&m=0\r\n`,
      ])
      const base = { sessionId: opts.sessionId, projectId: opts.projectId, terminalId, attached: true }
      setTimeout(() => {
        for (const cb of cloudCreateCallbacks) cb({ ...base, status: 'created', result: { sessionId, url, branch: opts.branch } })
      }, 900)
      return { ...base, status: 'running' as const }
    },
    createState: async () => null,
    onCreateEvent: (cb: (state: any) => void) => {
      cloudCreateCallbacks.push(cb)
      return () => {
        const i = cloudCreateCallbacks.indexOf(cb)
        if (i >= 0) cloudCreateCallbacks.splice(i, 1)
      }
    },
    send: async (opts: { cloudSessionId: string }) => ({ sessionId: opts.cloudSessionId, url: `https://claude.ai/code/${opts.cloudSessionId}` }),
    // Teleport: the CLI's steps in a PTY; the run reports them, then 'done'
    // with a local session id (the Agent tab then resumes it visually).
    teleport: async (opts: { sessionId: string; projectId?: string; cloudSessionId: string }) => {
      const terminalId = mockPty([
        `\x1b[90m$ claude --teleport ${opts.cloudSessionId}\x1b[0m\r\n`,
        '\x1b[32m✓\x1b[0m Validating session\r\n',
        '\x1b[32m✓\x1b[0m Fetching session logs\r\n',
        '\x1b[32m✓\x1b[0m Getting branch info\r\n',
        '\x1b[32m✓\x1b[0m Checking out branch\r\n',
        '⎿ Session resumed\r\n',
      ])
      const base = {
        sessionId: opts.sessionId,
        projectId: opts.projectId,
        terminalId,
        startedAt: new Date().toISOString(),
      }
      const steps = ['Validating session', 'Fetching session logs', 'Getting branch info', 'Checking out branch', 'Session resumed']
      const emit = (state: any) => {
        for (const cb of cloudTeleportCallbacks) cb(state)
      }
      steps.forEach((_, i) =>
        setTimeout(() => emit({ ...base, status: 'running', steps: steps.slice(0, i + 1) }), 400 * (i + 1))
      )
      setTimeout(() => emit({ ...base, status: 'finishing', steps }), 400 * (steps.length + 1))
      setTimeout(
        () => emit({ ...base, status: 'done', steps, claudeSessionId: '00000000-0000-4000-8000-00000000c10d' }),
        400 * (steps.length + 2)
      )
      return { ok: true as const, terminalId, state: { ...base, status: 'running' as const, steps: [] } }
    },
    teleportState: async () => null,
    finishTeleport: async () => null,
    onTeleportEvent: (cb: (state: any) => void) => {
      cloudTeleportCallbacks.push(cb)
      return () => {
        const i = cloudTeleportCallbacks.indexOf(cb)
        if (i >= 0) cloudTeleportCallbacks.splice(i, 1)
      }
    },
    kickoffLanded: async () => true,
    discoverLocal: async () => null,
    openUrl: async () => {},
    up: async (_repoPath: string, worktreePath: string) => ({
      worktreePath,
      title: 'Starting sandbox',
      state: 'running' as const,
      lines: ['$ sandboxer up', '==> Building sandboxer/acme:f6eb644f49b7'],
      step: 'Building sandboxer/acme:f6eb644f49b7',
      startedAt: new Date().toISOString(),
    }),
    build: async (sandbox: { worktree: string }, label: string) => ({
      worktreePath: sandbox.worktree,
      title: `Building ${label}`,
      state: 'running' as const,
      lines: [],
      step: null,
      startedAt: new Date().toISOString(),
    }),
    job: async () => null,
    cancelJob: async () => {},
    onJobEvent: () => () => {},
  },

  reviewLoop: {
    getSettings: async () => mockReviewLoopSettings,
    setSettings: async () => {},
    start: async () => {},
    cancel: async () => {},
    /**
     * Stories can override the returned state by setting
     * `(window as any).__mockReviewLoopState = state` before mount.
     * Falls back to the running snapshot.
     */
    getState: async () => {
      const override = (globalThis as any).__mockReviewLoopState
      return override ?? mockReviewLoopRunning
    },
    onStateUpdate: () => noop(),
  },

  config: {
    list: async () => [],
    getContent: async () => null,
    setTracking: async () => {},
    createCommand: async () => ({ id: 'mock', name: 'mock', type: 'command', path: '/mock', tracking: 'none' }),
    createClaudeMd: async () => ({ id: 'mock', name: 'mock', type: 'claude-md', path: '/mock', tracking: 'none' }),
    delete: async () => {},
    updateContent: async () => {},
    onChanged: () => noop(),
  },

  update: {
    onStatus: () => noop(),
    onLog: () => noop(),
    apply: async () => {},
    getBuiltCommit: async () => 'mock-commit-sha',
  },

  scheduler: {
    listQueuedSessions: async () => [...queuedSessions],
    addQueuedSession: async (item: QueuedSession) => {
      const idx = queuedSessions.findIndex((s) => s.id === item.id)
      if (idx >= 0) queuedSessions.splice(idx, 1)
      queuedSessions.push(item)
      broadcastQueuedSessions()
      scheduleSessionFire(item)
      return [...queuedSessions]
    },
    cancelQueuedSession: async (id: string) => {
      const idx = queuedSessions.findIndex((s) => s.id === id)
      if (idx >= 0) queuedSessions.splice(idx, 1)
      const t = sessionTimers.get(id)
      if (t) {
        clearTimeout(t)
        sessionTimers.delete(id)
      }
      broadcastQueuedSessions()
      return [...queuedSessions]
    },
    rescheduleQueuedSession: async (id: string, scheduledFor: number) => {
      const item = queuedSessions.find((s) => s.id === id)
      if (item) {
        item.scheduledFor = scheduledFor
        scheduleSessionFire(item)
        broadcastQueuedSessions()
      }
      return [...queuedSessions]
    },
    fireQueuedSessionNow: async (id: string) => {
      const item = queuedSessions.find((s) => s.id === id)
      if (!item) return
      const t = sessionTimers.get(id)
      if (t) clearTimeout(t)
      sessionTimers.delete(id)
      const idx = queuedSessions.findIndex((s) => s.id === id)
      queuedSessions.splice(idx, 1)
      broadcastQueuedSessions()
      for (const cb of fireSessionListeners) cb(item)
    },
    onQueuedSessionsUpdate: (cb: (list: QueuedSession[]) => void) => {
      sessionsUpdateListeners.push(cb)
      return () => {
        const idx = sessionsUpdateListeners.indexOf(cb)
        if (idx >= 0) sessionsUpdateListeners.splice(idx, 1)
      }
    },
    onFireQueuedSession: (cb: (item: QueuedSession) => void) => {
      fireSessionListeners.push(cb)
      return () => {
        const idx = fireSessionListeners.indexOf(cb)
        if (idx >= 0) fireSessionListeners.splice(idx, 1)
      }
    },

    listQueuedMessages: async () => [...queuedMessages],
    addQueuedMessage: async (item: QueuedMessage) => {
      const filtered = queuedMessages.filter(
        (m) => m.sessionId !== item.sessionId && m.id !== item.id
      )
      queuedMessages.length = 0
      queuedMessages.push(...filtered, item)
      broadcastQueuedMessages()
      scheduleMessageFire(item)
      return [...queuedMessages]
    },
    cancelQueuedMessage: async (id: string) => {
      const idx = queuedMessages.findIndex((m) => m.id === id)
      if (idx >= 0) queuedMessages.splice(idx, 1)
      const t = messageTimers.get(id)
      if (t) {
        clearTimeout(t)
        messageTimers.delete(id)
      }
      broadcastQueuedMessages()
      return [...queuedMessages]
    },
    onQueuedMessagesUpdate: (cb: (list: QueuedMessage[]) => void) => {
      messagesUpdateListeners.push(cb)
      return () => {
        const idx = messagesUpdateListeners.indexOf(cb)
        if (idx >= 0) messagesUpdateListeners.splice(idx, 1)
      }
    },
    onFireQueuedMessage: (cb: (item: QueuedMessage) => void) => {
      fireMessageListeners.push(cb)
      return () => {
        const idx = fireMessageListeners.indexOf(cb)
        if (idx >= 0) fireMessageListeners.splice(idx, 1)
      }
    },
    spawnAgentWithPrompt: async (
      sessionId: string,
      _cwd: string,
      prompt: string,
    ): Promise<string> => {
      const terminalId = `mock-sched-term-${++terminalCounter}-${sessionId}`
      // Record the prompt as the first "write" so e2e tests can assert
      // injection happened — even though the heredoc-pipe path doesn't
      // technically go through window.api.terminal.write.
      terminalWrites.push({ terminalId, data: prompt + '\r' })
      // Emit a friendly bit of fake terminal output so xterm has something
      // to render (and any prompt-detection-style assertions still pass).
      setTimeout(() => {
        for (let i = 0; i < mockTerminalOutput.length; i++) {
          setTimeout(() => {
            for (const cb of terminalDataCallbacks) {
              cb(terminalId, mockTerminalOutput[i])
            }
          }, i * 80)
        }
      }, 300)
      return terminalId
    },
  },

  notion: (() => {
    type Cfg = Record<string, unknown>
    const configByProject: Record<string, Cfg> = {}
    const fireListeners: Array<(payload: unknown) => void> = []
    const writeBackCalls: Array<{
      projectId: string
      page: unknown
      branch: string
      sessionId: string
    }> = []
    ;(globalThis as any).__notionWriteBackCalls = writeBackCalls
    ;(globalThis as any).__notionFireTask = (payload: unknown) => {
      for (const cb of fireListeners) cb(payload)
    }
    return {
      loadConfig: async (projectId: string) => configByProject[projectId] ?? null,
      saveConfig: async (projectId: string, config: Cfg) => {
        configByProject[projectId] = config
      },
      testConnection: async (token: string, dbId: string) => {
        if (!token || !dbId) return { ok: false, error: 'Missing token or database id' }
        if (token === 'BAD') return { ok: false, error: 'Unauthorized' }
        return { ok: true, taskCount: 3 }
      },
      getDatabaseSchema: async () => ({
        id: 'mock-db',
        title: 'Crucible Tasks',
        titlePropertyName: 'Task',
        properties: [
          { name: 'Task', type: 'title' },
          {
            name: 'Status',
            type: 'status',
            options: [
              { id: 'ready', name: 'Ready' },
              { id: 'in_progress', name: 'In Progress' },
              { id: 'done', name: 'Done' },
            ],
          },
          { name: 'Crucible Branch', type: 'url' },
        ],
      }),
      applyWriteBack: async (
        projectId: string,
        page: unknown,
        branch: string,
        sessionId: string,
      ) => {
        writeBackCalls.push({ projectId, page, branch, sessionId })
      },
      clearPickedUp: async () => {},
      getConfigPath: async () => '/mock/userData/dev/notion-integration.json',
      onFireTask: (cb: (payload: unknown) => void) => {
        fireListeners.push(cb)
        return () => {
          const idx = fireListeners.indexOf(cb)
          if (idx >= 0) fireListeners.splice(idx, 1)
        }
      },
    }
  })(),
}
