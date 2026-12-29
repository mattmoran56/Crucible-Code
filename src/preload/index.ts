import { contextBridge, ipcRenderer } from 'electron'
import { IPC } from '../shared/constants'
import type { VisualAgentAskDecision, VisualAgentAttachment, VisualAgentFrame, VisualAgentSnapshot, VisualAgentStartOptions } from '../shared/visual-agent'
import type { AgentBrowserLinkEvent } from '../shared/agent-browser'
import type { CloudNoticeKind, CloudWebNotificationEvent } from '../shared/cloud-session'
import type { TabStripGeometry } from '../shared/tab-drag'
import type { DeskPR, DeskTicketRef, DeskTicketsResult } from '../shared/prDesk'
import type { SessionDispatchRequest, SessionDispatchResponse } from '../shared/session-dispatch'
import type { Project, Session, Commit, FileDiff, PullRequest, PRFile, PRComment, PRReviewEvent, PRMergeMethod, UpdateStatus, Note, PRDetail, PRConversationComment, PRCheck, PRReviewThread, SessionUsage, UsageStats, PlanUsage, TokenUsageReport, TokenUsageRequest, FileEntry, FileStat, ClaudeAccount, CustomButton, CustomButtonGroup, ButtonActionType, ButtonExecutionMode, ContextKind, GitHubCollaborator, PRLabel, StartupPrompt, ReviewLoopConfig, ReviewLoopSettings, ReviewLoopState, QueuedSession, QueuedMessage, UsageLimitEvent, NotionDatabaseSchema, NotionFireTaskPayload, NotionIntegrationConfig, NotionRelationOption, NotionTaskPayload, NotionTestConnectionResult, NotionUser, CloudSessionResult, CloudTeleportResult, CloudTeleportState, CloudCreateState, CloudSessionMode, ClaudeEffort, SandboxJob, SandboxInfo, SandboxTeardownReport, SandboxerConfigCheck, WindowLayout, WindowSummary, SessionNameSuggestion } from '../shared/types'

// Multiplex many subscribers through a single ipcRenderer listener per channel.
// Without this, each useTerminal/onData/onExit caller adds its own listener and
// trips Node's MaxListenersExceededWarning once enough sessions are open.
function makeMultiplex<Args extends unknown[]>(channel: string) {
  const listeners = new Set<(...args: Args) => void>()
  let installed = false
  return (cb: (...args: Args) => void) => {
    if (!installed) {
      installed = true
      ipcRenderer.on(channel, (_e, ...args) => {
        for (const l of listeners) l(...(args as Args))
      })
    }
    listeners.add(cb)
    return () => {
      listeners.delete(cb)
    }
  }
}

const onTerminalData = makeMultiplex<[string, string]>(IPC.TERMINAL_DATA)
const onTerminalExit = makeMultiplex<[string, number]>(IPC.TERMINAL_EXIT)
const onVisualAgentFrame = makeMultiplex<[string, VisualAgentFrame]>(IPC.VISUAL_AGENT_FRAME)
const onCloudCreateEvent = makeMultiplex<[CloudCreateState]>(IPC.CLOUD_SESSION_CREATE_EVENT)
const onCloudTeleportEvent = makeMultiplex<[CloudTeleportState]>(IPC.CLOUD_SESSION_TELEPORT_EVENT)
const onSandboxerJobEvent = makeMultiplex<[SandboxJob]>(IPC.SANDBOXER_JOB_EVENT)
const onAgentBrowserLink = makeMultiplex<[AgentBrowserLinkEvent]>(IPC.AGENT_BROWSER_OPEN_LINK)
const onCloudWebNotification = makeMultiplex<[CloudWebNotificationEvent]>(IPC.NOTIFICATION_CLOUD_WEB)

const api = {
  git: {
    status: (repoPath: string) => ipcRenderer.invoke(IPC.GIT_STATUS, repoPath),
    log: (repoPath: string, maxCount?: number): Promise<Commit[]> =>
      ipcRenderer.invoke(IPC.GIT_LOG, repoPath, maxCount),
    diff: (repoPath: string, commitHash: string): Promise<FileDiff[]> =>
      ipcRenderer.invoke(IPC.GIT_DIFF, repoPath, commitHash),
    fileDiff: (repoPath: string, commitHash: string, filePath: string): Promise<string> =>
      ipcRenderer.invoke(IPC.GIT_FILE_DIFF, repoPath, commitHash, filePath),
    checkout: (repoPath: string, branch: string, mode?: 'stash' | 'carry'): Promise<{ stashed: boolean; detachedWorktree?: string; error?: string }> =>
      ipcRenderer.invoke(IPC.GIT_CHECKOUT, repoPath, branch, mode),
    restoreWorktree: (worktreePath: string, branch: string): Promise<void> =>
      ipcRenderer.invoke(IPC.GIT_RESTORE_WORKTREE, worktreePath, branch),
    workingFiles: (repoPath: string): Promise<FileDiff[]> =>
      ipcRenderer.invoke(IPC.GIT_WORKING_FILES, repoPath),
    workingFileDiff: (repoPath: string, filePath: string): Promise<string> =>
      ipcRenderer.invoke(IPC.GIT_WORKING_FILE_DIFF, repoPath, filePath),
    commitStatuses: (repoPath: string): Promise<{ unpushedHashes: string[]; newBranchHashes: string[] }> =>
      ipcRenderer.invoke(IPC.GIT_COMMIT_STATUSES, repoPath),
    push: (repoPath: string): Promise<void> =>
      ipcRenderer.invoke(IPC.GIT_PUSH, repoPath),
    openPR: (repoPath: string): Promise<void> =>
      ipcRenderer.invoke(IPC.GIT_OPEN_PR, repoPath),
    listBranches: (repoPath: string): Promise<string[]> =>
      ipcRenderer.invoke(IPC.GIT_LIST_BRANCHES, repoPath),
    defaultBranch: (repoPath: string): Promise<string> =>
      ipcRenderer.invoke(IPC.GIT_DEFAULT_BRANCH, repoPath),
    mergeCheck: (repoPath: string, branch: string): Promise<{ hasConflicts: boolean }> =>
      ipcRenderer.invoke(IPC.GIT_MERGE_CHECK, repoPath, branch),
    merge: (repoPath: string, branch: string): Promise<void> =>
      ipcRenderer.invoke(IPC.GIT_MERGE, repoPath, branch),
    compareCommits: (repoPath: string, baseBranch: string): Promise<Commit[]> =>
      ipcRenderer.invoke(IPC.GIT_COMPARE_COMMITS, repoPath, baseBranch),
    compareFiles: (repoPath: string, baseBranch: string): Promise<PRFile[]> =>
      ipcRenderer.invoke(IPC.GIT_COMPARE_FILES, repoPath, baseBranch),
    compareDiff: (repoPath: string, baseBranch: string): Promise<string> =>
      ipcRenderer.invoke(IPC.GIT_COMPARE_DIFF, repoPath, baseBranch),
    compareFileDiff: (repoPath: string, baseBranch: string, filePath: string): Promise<string> =>
      ipcRenderer.invoke(IPC.GIT_COMPARE_FILE_DIFF, repoPath, baseBranch, filePath),
    commitFullDiff: (repoPath: string, commitHash: string): Promise<string> =>
      ipcRenderer.invoke(IPC.GIT_COMMIT_FULL_DIFF, repoPath, commitHash),
    workingFilesPR: (repoPath: string): Promise<PRFile[]> =>
      ipcRenderer.invoke(IPC.GIT_WORKING_FILES_PR, repoPath),
    workingDiff: (repoPath: string): Promise<string> =>
      ipcRenderer.invoke(IPC.GIT_WORKING_DIFF, repoPath),
    showFileBase64: (repoPath: string, ref: string, filePath: string): Promise<string | null> =>
      ipcRenderer.invoke(IPC.GIT_SHOW_FILE_BASE64, repoPath, ref, filePath),
    showFile: (repoPath: string, ref: string, filePath: string): Promise<string | null> =>
      ipcRenderer.invoke(IPC.GIT_SHOW_FILE, repoPath, ref, filePath),
    fetchAndPull: (repoPath: string, branch: string): Promise<void> =>
      ipcRenderer.invoke(IPC.GIT_FETCH_AND_PULL, repoPath, branch),
    discardFile: (repoPath: string, filePath: string): Promise<void> =>
      ipcRenderer.invoke(IPC.GIT_DISCARD_FILE, repoPath, filePath),
    stageFile: (repoPath: string, filePath: string): Promise<void> =>
      ipcRenderer.invoke(IPC.GIT_STAGE_FILE, repoPath, filePath),
    unstageFile: (repoPath: string, filePath: string): Promise<void> =>
      ipcRenderer.invoke(IPC.GIT_UNSTAGE_FILE, repoPath, filePath),
    stashFile: (repoPath: string, filePath: string): Promise<void> =>
      ipcRenderer.invoke(IPC.GIT_STASH_FILE, repoPath, filePath),
    revealFile: (absolutePath: string): Promise<void> =>
      ipcRenderer.invoke(IPC.GIT_REVEAL_FILE, absolutePath),
  },

  worktree: {
    create: (repoPath: string, sessionName: string, baseBranch?: string, branchName?: string) =>
      ipcRenderer.invoke(IPC.WORKTREE_CREATE, repoPath, sessionName, baseBranch, branchName),
    list: (repoPath: string) => ipcRenderer.invoke(IPC.WORKTREE_LIST, repoPath),
    /** `opts.deleteBranch`: also delete the worktree's branch when it has exactly this name. */
    /** Also destroys any sandbox built from the worktree; the report says how that went. */
    remove: (
      repoPath: string,
      worktreePath: string,
      opts?: { deleteBranch?: string }
    ): Promise<SandboxTeardownReport> =>
      ipcRenderer.invoke(IPC.WORKTREE_REMOVE, repoPath, worktreePath, opts),
    /** `git branch --show-current` in the worktree; null when detached. */
    currentBranch: (worktreePath: string): Promise<string | null> =>
      ipcRenderer.invoke(IPC.WORKTREE_CURRENT_BRANCH, worktreePath),
    /** `git branch -D`; refuses the default branch and branches checked out in a worktree. */
    deleteLocalBranch: (repoPath: string, branch: string): Promise<void> =>
      ipcRenderer.invoke(IPC.WORKTREE_DELETE_LOCAL_BRANCH, repoPath, branch),
    /** `git push origin --delete`; refuses the default branch. */
    deleteRemoteBranch: (repoPath: string, branch: string): Promise<void> =>
      ipcRenderer.invoke(IPC.WORKTREE_DELETE_REMOTE_BRANCH, repoPath, branch),
    createFromBranch: (
      repoPath: string,
      sessionName: string,
      remoteBranch: string
    ): Promise<{ path: string; branch: string }> =>
      ipcRenderer.invoke(IPC.WORKTREE_CREATE_FROM_BRANCH, repoPath, sessionName, remoteBranch),
    renameBranch: (
      repoPath: string,
      worktreePath: string,
      fallbackBranch: string,
      newBranch: string,
      opts?: { placeholder?: boolean }
    ): Promise<{ oldBranch: string; newBranch: string }> =>
      ipcRenderer.invoke(IPC.WORKTREE_RENAME_BRANCH, repoPath, worktreePath, fallbackBranch, newBranch, opts),
    listPR: (
      repoPath: string
    ): Promise<Array<{ prNumber: number; path: string; branch: string | null }>> =>
      ipcRenderer.invoke(IPC.WORKTREE_LIST_PR, repoPath),
    removePR: (repoPath: string, prNumber: number): Promise<SandboxTeardownReport | void> =>
      ipcRenderer.invoke(IPC.WORKTREE_REMOVE_PR, repoPath, prNumber),
  },

  terminal: {
    spawn: (
      sessionId: string,
      cwd: string,
      mode?: 'shell' | 'claude' | 'review',
      claudeTheme?: string,
      claudeConfigDir?: string,
      repoPath?: string,
      resume?: boolean,
      contextId?: string,
      tabId?: string
    ): Promise<string> =>
      ipcRenderer.invoke(
        IPC.TERMINAL_SPAWN,
        sessionId,
        cwd,
        mode,
        claudeTheme,
        claudeConfigDir,
        repoPath,
        resume,
        contextId,
        tabId
      ),
    write: (terminalId: string, data: string) =>
      ipcRenderer.invoke(IPC.TERMINAL_WRITE, terminalId, data),
    resize: (terminalId: string, cols: number, rows: number) =>
      ipcRenderer.invoke(IPC.TERMINAL_RESIZE, terminalId, cols, rows),
    kill: (terminalId: string) => ipcRenderer.invoke(IPC.TERMINAL_KILL, terminalId),
    killSession: (sessionId: string) => ipcRenderer.invoke(IPC.TERMINAL_KILL_SESSION, sessionId),
    getRecoveryList: (): Promise<Array<{ terminalId: string; sessionId: string; mode: 'shell' | 'claude' | 'review'; cwd: string; claudeTheme: string; claudeConfigDir?: string; repoPath?: string; contextId?: string; tabId?: string }>> =>
      ipcRenderer.invoke(IPC.TERMINAL_RECOVERY_LIST),
    onData: (callback: (terminalId: string, data: string) => void) =>
      onTerminalData(callback),
    onExit: (callback: (terminalId: string, exitCode: number) => void) =>
      onTerminalExit(callback),
  },

  notification: {
    show: (title: string, body: string) =>
      ipcRenderer.invoke(IPC.NOTIFICATION_SHOW, title, body),
    getPort: (): Promise<number | null> => ipcRenderer.invoke(IPC.NOTIFICATION_GET_PORT),
    triggerForSession: (contextId: string, tabId: string, hookType?: string) =>
      ipcRenderer.invoke(IPC.NOTIFICATION_HOOK_EVENT, contextId, tabId, hookType),
    onSessionStatus: (
      callback: (contextId: string, tabId: string, hookType: string) => void
    ) => {
      const listener = (_e: any, contextId: string, tabId: string, hookType: string) =>
        callback(contextId, tabId, hookType)
      ipcRenderer.on(IPC.NOTIFICATION_SESSION_STATUS, listener)
      return () => ipcRenderer.removeListener(IPC.NOTIFICATION_SESSION_STATUS, listener)
    },
    onFocusRequest: (callback: (contextId: string, tabId: string) => void) => {
      const listener = (_e: any, contextId: string, tabId: string) =>
        callback(contextId, tabId)
      ipcRenderer.on(IPC.NOTIFICATION_FOCUS_REQUEST, listener)
      return () => ipcRenderer.removeListener(IPC.NOTIFICATION_FOCUS_REQUEST, listener)
    },
    registerSession: (
      contextId: string,
      name: string,
      projectId: string,
      worktreePath: string,
      kind: ContextKind = 'session'
    ) =>
      ipcRenderer.invoke(
        'notification:register-session',
        contextId,
        name,
        projectId,
        worktreePath,
        kind
      ),
    unregisterSession: (contextId: string) =>
      ipcRenderer.invoke('notification:unregister-session', contextId),
    setBadge: (count: number) =>
      ipcRenderer.invoke(IPC.NOTIFICATION_SET_BADGE, count),
    /** A cloud session's claude.ai page raised a web notification. */
    onCloudWebNotification: (cb: (event: CloudWebNotificationEvent) => void): (() => void) =>
      onCloudWebNotification(cb),
    /**
     * Replay a claude.ai notification as a Crucible one: on `contextId`'s Agent
     * tab (attention / completed status, click focuses it), or with no session
     * when it is about a cloud session the app doesn't have. Pass the
     * notification's own `cloudSessionId` when it named one: the main process
     * drops it while that session's native poller is live (the poller reports
     * the same moment itself).
     */
    relayCloudNotification: (
      contextId: string | null,
      title: string,
      body: string,
      kind: CloudNoticeKind,
      cloudSessionId?: string | null
    ) => ipcRenderer.invoke(IPC.NOTIFICATION_CLOUD_RELAY, contextId, title, body, kind, cloudSessionId ?? null),
  },

  project: {
    list: (): Promise<Project[]> => ipcRenderer.invoke(IPC.PROJECT_LIST),
    add: (project: Project): Promise<Project[]> => ipcRenderer.invoke(IPC.PROJECT_ADD, project),
    remove: (projectId: string): Promise<Project[]> =>
      ipcRenderer.invoke(IPC.PROJECT_REMOVE, projectId),
    reorder: (projectIds: string[]): Promise<Project[]> =>
      ipcRenderer.invoke(IPC.PROJECT_REORDER, projectIds),
    selectFolder: (): Promise<string | null> => ipcRenderer.invoke(IPC.PROJECT_SELECT_FOLDER),
    update: (project: Project): Promise<Project[]> =>
      ipcRenderer.invoke(IPC.PROJECT_UPDATE, project),
  },

  /** Multiple app windows — each with its own project tabs. */
  windows: {
    getLayout: (): Promise<WindowLayout | null> => ipcRenderer.invoke(IPC.WINDOW_GET_LAYOUT),
    setLayout: (projectIds: string[], activeProjectId: string | null): Promise<WindowLayout | null> =>
      ipcRenderer.invoke(IPC.WINDOW_SET_LAYOUT, projectIds, activeProjectId),
    list: (): Promise<WindowSummary[]> => ipcRenderer.invoke(IPC.WINDOW_LIST),
    sendTab: (projectId: string, toWindowId: string): Promise<void> =>
      ipcRenderer.invoke(IPC.WINDOW_SEND_TAB, projectId, toWindowId),
    /** Hand a tab drag to main; `grab` is where in the tab the pointer pressed. */
    tabDragStart: (projectId: string, grab: { x: number; y: number }): Promise<void> =>
      ipcRenderer.invoke(IPC.WINDOW_TAB_DRAG_START, projectId, grab),
    tabDragEnd: (opts: { cancel?: boolean; copy?: boolean }): Promise<void> =>
      ipcRenderer.invoke(IPC.WINDOW_TAB_DRAG_END, opts),
    reportTabStrip: (geometry: TabStripGeometry): Promise<void> =>
      ipcRenderer.invoke(IPC.WINDOW_TAB_STRIP, geometry),
    openProject: (projectId: string, mode: 'move' | 'copy'): Promise<void> =>
      ipcRenderer.invoke(IPC.WINDOW_OPEN_PROJECT, projectId, mode),
    onLayoutChanged: (callback: (layout: WindowLayout) => void) => {
      const listener = (_e: Electron.IpcRendererEvent, layout: WindowLayout) => callback(layout)
      ipcRenderer.on(IPC.WINDOW_LAYOUT_CHANGED, listener)
      return () => { ipcRenderer.removeListener(IPC.WINDOW_LAYOUT_CHANGED, listener) }
    },
    onProjectsChanged: (callback: () => void) => {
      const listener = () => callback()
      ipcRenderer.on(IPC.WINDOW_PROJECTS_CHANGED, listener)
      return () => { ipcRenderer.removeListener(IPC.WINDOW_PROJECTS_CHANGED, listener) }
    },
    onSessionsChanged: (callback: (projectId: string) => void) => {
      const listener = (_e: Electron.IpcRendererEvent, projectId: string) => callback(projectId)
      ipcRenderer.on(IPC.WINDOW_SESSIONS_CHANGED, listener)
      return () => { ipcRenderer.removeListener(IPC.WINDOW_SESSIONS_CHANGED, listener) }
    },
  },

  account: {
    list: (): Promise<ClaudeAccount[]> => ipcRenderer.invoke(IPC.ACCOUNT_LIST),
    save: (accounts: ClaudeAccount[]): Promise<void> =>
      ipcRenderer.invoke(IPC.ACCOUNT_SAVE, accounts),
    authStatus: (configDir: string): Promise<{ email: string | null; orgName: string | null }> =>
      ipcRenderer.invoke(IPC.ACCOUNT_AUTH_STATUS, configDir),
    authSpawn: (authId: string, configDir: string): Promise<string> =>
      ipcRenderer.invoke(IPC.ACCOUNT_AUTH_SPAWN, authId, configDir),
    authKill: (authId: string): Promise<void> =>
      ipcRenderer.invoke(IPC.ACCOUNT_AUTH_KILL, authId),
    onAuthData: (callback: (authId: string, data: string) => void) => {
      const listener = (_e: any, authId: string, data: string) => callback(authId, data)
      ipcRenderer.on('account:auth-data', listener)
      return () => ipcRenderer.removeListener('account:auth-data', listener)
    },
    onAuthExit: (callback: (authId: string, exitCode: number) => void) => {
      const listener = (_e: any, authId: string, exitCode: number) => callback(authId, exitCode)
      ipcRenderer.on('account:auth-exit', listener)
      return () => ipcRenderer.removeListener('account:auth-exit', listener)
    },
  },

  prDesk: {
    list: (repoPath: string): Promise<DeskPR[]> => ipcRenderer.invoke(IPC.PR_DESK_LIST, repoPath),
    tickets: (projectId: string, refs: DeskTicketRef[]): Promise<DeskTicketsResult> =>
      ipcRenderer.invoke(IPC.PR_DESK_TICKETS, projectId, refs),
    getParked: (projectId: string): Promise<number[]> => ipcRenderer.invoke(IPC.PR_DESK_PARKED_GET, projectId),
    setParked: (projectId: string, numbers: number[]): Promise<void> =>
      ipcRenderer.invoke(IPC.PR_DESK_PARKED_SET, projectId, numbers),
    openExternal: (url: string): Promise<void> => ipcRenderer.invoke(IPC.PR_DESK_OPEN_EXTERNAL, url),
  },

  github: {
    listPRs: (repoPath: string): Promise<PullRequest[]> =>
      ipcRenderer.invoke(IPC.PR_LIST, repoPath),
    getCurrentUser: (repoPath: string): Promise<string | null> =>
      ipcRenderer.invoke(IPC.PR_CURRENT_USER, repoPath),
    getSeenPRs: (projectId: string): Promise<number[]> =>
      ipcRenderer.invoke(IPC.PR_SEEN_GET, projectId),
    markPRSeen: (projectId: string, prNumber: number): Promise<void> =>
      ipcRenderer.invoke(IPC.PR_SEEN_SET, projectId, prNumber),
    getDiff: (repoPath: string, prNumber: number): Promise<string | null> =>
      ipcRenderer.invoke(IPC.PR_DIFF, repoPath, prNumber),
    getFilePatch: (repoPath: string, prNumber: number, filePath: string): Promise<string> =>
      ipcRenderer.invoke(IPC.PR_FILE_PATCH, repoPath, prNumber, filePath),
    getFiles: (repoPath: string, prNumber: number): Promise<PRFile[]> =>
      ipcRenderer.invoke(IPC.PR_FILES, repoPath, prNumber),
    getComments: (repoPath: string, prNumber: number): Promise<PRComment[]> =>
      ipcRenderer.invoke(IPC.PR_COMMENTS, repoPath, prNumber),
    createComment: (
      repoPath: string,
      prNumber: number,
      body: string,
      path: string,
      line: number,
      startLine?: number,
      side?: 'LEFT' | 'RIGHT'
    ): Promise<PRComment> =>
      ipcRenderer.invoke(IPC.PR_COMMENT_CREATE, repoPath, prNumber, body, path, line, startLine, side),
    submitReview: (
      repoPath: string,
      prNumber: number,
      event: PRReviewEvent,
      body?: string
    ): Promise<void> =>
      ipcRenderer.invoke(IPC.PR_REVIEW, repoPath, prNumber, event, body),
    getMergeability: (repoPath: string, prNumber: number): Promise<{ mergeable: 'MERGEABLE' | 'CONFLICTING' | 'UNKNOWN' }> =>
      ipcRenderer.invoke(IPC.PR_MERGEABILITY, repoPath, prNumber),
    merge: (repoPath: string, prNumber: number, method: PRMergeMethod): Promise<void> =>
      ipcRenderer.invoke(IPC.PR_MERGE, repoPath, prNumber, method),
    getDetail: (repoPath: string, prNumber: number): Promise<PRDetail> =>
      ipcRenderer.invoke(IPC.PR_DETAIL, repoPath, prNumber),
    getConversationComments: (repoPath: string, prNumber: number): Promise<PRConversationComment[]> =>
      ipcRenderer.invoke(IPC.PR_CONVERSATION, repoPath, prNumber),
    getChecks: (repoPath: string, prNumber: number): Promise<PRCheck[]> =>
      ipcRenderer.invoke(IPC.PR_CHECKS, repoPath, prNumber),
    getViewedFiles: (projectId: string, prNumber: number): Promise<string[]> =>
      ipcRenderer.invoke(IPC.PR_VIEWED_GET, projectId, prNumber),
    setViewedFiles: (projectId: string, prNumber: number, files: string[]): Promise<void> =>
      ipcRenderer.invoke(IPC.PR_VIEWED_SET, projectId, prNumber, files),
    getCommits: (repoPath: string, prNumber: number): Promise<Commit[]> =>
      ipcRenderer.invoke(IPC.PR_COMMITS, repoPath, prNumber),
    getCommitDiff: (repoPath: string, commitHash: string): Promise<string> =>
      ipcRenderer.invoke(IPC.PR_COMMIT_DIFF, repoPath, commitHash),
    getReviewThreads: (repoPath: string, prNumber: number): Promise<PRReviewThread[]> =>
      ipcRenderer.invoke(IPC.PR_REVIEW_THREADS, repoPath, prNumber),
    addReviewer: (repoPath: string, prNumber: number, login: string): Promise<void> =>
      ipcRenderer.invoke(IPC.PR_REVIEWER_ADD, repoPath, prNumber, login),
    removeReviewer: (repoPath: string, prNumber: number, login: string): Promise<void> =>
      ipcRenderer.invoke(IPC.PR_REVIEWER_REMOVE, repoPath, prNumber, login),
    listCollaborators: (repoPath: string): Promise<GitHubCollaborator[]> =>
      ipcRenderer.invoke(IPC.PR_COLLABORATORS, repoPath),
    getFileBlob: (repoPath: string, ref: string, filePath: string): Promise<string | null> =>
      ipcRenderer.invoke(IPC.PR_FILE_BLOB, repoPath, ref, filePath),
    replyThread: (repoPath: string, prNumber: number, rootCommentId: number, body: string): Promise<PRComment> =>
      ipcRenderer.invoke(IPC.PR_THREAD_REPLY, repoPath, prNumber, rootCommentId, body),
    resolveThread: (repoPath: string, threadId: string): Promise<void> =>
      ipcRenderer.invoke(IPC.PR_THREAD_RESOLVE, repoPath, threadId),
    unresolveThread: (repoPath: string, threadId: string): Promise<void> =>
      ipcRenderer.invoke(IPC.PR_THREAD_UNRESOLVE, repoPath, threadId),
    applySuggestion: (
      repoPath: string,
      filePath: string,
      startLine: number,
      endLine: number,
      newText: string,
      author: string
    ): Promise<{ applied: boolean; reason?: string }> =>
      ipcRenderer.invoke(IPC.PR_APPLY_SUGGESTION, repoPath, filePath, startLine, endLine, newText, author),
    listRepoLabels: (repoPath: string): Promise<PRLabel[]> =>
      ipcRenderer.invoke(IPC.PR_REPO_LABELS, repoPath),
  },

  session: {
    list: (projectId: string): Promise<Session[]> =>
      ipcRenderer.invoke(IPC.SESSION_LIST, projectId),
    save: (projectId: string, sessions: Session[]) =>
      ipcRenderer.invoke(IPC.SESSION_SAVE, projectId, sessions),
    /** Record when sessions were last active: session id → ISO time. */
    touch: (projectId: string, times: Record<string, string>): Promise<void> =>
      ipcRenderer.invoke(IPC.SESSION_TOUCH, projectId, times),
    /** A session was deleted: the main process drops its agents, runs, usage polling and notification context. */
    dispose: (sessionId: string): Promise<void> => ipcRenderer.invoke(IPC.SESSION_DISPOSE, sessionId),
    saveContext: (projectId: string, context: Record<string, unknown>) =>
      ipcRenderer.invoke(IPC.SESSION_CONTEXT_SAVE, projectId, context),
    getContext: (projectId: string): Promise<Record<string, unknown> | null> =>
      ipcRenderer.invoke(IPC.SESSION_CONTEXT_GET, projectId),
    /** A short name and typed branch for a session from its first message (one Haiku turn), or null. */
    suggestName: (firstMessage: string, configDir?: string | null): Promise<SessionNameSuggestion | null> =>
      ipcRenderer.invoke(IPC.SESSION_SUGGEST_NAME, firstMessage, configDir),
  },

  notes: {
    list: (projectId: string): Promise<Note[]> =>
      ipcRenderer.invoke(IPC.NOTES_LIST, projectId),
    save: (projectId: string, notes: Note[]): Promise<void> =>
      ipcRenderer.invoke(IPC.NOTES_SAVE, projectId, notes),
    delete: (projectId: string, noteId: string): Promise<void> =>
      ipcRenderer.invoke(IPC.NOTES_DELETE, projectId, noteId),
  },

  usage: {
    getSession: (sessionId: string): Promise<SessionUsage | null> =>
      ipcRenderer.invoke(IPC.USAGE_GET_SESSION, sessionId),
    getStats: (configDir?: string): Promise<UsageStats | null> =>
      ipcRenderer.invoke(IPC.USAGE_GET_STATS, configDir),
    getPlan: (configDir?: string, opts?: { force?: boolean }): Promise<PlanUsage | null> =>
      ipcRenderer.invoke(IPC.USAGE_GET_PLAN, configDir, opts),
    getTokens: (request: TokenUsageRequest): Promise<TokenUsageReport> =>
      ipcRenderer.invoke(IPC.USAGE_GET_TOKENS, request),
    onSessionUpdate: (callback: (usage: SessionUsage) => void) => {
      const listener = (_e: unknown, usage: SessionUsage) => callback(usage)
      ipcRenderer.on(IPC.USAGE_SESSION_UPDATE, listener)
      return () => ipcRenderer.removeListener(IPC.USAGE_SESSION_UPDATE, listener)
    },
    onLimitReached: (callback: (event: UsageLimitEvent) => void) => {
      const listener = (_e: unknown, event: UsageLimitEvent) => callback(event)
      ipcRenderer.on(IPC.USAGE_LIMIT_REACHED, listener)
      return () => ipcRenderer.removeListener(IPC.USAGE_LIMIT_REACHED, listener)
    },
  },

  scheduler: {
    listQueuedSessions: (): Promise<QueuedSession[]> =>
      ipcRenderer.invoke(IPC.SCHEDULER_LIST_QUEUED_SESSIONS),
    addQueuedSession: (item: QueuedSession): Promise<QueuedSession[]> =>
      ipcRenderer.invoke(IPC.SCHEDULER_ADD_QUEUED_SESSION, item),
    cancelQueuedSession: (id: string): Promise<QueuedSession[]> =>
      ipcRenderer.invoke(IPC.SCHEDULER_CANCEL_QUEUED_SESSION, id),
    rescheduleQueuedSession: (id: string, scheduledFor: number): Promise<QueuedSession[]> =>
      ipcRenderer.invoke(IPC.SCHEDULER_RESCHEDULE_QUEUED_SESSION, id, scheduledFor),
    fireQueuedSessionNow: (id: string): Promise<void> =>
      ipcRenderer.invoke(IPC.SCHEDULER_FIRE_QUEUED_SESSION_NOW, id),
    spawnAgentWithPrompt: (
      sessionId: string,
      cwd: string,
      prompt: string,
      claudeTheme: string,
      claudeConfigDir: string | undefined,
      repoPath: string | undefined,
      contextId: string,
      tabId: string
    ): Promise<string> =>
      ipcRenderer.invoke(
        IPC.SCHEDULER_SPAWN_AGENT_WITH_PROMPT,
        sessionId,
        cwd,
        prompt,
        claudeTheme,
        claudeConfigDir,
        repoPath,
        contextId,
        tabId
      ),
    onQueuedSessionsUpdate: (callback: (list: QueuedSession[]) => void) => {
      const listener = (_e: unknown, list: QueuedSession[]) => callback(list)
      ipcRenderer.on(IPC.SCHEDULER_QUEUED_SESSIONS_UPDATE, listener)
      return () => ipcRenderer.removeListener(IPC.SCHEDULER_QUEUED_SESSIONS_UPDATE, listener)
    },
    onFireQueuedSession: (callback: (item: QueuedSession) => void) => {
      const listener = (_e: unknown, item: QueuedSession) => callback(item)
      ipcRenderer.on(IPC.SCHEDULER_FIRE_QUEUED_SESSION, listener)
      return () => ipcRenderer.removeListener(IPC.SCHEDULER_FIRE_QUEUED_SESSION, listener)
    },

    listQueuedMessages: (): Promise<QueuedMessage[]> =>
      ipcRenderer.invoke(IPC.SCHEDULER_LIST_QUEUED_MESSAGES),
    addQueuedMessage: (item: QueuedMessage): Promise<QueuedMessage[]> =>
      ipcRenderer.invoke(IPC.SCHEDULER_ADD_QUEUED_MESSAGE, item),
    cancelQueuedMessage: (id: string): Promise<QueuedMessage[]> =>
      ipcRenderer.invoke(IPC.SCHEDULER_CANCEL_QUEUED_MESSAGE, id),
    onQueuedMessagesUpdate: (callback: (list: QueuedMessage[]) => void) => {
      const listener = (_e: unknown, list: QueuedMessage[]) => callback(list)
      ipcRenderer.on(IPC.SCHEDULER_QUEUED_MESSAGES_UPDATE, listener)
      return () => ipcRenderer.removeListener(IPC.SCHEDULER_QUEUED_MESSAGES_UPDATE, listener)
    },
    onFireQueuedMessage: (callback: (item: QueuedMessage) => void) => {
      const listener = (_e: unknown, item: QueuedMessage) => callback(item)
      ipcRenderer.on(IPC.SCHEDULER_FIRE_QUEUED_MESSAGE, listener)
      return () => ipcRenderer.removeListener(IPC.SCHEDULER_FIRE_QUEUED_MESSAGE, listener)
    },
  },

  file: {
    listDir: (dirPath: string): Promise<FileEntry[]> =>
      ipcRenderer.invoke(IPC.FILE_LIST_DIR, dirPath),
    read: (filePath: string, rootPath: string): Promise<string> =>
      ipcRenderer.invoke(IPC.FILE_READ, filePath, rootPath),
    readBase64: (filePath: string, rootPath: string): Promise<string> =>
      ipcRenderer.invoke(IPC.FILE_READ_BASE64, filePath, rootPath),
    write: (filePath: string, content: string, rootPath: string): Promise<void> =>
      ipcRenderer.invoke(IPC.FILE_WRITE, filePath, content, rootPath),
    create: (filePath: string, rootPath: string): Promise<void> =>
      ipcRenderer.invoke(IPC.FILE_CREATE, filePath, rootPath),
    stat: (filePath: string): Promise<FileStat> =>
      ipcRenderer.invoke(IPC.FILE_STAT, filePath),
    move: (oldPath: string, newPath: string, rootPath: string): Promise<void> =>
      ipcRenderer.invoke(IPC.FILE_MOVE, oldPath, newPath, rootPath),
    /** Move a file to the system trash. */
    trash: (filePath: string, rootPath: string): Promise<void> =>
      ipcRenderer.invoke(IPC.FILE_TRASH, filePath, rootPath),
    watch: (dirPath: string): Promise<void> =>
      ipcRenderer.invoke(IPC.FILE_WATCH, dirPath),
    unwatch: (dirPath: string): Promise<void> =>
      ipcRenderer.invoke(IPC.FILE_UNWATCH, dirPath),
    onChanged: (callback: (filePath: string) => void) => {
      const listener = (_e: unknown, filePath: string) => callback(filePath)
      ipcRenderer.on(IPC.FILE_CHANGED, listener)
      return () => ipcRenderer.removeListener(IPC.FILE_CHANGED, listener)
    },
  },

  update: {
    onStatus: (callback: (status: UpdateStatus) => void) => {
      const listener = (_e: any, status: UpdateStatus) => callback(status)
      ipcRenderer.on(IPC.UPDATE_STATUS, listener)
      return () => ipcRenderer.removeListener(IPC.UPDATE_STATUS, listener)
    },
    onLog: (callback: (line: string) => void) => {
      const listener = (_e: any, line: string) => callback(line)
      ipcRenderer.on(IPC.UPDATE_LOG, listener)
      return () => ipcRenderer.removeListener(IPC.UPDATE_LOG, listener)
    },
    apply: (): Promise<string> => ipcRenderer.invoke(IPC.UPDATE_APPLY),
    getBuiltCommit: (): Promise<string> => ipcRenderer.invoke(IPC.UPDATE_BUILT_COMMIT),
  },

  button: {
    list: (): Promise<CustomButton[]> =>
      ipcRenderer.invoke(IPC.BUTTON_LIST),
    save: (buttons: CustomButton[]): Promise<void> =>
      ipcRenderer.invoke(IPC.BUTTON_SAVE, buttons),
    groupList: (): Promise<CustomButtonGroup[]> =>
      ipcRenderer.invoke(IPC.BUTTON_GROUP_LIST),
    groupSave: (groups: CustomButtonGroup[]): Promise<void> =>
      ipcRenderer.invoke(IPC.BUTTON_GROUP_SAVE, groups),
    execute: (
      resolvedCommand: string,
      cwd: string,
      actionType: ButtonActionType,
      executionMode: ButtonExecutionMode,
      sessionId: string
    ): Promise<string> =>
      ipcRenderer.invoke(IPC.BUTTON_EXECUTE, resolvedCommand, cwd, actionType, executionMode, sessionId),
  },

  startupPrompt: {
    list: (projectId: string): Promise<StartupPrompt[]> =>
      ipcRenderer.invoke(IPC.STARTUP_PROMPT_LIST, projectId),
    save: (projectId: string, prompts: StartupPrompt[]): Promise<void> =>
      ipcRenderer.invoke(IPC.STARTUP_PROMPT_SAVE, projectId, prompts),
  },

  visualAgent: {
    start: (opts: VisualAgentStartOptions): Promise<VisualAgentSnapshot> =>
      ipcRenderer.invoke(IPC.VISUAL_AGENT_START, opts),
    send: (agentId: string, text: string, attachments?: VisualAgentAttachment[]): Promise<void> =>
      ipcRenderer.invoke(IPC.VISUAL_AGENT_SEND, agentId, text, attachments),
    interrupt: (agentId: string): Promise<void> =>
      ipcRenderer.invoke(IPC.VISUAL_AGENT_INTERRUPT, agentId),
    stop: (agentId: string): Promise<void> => ipcRenderer.invoke(IPC.VISUAL_AGENT_STOP, agentId),
    answer: (
      agentId: string,
      requestId: string,
      decision: VisualAgentAskDecision,
      answers?: Record<string, string>
    ): Promise<void> =>
      ipcRenderer.invoke(IPC.VISUAL_AGENT_ANSWER, agentId, requestId, decision, answers),
    setModel: (agentId: string, model: string): Promise<void> =>
      ipcRenderer.invoke(IPC.VISUAL_AGENT_SET_MODEL, agentId, model),
    setEffort: (agentId: string, effort: ClaudeEffort | null): Promise<void> =>
      ipcRenderer.invoke(IPC.VISUAL_AGENT_SET_EFFORT, agentId, effort),
    fork: (agentId: string, question: string): Promise<{ forkId: string }> =>
      ipcRenderer.invoke(IPC.VISUAL_AGENT_FORK, agentId, question),
    forkSend: (agentId: string, forkId: string, text: string): Promise<void> =>
      ipcRenderer.invoke(IPC.VISUAL_AGENT_FORK_SEND, agentId, forkId, text),
    forkStop: (agentId: string, forkId: string): Promise<void> =>
      ipcRenderer.invoke(IPC.VISUAL_AGENT_FORK_STOP, agentId, forkId),
    getState: (agentId: string): Promise<VisualAgentSnapshot | null> =>
      ipcRenderer.invoke(IPC.VISUAL_AGENT_GET_STATE, agentId),
    /**
     * Cloud sessions only. Keep a background poller on a cloud session (opts
     * with `cloud` set; agentId `cloudAgentId(sessionId)`) so its run state,
     * attention dots and notifications keep coming while nobody has it open.
     * Holds no history; `start` with the same opts upgrades it. A no-op when
     * the agent exists.
     */
    cloudEnsure: (opts: VisualAgentStartOptions): Promise<void> =>
      ipcRenderer.invoke(IPC.VISUAL_AGENT_CLOUD_ENSURE, opts),
    /** Cloud sessions only: whether the agent is on screen (polled faster while it is). */
    cloudFocus: (agentId: string, visible: boolean): Promise<void> =>
      ipcRenderer.invoke(IPC.VISUAL_AGENT_CLOUD_FOCUS, agentId, visible),
    /**
     * Cloud sessions only: check the link to claude.ai again now (after a
     * sign-in or a browser check), and give an `unsupported` agent another
     * go. Without an id, every cloud agent.
     */
    cloudRetry: (agentId?: string | null): Promise<void> =>
      ipcRenderer.invoke(IPC.VISUAL_AGENT_CLOUD_RETRY, agentId ?? null),
    onFrame: (cb: (agentId: string, frame: VisualAgentFrame) => void): (() => void) =>
      onVisualAgentFrame(cb),
  },

  dictation: {
    /** Whether the clipboard right now holds a dictation app's paste (smart dictation). */
    isDictatedPaste: (): Promise<boolean> => ipcRenderer.invoke(IPC.DICTATION_IS_DICTATED_PASTE),
  },

  cloudSession: {
    /**
     * Push the session branch, then run the interactive `claude --cloud <task>`
     * in a PTY in the session's Agent tab. Progress arrives via onCreateEvent.
     */
    start: (opts: {
      sessionId: string
      projectId: string
      worktreePath: string
      branch: string
      task: string
      mode?: CloudSessionMode
      /** Start in auto permission mode. Default true. */
      autoMode?: boolean
      effort?: ClaudeEffort
      configDir?: string | null
      repoPath?: string
      claudeTheme?: string
    }): Promise<CloudCreateState> => ipcRenderer.invoke(IPC.CLOUD_SESSION_START, opts),
    /** The running/finished create run for an app session, if any (this app run only). */
    createState: (sessionId: string): Promise<CloudCreateState | null> =>
      ipcRenderer.invoke(IPC.CLOUD_SESSION_CREATE_STATE, sessionId),
    onCreateEvent: (cb: (state: CloudCreateState) => void): (() => void) => onCloudCreateEvent(cb),
    /** Queue a follow-up message to a cloud session (`claude -p --cloud <id>`). */
    send: (opts: { worktreePath: string; cloudSessionId: string; message: string; configDir?: string | null }): Promise<CloudSessionResult> =>
      ipcRenderer.invoke(IPC.CLOUD_SESSION_SEND, opts),
    /** Whether the session has the kickoff message: true / false, or null when it can't be read. */
    kickoffLanded: (cloudSessionId: string): Promise<boolean | null> =>
      ipcRenderer.invoke(IPC.CLOUD_SESSION_KICKOFF_LANDED, cloudSessionId),
    /** Check the worktree is clean, then spawn `claude --teleport <id>` in the Agent tab; progress arrives via onTeleportEvent. */
    teleport: (opts: { sessionId: string; projectId?: string; worktreePath: string; cloudSessionId: string; configDir?: string | null; repoPath?: string; claudeTheme?: string }): Promise<CloudTeleportResult> =>
      ipcRenderer.invoke(IPC.CLOUD_SESSION_TELEPORT, opts),
    /** The running/finished teleport run for an app session, if any (this app run only). */
    teleportState: (sessionId: string): Promise<CloudTeleportState | null> =>
      ipcRenderer.invoke(IPC.CLOUD_SESSION_TELEPORT_STATE, sessionId),
    /** Close the teleport PTY now and settle the run (switch to the visual agent). */
    finishTeleport: (sessionId: string): Promise<CloudTeleportState | null> =>
      ipcRenderer.invoke(IPC.CLOUD_SESSION_TELEPORT_FINISH, sessionId),
    onTeleportEvent: (cb: (state: CloudTeleportState) => void): (() => void) => onCloudTeleportEvent(cb),
    /** The local Claude session id a teleport wrote, or null. */
    discoverLocal: (opts: { worktreePath: string; configDir?: string | null; since: string }): Promise<string | null> =>
      ipcRenderer.invoke(IPC.CLOUD_SESSION_DISCOVER_LOCAL, opts),
    openUrl: (url: string): Promise<void> => ipcRenderer.invoke(IPC.CLOUD_SESSION_OPEN_URL, url),
  },

  reviewLoop: {
    getSettings: (): Promise<ReviewLoopSettings> =>
      ipcRenderer.invoke(IPC.REVIEW_LOOP_SETTINGS_GET),
    setSettings: (settings: ReviewLoopSettings): Promise<void> =>
      ipcRenderer.invoke(IPC.REVIEW_LOOP_SETTINGS_SET, settings),
    start: (opts: {
      sessionId: string
      worktreePath: string
      branch: string
      baseBranch: string
      config: ReviewLoopConfig
      prNumber?: number
      claudeTheme?: string
      claudeConfigDir?: string
      repoPath?: string
    }): Promise<void> => ipcRenderer.invoke(IPC.REVIEW_LOOP_START, opts),
    cancel: (sessionId: string): Promise<void> =>
      ipcRenderer.invoke(IPC.REVIEW_LOOP_CANCEL, sessionId),
    getState: (sessionId: string): Promise<ReviewLoopState | null> =>
      ipcRenderer.invoke(IPC.REVIEW_LOOP_STATE_GET, sessionId),
    onStateUpdate: (callback: (state: ReviewLoopState) => void) => {
      const listener = (_e: unknown, state: ReviewLoopState) => callback(state)
      ipcRenderer.on(IPC.REVIEW_LOOP_STATE_UPDATE, listener)
      return () => ipcRenderer.removeListener(IPC.REVIEW_LOOP_STATE_UPDATE, listener)
    },
  },

  sandboxer: {
    checkConfig: (repoPath: string, configPath?: string): Promise<SandboxerConfigCheck> =>
      ipcRenderer.invoke(IPC.SANDBOXER_CHECK_CONFIG, repoPath, configPath),
    status: (worktreePath: string): Promise<SandboxInfo[]> =>
      ipcRenderer.invoke(IPC.SANDBOXER_STATUS, worktreePath),
    stop: (sandbox: SandboxInfo): Promise<void> => ipcRenderer.invoke(IPC.SANDBOXER_STOP, sandbox),
    start: (sandbox: SandboxInfo): Promise<void> => ipcRenderer.invoke(IPC.SANDBOXER_START, sandbox),
    down: (worktreePath: string): Promise<SandboxTeardownReport> =>
      ipcRenderer.invoke(IPC.SANDBOXER_DOWN, worktreePath),
    openUrl: (url: string): Promise<void> => ipcRenderer.invoke(IPC.SANDBOXER_OPEN_URL, url),
    /** Copy the config in and run `sandboxer up`; progress arrives via onJobEvent. */
    up: (repoPath: string, worktreePath: string, configPath?: string): Promise<SandboxJob> =>
      ipcRenderer.invoke(IPC.SANDBOXER_UP, repoPath, worktreePath, configPath),
    /** Build one front-end that sandboxer has not built yet. */
    build: (sandbox: SandboxInfo, label: string): Promise<SandboxJob> =>
      ipcRenderer.invoke(IPC.SANDBOXER_BUILD, sandbox, label),
    job: (worktreePath: string): Promise<SandboxJob | null> =>
      ipcRenderer.invoke(IPC.SANDBOXER_JOB_GET, worktreePath),
    cancelJob: (worktreePath: string): Promise<void> =>
      ipcRenderer.invoke(IPC.SANDBOXER_JOB_CANCEL, worktreePath),
    onJobEvent: (cb: (job: SandboxJob) => void): (() => void) => onSandboxerJobEvent(cb),
  },

  agentBrowser: {
    /** Open a web page in the user's default browser. */
    openExternal: (url: string): Promise<void> => ipcRenderer.invoke(IPC.AGENT_BROWSER_OPEN_EXTERNAL, url),
    /** A link was clicked in a cloud session's claude.ai page. */
    onOpenLink: (cb: (link: AgentBrowserLinkEvent) => void): (() => void) => onAgentBrowserLink(cb),
  },

  notion: {
    loadConfig: (projectId: string): Promise<NotionIntegrationConfig | null> =>
      ipcRenderer.invoke(IPC.NOTION_CONFIG_LOAD, projectId),
    saveConfig: (
      projectId: string,
      config: NotionIntegrationConfig,
      opts?: { backfill?: boolean }
    ): Promise<void> => ipcRenderer.invoke(IPC.NOTION_CONFIG_SAVE, projectId, config, opts),
    testConnection: (token: string, databaseId: string): Promise<NotionTestConnectionResult> =>
      ipcRenderer.invoke(IPC.NOTION_TEST_CONNECTION, token, databaseId),
    getDatabaseSchema: (token: string, databaseId: string): Promise<NotionDatabaseSchema> =>
      ipcRenderer.invoke(IPC.NOTION_GET_DATABASE_SCHEMA, token, databaseId),
    listRelationOptions: (token: string, databaseId: string): Promise<NotionRelationOption[]> =>
      ipcRenderer.invoke(IPC.NOTION_LIST_RELATION_OPTIONS, token, databaseId),
    listUsers: (token: string): Promise<NotionUser[]> =>
      ipcRenderer.invoke(IPC.NOTION_LIST_USERS, token),
    applyWriteBack: (
      projectId: string,
      page: NotionTaskPayload,
      branch: string,
      sessionId: string
    ): Promise<void> =>
      ipcRenderer.invoke(IPC.NOTION_APPLY_WRITE_BACK, projectId, page, branch, sessionId),
    clearPickedUp: (projectId: string): Promise<void> =>
      ipcRenderer.invoke(IPC.NOTION_CLEAR_PICKED_UP, projectId),
    getConfigPath: (): Promise<string> => ipcRenderer.invoke(IPC.NOTION_GET_CONFIG_PATH),
    openTicket: (url: string): Promise<void> => ipcRenderer.invoke(IPC.NOTION_OPEN_TICKET, url),
    onFireTask: (callback: (payload: NotionFireTaskPayload) => void) => {
      const listener = (_e: unknown, payload: NotionFireTaskPayload) => callback(payload)
      ipcRenderer.on(IPC.NOTION_FIRE_TASK, listener)
      return () => ipcRenderer.removeListener(IPC.NOTION_FIRE_TASK, listener)
    },
  },

  /**
   * The `crucible` MCP server's tool calls (an agent dispatching a session,
   * listing sessions or messaging one). Delivered to one window only; it must
   * answer each request with respond().
   */
  sessionDispatch: {
    onRequest: (callback: (req: SessionDispatchRequest) => void) => {
      const listener = (_e: unknown, req: SessionDispatchRequest) => callback(req)
      ipcRenderer.on(IPC.SESSION_DISPATCH_REQUEST, listener)
      return () => ipcRenderer.removeListener(IPC.SESSION_DISPATCH_REQUEST, listener)
    },
    respond: (id: string, response: SessionDispatchResponse): Promise<void> =>
      ipcRenderer.invoke(IPC.SESSION_DISPATCH_RESPOND, id, response),
  },

  remote: {
    getStatus: (): Promise<RemoteStatus> => ipcRenderer.invoke(IPC.REMOTE_GET_STATUS),
    setEnabled: (enabled: boolean): Promise<RemoteStatus> =>
      ipcRenderer.invoke(IPC.REMOTE_SET_ENABLED, enabled),
    regenerateCode: (): Promise<RemoteStatus> => ipcRenderer.invoke(IPC.REMOTE_REGENERATE_CODE),
    revokeAll: (): Promise<RemoteStatus> => ipcRenderer.invoke(IPC.REMOTE_REVOKE_ALL),
    setCloudEnabled: (enabled: boolean): Promise<RemoteStatus> =>
      ipcRenderer.invoke(IPC.REMOTE_SET_CLOUD_ENABLED, enabled),
    regenerateHandle: (): Promise<RemoteStatus> => ipcRenderer.invoke(IPC.REMOTE_REGENERATE_HANDLE),
    setRequireApproval: (enabled: boolean): Promise<RemoteStatus> =>
      ipcRenderer.invoke(IPC.REMOTE_SET_REQUIRE_APPROVAL, enabled),
    approvePairing: (id: string): Promise<RemoteStatus> =>
      ipcRenderer.invoke(IPC.REMOTE_APPROVE_PAIRING, id),
    denyPairing: (id: string): Promise<RemoteStatus> =>
      ipcRenderer.invoke(IPC.REMOTE_DENY_PAIRING, id),
    setPairingMode: (mode: 'qr' | 'code'): Promise<RemoteStatus> =>
      ipcRenderer.invoke(IPC.REMOTE_SET_PAIRING_MODE, mode),
    onStatusChanged: (callback: (status: RemoteStatus) => void) => {
      const listener = (_e: unknown, status: RemoteStatus) => callback(status)
      ipcRenderer.on(IPC.REMOTE_STATUS_CHANGED, listener)
      return () => ipcRenderer.removeListener(IPC.REMOTE_STATUS_CHANGED, listener)
    },
    onPairingRequested: (callback: (pending: PendingPairing[]) => void) => {
      const listener = (_e: unknown, pending: PendingPairing[]) => callback(pending)
      ipcRenderer.on(IPC.REMOTE_PAIRING_REQUESTED, listener)
      return () => ipcRenderer.removeListener(IPC.REMOTE_PAIRING_REQUESTED, listener)
    },
  },

}

interface PendingPairing {
  id: string
  label: string
  mode: 'lan' | 'cloud'
  code: string | null
  createdAt: number
}

interface RemoteStatus {
  enabled: boolean
  running: boolean
  port: number
  urls: string[]
  pairingCode: string | null
  pairingMode: 'qr' | 'code'
  qrPayload: string | null
  devices: { token: string; label: string; createdAt: number }[]
  cloud: {
    enabled: boolean
    handle: string | null
    ticket: string | null
    connected: boolean
    safetyNumber: string | null
  }
  requireApproval: boolean
  pendingPairings: PendingPairing[]
}

export type ApiType = typeof api

contextBridge.exposeInMainWorld('api', api)
