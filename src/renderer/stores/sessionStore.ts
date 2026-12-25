import { create } from 'zustand'
import type { Session, PullRequest, WorktreeInfo, NotionTicketLink, SessionLocation, SessionMode, ClaudeEffort, SessionNameSuggestion } from '../../shared/types'
import { useToastStore } from './toastStore'
import {
  defaultSessionBranch,
  placeholderSessionBranch,
  placeholderSessionName,
  renameMovesBranch,
  sessionRemoteBranch,
  uniqueBranchName,
} from '../../shared/branch-name'
import { namesTask, uniqueSessionName } from '../../shared/session-name'
import { canAssignSessionPR, withAssignedPR } from '../../shared/session-pr'
import { useTerminalStore } from './terminalStore'
import { useCloudSessionStore } from './cloudSessionStore'
import { useVisualAgentStore } from './visualAgentStore'
import { useProjectStore } from './projectStore'
import { projectConfigDir } from '../lib/visualAgents'
import { recoverAbandonedTeleports } from '../lib/teleportRecovery'
import { warnAboutSandboxTeardown } from '../lib/sandboxTeardown'

interface DetachedWorktreeInfo {
  worktreePath: string
  branch: string
}

interface PerProjectContext {
  sessionId: string | null
  prNumber: number | null
  openedAsMainBranch: string | null
  previousMainBranch: string | null
  detachedWorktree: DetachedWorktreeInfo | null
  didStash: boolean
}

// Fire-and-forget save to electron-store (crash-safe)
function saveLastActiveContext(projectId: string, context: PerProjectContext) {
  window.api.session.saveContext(projectId, context as unknown as Record<string, unknown>)
}

async function getLastActiveContext(projectId: string): Promise<PerProjectContext | null> {
  const raw = await window.api.session.getContext(projectId)
  return (raw as PerProjectContext | null) ?? null
}

interface SessionState {
  sessions: Session[]
  currentProjectId: string | null
  activeSessionId: string | null
  activePRNumber: number | null
  didStash: boolean
  detachedWorktree: DetachedWorktreeInfo | null
  openedAsMainBranch: string | null
  previousMainBranch: string | null
  /** A startup prompt queued by createSession, consumed by the Agent tab's visual agent as its first message. */
  pendingStartup: { sessionId: string; command: string } | null
  /** A session whose agent xterm should auto-focus on first attach, consumed by useTerminal. */
  pendingFocusSessionId: string | null
  /**
   * Startup prompts of sessions created in the background (startSession), by
   * session id. A map rather than the single pendingStartup slot, so several
   * sessions started back to back each keep their own first message.
   */
  backgroundStartups: Record<string, string>
  /**
   * Sessions created in the background whose agent should start without
   * being opened. The workspace mounts their Agent tab hidden, so the agent
   * (or the cloud create) runs while the user works elsewhere.
   */
  backgroundSessionIds: string[]
  /** Sessions still being set up by startSession, shown as loading cards. */
  creatingSessions: CreatingSession[]
  loadSessions: (projectId: string) => Promise<void>
  /**
   * Create a worktree session and open it. A blank `name` gets a placeholder
   * (`new-session-3f9a2c`) that the first prompt replaces; see
   * CreateSessionOptions.autoBranch for the branch.
   */
  createSession: (
    projectId: string,
    repoPath: string,
    name: string,
    baseBranch?: string,
    startupCommand?: string,
    notionTicket?: NotionTicketLink,
    options?: CreateSessionOptions
  ) => Promise<void>
  /**
   * Create a repo-root agent: a session with no worktree or branch that runs
   * its agent in the project's main checkout, and open it.
   */
  createRepoAgent: (projectId: string, repoPath: string) => Promise<void>
  /**
   * Create a session in the background: a loading card shows at once while
   * the branch and worktree are made, then the session starts its agent
   * without taking focus (unless the user clicked the card meanwhile, or no
   * session is open). Failures stay on the card. Resolves when done; never throws.
   */
  startSession: (request: StartSessionRequest) => Promise<void>
  /** Open a loading card's session as soon as it is ready. */
  openWhenReady: (pendingId: string) => void
  /** Drop a failed loading card. */
  dismissCreatingSession: (pendingId: string) => void
  /**
   * Its agent did something (a prompt, a question, a finished turn): move
   * `lastActiveAt` on. Cheap to call for every event: the list changes at most
   * every ACTIVITY_STEP_MS per session and is saved once things go quiet.
   * `projectId` finds a session of a project that isn't on screen.
   */
  recordActivity: (sessionId: string, projectId?: string) => void
  /** Merge `patch` into one session and persist it (location, cloud link, …). */
  patchSession: (projectId: string, sessionId: string, patch: Partial<Omit<Session, 'id' | 'projectId'>>) => Promise<void>
  /**
   * Remove the session's worktree (and its app-created branch), its terminals
   * and the session itself. `opts.deleteRemoteBranch` also deletes the branch
   * on origin, best effort.
   */
  removeSession: (
    projectId: string,
    repoPath: string,
    sessionId: string,
    opts?: { deleteRemoteBranch?: boolean }
  ) => Promise<void>
  renameSession: (projectId: string, repoPath: string, sessionId: string, newName: string) => Promise<void>
  /**
   * Assign a pull request to a repo-root session (one with no worktree, so no
   * branch to match a PR on), or with `null` clear it.
   */
  assignSessionPR: (projectId: string, sessionId: string, prNumber: number | null) => Promise<void>
  /**
   * Name a session still on its placeholder name (`namePending`) and/or
   * placeholder branch (`branchPending`) from the first message sent to it,
   * via a quick Haiku turn; a pending branch is renamed in place to the
   * suggested `feat/…`, `fix/…` or `chore/…`. No-op for any other session, or
   * for whatever the user renamed meanwhile.
   */
  nameFromFirstMessage: (sessionId: string, message: string) => Promise<void>
  /**
   * Point each local worktree session at the branch its worktree is actually
   * on, when the agent switched to (or created) another branch, so its PR is
   * still found. Detached or unreadable worktrees are left alone.
   */
  followWorktreeBranches: (projectId: string) => Promise<void>
  /**
   * Record (or with `null`, forget) the Claude session + model a visual agent
   * tab is on, so the next app launch resumes the same conversation.
   */
  setSessionVisualAgent: (
    projectId: string,
    sessionId: string,
    tabKey: string,
    entry: { claudeSessionId: string; model: string; effort?: ClaudeEffort | null } | null
  ) => Promise<void>
  setActiveSession: (id: string, repoPath?: string) => Promise<void>
  openPR: (repoPath: string, pr: PullRequest) => Promise<void>
  /**
   * Legacy cleanup: PRs used to open in their own `pr-<n>` worktree. They no
   * longer do, but any left on disk are torn down by the PR poll loop once
   * their PR is no longer open.
   */
  reconcilePRWorktrees: (repoPath: string, openPRNumbers: number[]) => Promise<void>
  openAsMainBranch: (repoPath: string, sessionId: string) => Promise<void>
  returnToWorktree: (repoPath: string) => Promise<void>
  clearActiveContext: () => Promise<void>
  openBranch: (projectId: string, repoPath: string, branch: string, sessionName: string) => Promise<void>
  importWorktree: (projectId: string, worktree: WorktreeInfo) => Promise<void>
  consumePendingStartup: (sessionId: string) => string | null
  consumePendingFocus: (sessionId: string) => boolean
}

/** A session startSession is still setting up (or failed to). */
export interface CreatingSession {
  id: string
  projectId: string
  /** What the card shows: the name if given, else the start of the task. */
  label: string
  location: SessionLocation
  phase: 'naming' | 'branch' | 'starting'
  /** Open the session once it exists (the user clicked the card). */
  openWhenReady?: boolean
  error?: string
}

export interface StartSessionRequest {
  projectId: string
  repoPath: string
  name: string
  /** Blank: the repo's default branch, looked up in the background. */
  baseBranch?: string
  startupCommand?: string
  options?: Omit<CreateSessionOptions, 'background'>
}

export interface CreateSessionOptions {
  /**
   * Set by startSession: create without opening the session (unless its card
   * asks to be opened), reporting progress to the loading card `pendingId`.
   */
  background?: { pendingId: string }
  /**
   * 'cloud' runs the agent in Claude Code on the web: the worktree is created
   * as usual and the session saved with `cloudPending` (the startup command is
   * its task, required); its Agent tab then pushes the branch and runs the
   * interactive `claude --cloud` that creates the cloud session. Default/omitted
   * is 'local'.
   */
  location?: SessionLocation
  /** Branch to create for the session. Defaults to `session/<name>`. */
  branchName?: string
  /**
   * With no `branchName`: name the branch from the first prompt (`feat/…`,
   * `fix/…`, `chore/…`) instead of `session/<name>`. A local single-branch
   * session starts on a placeholder branch that is renamed once the name comes
   * back. A cloud session or orchestrator is handed its branch when it starts,
   * so its startup prompt is named before the worktree is created instead (and
   * it keeps the placeholder when there is no prompt or naming fails).
   */
  autoBranch?: boolean
  /**
   * How the session treats branches, cloud or local. Default 'single-branch'.
   * A cloud orchestrator is told so in its task; a local one is saved with
   * `mode` and its agents get the orchestrator system prompt.
   */
  mode?: SessionMode
  /** Cloud only: start in auto permission mode. Default true. */
  cloudAutoMode?: boolean
  /** Cloud only: model effort (`--effort`). Omitted: the account default. */
  cloudEffort?: ClaudeEffort
  /**
   * Local only: model effort (`--effort`) the session's agents start on.
   * Omitted: the project's default local effort (Settings → Project Defaults);
   * null: the account default, whatever the project says.
   */
  localEffort?: ClaudeEffort | null
}

async function restoreDetachedWorktree(info: DetachedWorktreeInfo | null) {
  if (!info) return
  const { addToast } = useToastStore.getState()
  try {
    await window.api.git.restoreWorktree(info.worktreePath, info.branch)
  } catch (err) {
    addToast('error', `Failed to restore worktree branch: ${err instanceof Error ? err.message : String(err)}`)
  }
}

/**
 * A session is gone for good: let the main process drop what it holds for it
 * (agents and their transcripts in memory, cloud runs, usage polling,
 * notification context). Best effort; nothing waits on it.
 */
function disposeSession(sessionId: string): void {
  try {
    void window.api.session.dispose?.(sessionId)?.catch?.(() => {})
  } catch {
    // An older preload without dispose.
  }
}

// Sort sessions by createdAt descending (newest first) for stable display order
function sortByCreatedAtDesc(sessions: Session[]): Session[] {
  return [...sessions].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
}

/** Rows show minutes, so finer steps would only cost renders. */
export const ACTIVITY_STEP_MS = 30_000
const ACTIVITY_SAVE_DELAY_MS = 5_000

/** Activity not saved yet: project id → session id → ISO time. */
const unsavedActivity = new Map<string, Map<string, string>>()
let activityTimer: ReturnType<typeof setTimeout> | null = null

function withActivity(sessions: Session[], times: Map<string, string> | undefined): Session[] {
  if (!times?.size) return sessions
  return sessions.map((s) => {
    const at = times.get(s.id)
    return at && at > (s.lastActiveAt ?? '') ? { ...s, lastActiveAt: at } : s
  })
}

async function saveActivity(): Promise<void> {
  const pending = [...unsavedActivity]
  unsavedActivity.clear()
  for (const [projectId, times] of pending) {
    try {
      const listed = await window.api.session.list(projectId)
      // The project on screen may hold changes that aren't on disk yet.
      const { currentProjectId, sessions } = useSessionStore.getState()
      await window.api.session.save(projectId, withActivity(currentProjectId === projectId ? sessions : listed, times))
    } catch {
      // Only a timestamp: the next event writes it again.
    }
  }
}

let loadSessionsRequestId = 0
/** Sessions whose name is being suggested right now, so a second message doesn't ask twice. */
const naming = new Set<string>()

function withoutNamePending(session: Session): Session {
  const { namePending: _, ...rest } = session
  return rest
}

function withoutPending(session: Session): Session {
  const { namePending: _n, branchPending: _b, ...rest } = session
  return rest
}

/** Ask Haiku for a name and branch, on the project's Claude account. Best effort: null on any failure. */
async function suggestNaming(projectId: string, text: string): Promise<SessionNameSuggestion | null> {
  const { projects, claudeAccounts } = useProjectStore.getState()
  const project = projects.find((p) => p.id === projectId)
  try {
    return (await window.api.session.suggestName(text, projectConfigDir(project, claudeAccounts))) ?? null
  } catch {
    return null
  }
}

/** `branch`, made unique against the repo's local branches (best effort). */
async function freeBranchName(repoPath: string, branch: string, ignore?: string): Promise<string> {
  let taken: string[] = []
  try {
    taken = await window.api.git.listBranches(repoPath)
  } catch {
    // Creating or renaming still refuses a clash; this just avoids most.
  }
  return uniqueBranchName(branch, taken.filter((b) => b !== ignore))
}

/**
 * A session whose branch should follow whatever its worktree has checked out:
 * a local session with its own worktree. Cloud sessions reconcile on teleport.
 */
const followsWorktreeBranch = (s: Session): boolean =>
  !s.repoRoot && !!s.branchName && !!s.worktreePath && !s.cloud && !s.cloudPending && s.location !== 'cloud'

/** The first free `agent-N` name, so a new repo-root agent never clashes with a session. */
export function nextRepoAgentName(sessions: Session[]): string {
  const taken = new Set(sessions.map((s) => s.name))
  let n = 1
  while (taken.has(`agent-${n}`)) n++
  return `agent-${n}`
}

export const useSessionStore = create<SessionState>((set, get) => ({
  sessions: [],
  currentProjectId: null,
  activeSessionId: null,
  activePRNumber: null,
  didStash: false,
  detachedWorktree: null,
  openedAsMainBranch: null,
  previousMainBranch: null,
  pendingStartup: null,
  pendingFocusSessionId: null,
  backgroundStartups: {},
  backgroundSessionIds: [],
  creatingSessions: [],

  loadSessions: async (projectId: string) => {
    // Save current context for the project we're leaving
    const prevProjectId = get().currentProjectId
    if (prevProjectId && prevProjectId !== projectId) {
      saveLastActiveContext(prevProjectId, {
        sessionId: get().activeSessionId,
        prNumber: get().activePRNumber,
        openedAsMainBranch: get().openedAsMainBranch,
        previousMainBranch: get().previousMainBranch,
        detachedWorktree: get().detachedWorktree,
        didStash: get().didStash,
      })
    }

    const thisRequestId = ++loadSessionsRequestId
    const listed = await window.api.session.list(projectId)
    if (thisRequestId !== loadSessionsRequestId) return  // stale response, discard
    // Teleports abandoned before anything was saved locally go back to the cloud.
    const project = useProjectStore.getState().projects.find((p) => p.id === projectId)
    const recovered = await recoverAbandonedTeleports(listed, {
      configDir: projectConfigDir(project, useProjectStore.getState().claudeAccounts),
      liveTeleports: useCloudSessionStore.getState().teleports,
    })
    if (thisRequestId !== loadSessionsRequestId) return
    if (recovered !== listed) await window.api.session.save(projectId, recovered)
    const sessions = sortByCreatedAtDesc(withActivity(recovered, unsavedActivity.get(projectId)))
    const currentId = get().activeSessionId
    const stillExists = currentId && sessions.some((s) => s.id === currentId)

    // Check for a previously saved context for this project
    const saved = await getLastActiveContext(projectId)
    const savedSessionExists = saved?.sessionId && sessions.some((s) => s.id === saved.sessionId)
    const savedPRExists = saved?.prNumber != null

    let activeSessionId: string | null
    let activePRNumber: number | null = null

    if (stillExists) {
      // Same project reload — keep current selection
      activeSessionId = currentId
      activePRNumber = get().activePRNumber
    } else if (savedSessionExists || savedPRExists) {
      // Returning to a project — restore last active context
      activeSessionId = savedSessionExists ? saved!.sessionId : null
      activePRNumber = saved!.prNumber
    } else {
      // Fallback to first session
      activeSessionId = sessions.length > 0 ? sessions[0].id : null
    }

    // Restore or clear main-branch state
    let openedAsMainBranch: string | null = null
    let previousMainBranch: string | null = null
    let detachedWorktree: DetachedWorktreeInfo | null = null
    let didStash = false

    if (stillExists) {
      // Same project reload — keep current state
      openedAsMainBranch = get().openedAsMainBranch
      previousMainBranch = get().previousMainBranch
      detachedWorktree = get().detachedWorktree
      didStash = get().didStash
    } else if (saved) {
      // Returning to a project — restore saved main-branch state
      openedAsMainBranch = saved.openedAsMainBranch ?? null
      previousMainBranch = saved.previousMainBranch ?? null
      detachedWorktree = saved.detachedWorktree ?? null
      didStash = saved.didStash ?? false
    }

    set({
      sessions,
      currentProjectId: projectId,
      activeSessionId,
      activePRNumber,
      openedAsMainBranch,
      previousMainBranch,
      detachedWorktree,
      didStash,
    })
  },

  createSession: async (projectId, repoPath, name, baseBranch, startupCommand, notionTicket, options) => {
    const cloud = options?.location === 'cloud'
    if (cloud && !startupCommand?.trim()) {
      throw new Error('A cloud session needs a task — pick a startup prompt or describe the task')
    }
    const orchestrator = options?.mode === 'orchestrator'
    const takenNames = () => get().sessions.map((s) => s.name)
    let sessionName = name.trim()
    let branchName = options?.branchName?.trim() || undefined
    let namePending = !sessionName
    let branchPending = !branchName && !!options?.autoBranch
    const task = startupCommand?.trim() ?? ''
    const pendingId = options?.background?.pendingId
    const setPhase = (phase: CreatingSession['phase']) => {
      if (!pendingId) return
      set({ creatingSessions: get().creatingSessions.map((c) => (c.id === pendingId ? { ...c, phase } : c)) })
    }

    // Name it from the task now, before the worktree exists, so the agent
    // starts on its real branch. Renaming the branch after the agent has
    // started races it: by the time Haiku replies the agent has often made a
    // branch of its own or pushed, the rename is skipped, and the session is
    // left on a placeholder no PR will ever match. (A cloud session or
    // orchestrator is also handed its branch when it starts.)
    if (namesTask(task) && (namePending || branchPending)) {
      setPhase('naming')
      const suggested = await suggestNaming(projectId, task)
      if (suggested && namePending) {
        sessionName = uniqueSessionName(suggested.name, takenNames())
        namePending = false
      }
      if (suggested?.branch && branchPending) {
        branchName = await freeBranchName(repoPath, suggested.branch)
        branchPending = false
      }
    }

    if (!sessionName) sessionName = placeholderSessionName()
    if (branchPending) branchName = placeholderSessionBranch(sessionName, namePending)
    // Handed its branch at start: a placeholder it still has stays put.
    if (cloud || orchestrator) branchPending = false

    setPhase('branch')
    const worktreeInfo = await window.api.worktree.create(repoPath, sessionName, baseBranch, branchName)
    setPhase('starting')
    const session: Session = {
      id: crypto.randomUUID(),
      name: sessionName,
      branchName: worktreeInfo.branch,
      worktreePath: worktreeInfo.path,
      projectId,
      createdAt: new Date().toISOString(),
      lastActiveAt: new Date().toISOString(),
      baseBranch,
      notionTicket,
      ownsBranch: true,
      ...(namePending ? { namePending: true } : {}),
      ...(branchPending ? { branchPending: true } : {}),
    }

    if (cloud) {
      // Creating the cloud side is interactive (`claude --cloud <task>` in a
      // PTY), so the session is saved as pending and its Agent tab drives the
      // CLI until the new session's URL shows up (CloudAgentHost).
      session.location = 'cloud'
      session.cloudPending = {
        task: startupCommand!.trim(),
        branch: worktreeInfo.branch,
        ...(options?.mode === 'orchestrator' ? { mode: 'orchestrator' as const } : {}),
        ...(options?.cloudAutoMode === false ? { autoMode: false } : {}),
        ...(options?.cloudEffort ? { effort: options.cloudEffort } : {}),
        createdAt: new Date().toISOString(),
      }
    } else {
      if (options?.mode === 'orchestrator') session.mode = 'orchestrator'
      const effort =
        options?.localEffort !== undefined
          ? options.localEffort
          : useProjectStore.getState().projects.find((p) => p.id === projectId)?.defaultLocalEffort
      if (effort) session.effort = effort
    }

    const sessions = sortByCreatedAtDesc([...get().sessions, session])
    // Background creates can overlap: put the session in state before saving,
    // so the next one's list includes it rather than overwriting it.
    if (pendingId && get().currentProjectId === projectId) set({ sessions })
    await window.api.session.save(projectId, sessions)
    // Its Agent tab starts the interactive create on first mount.
    if (cloud) useCloudSessionStore.getState().requestAutoStart(session.id)
    // Kept per session, so the first message still goes out if the user has
    // switched project meanwhile and opens this session later.
    if (pendingId && startupCommand && !cloud) {
      set({ backgroundStartups: { ...get().backgroundStartups, [session.id]: startupCommand } })
    }
    if (get().currentProjectId !== projectId) return
    const card = pendingId ? get().creatingSessions.find((c) => c.id === pendingId) : undefined
    // In the background, stay where the user is: mount the new session's agent
    // hidden so it starts working, and leave the active session alone — unless
    // they asked for it (clicked its loading card) or nothing is open.
    if (pendingId && !card?.openWhenReady && get().activeSessionId) {
      set({ backgroundSessionIds: [...get().backgroundSessionIds, session.id] })
      if ((namePending || branchPending) && !cloud && namesTask(task)) {
        void get().nameFromFirstMessage(session.id, task)
      }
      return
    }
    await restoreDetachedWorktree(get().detachedWorktree)
    set({
      // In the background, other sessions may have landed since the save.
      sessions: pendingId ? get().sessions : sessions,
      activeSessionId: session.id,
      activePRNumber: null,
      detachedWorktree: null,
      // A cloud session already has its task; only a local agent consumes the prompt.
      // (A background create's prompt is already in backgroundStartups.)
      ...(pendingId ? {} : { pendingStartup: startupCommand && !cloud ? { sessionId: session.id, command: startupCommand } : null }),
      pendingFocusSessionId: session.id,
    })
    saveLastActiveContext(projectId, { sessionId: session.id, prNumber: null, openedAsMainBranch: null, previousMainBranch: null, detachedWorktree: null, didStash: false })
    // The startup prompt is the first message: name from it straight away
    // rather than waiting for the next one typed into the Agent tab.
    if ((namePending || branchPending) && !cloud && namesTask(task)) {
      void get().nameFromFirstMessage(session.id, task)
    }
  },

  createRepoAgent: async (projectId, repoPath) => {
    const now = new Date().toISOString()
    const session: Session = {
      id: crypto.randomUUID(),
      name: nextRepoAgentName(get().sessions),
      branchName: '',
      worktreePath: repoPath,
      projectId,
      createdAt: now,
      lastActiveAt: now,
      repoRoot: true,
      namePending: true,
    }
    const sessions = sortByCreatedAtDesc([...get().sessions, session])
    await window.api.session.save(projectId, sessions)
    if (get().currentProjectId !== projectId) return
    await restoreDetachedWorktree(get().detachedWorktree)
    set({
      sessions,
      activeSessionId: session.id,
      activePRNumber: null,
      detachedWorktree: null,
    })
    saveLastActiveContext(projectId, { sessionId: session.id, prNumber: null, openedAsMainBranch: null, previousMainBranch: null, detachedWorktree: null, didStash: false })
  },

  startSession: async ({ projectId, repoPath, name, baseBranch, startupCommand, options }) => {
    const pendingId = crypto.randomUUID()
    const label = name.trim() || startupCommand?.trim().split('\n')[0].slice(0, 60) || 'New session'
    set({
      creatingSessions: [
        {
          id: pendingId,
          projectId,
          label,
          location: options?.location === 'cloud' ? 'cloud' : 'local',
          phase: 'branch',
          // Nothing open to stay on: open the new session when it is ready.
          ...(get().activeSessionId ? {} : { openWhenReady: true }),
        },
        ...get().creatingSessions,
      ],
    })
    try {
      let base = baseBranch?.trim() || undefined
      if (!base) {
        try {
          base = (await window.api.git.defaultBranch(repoPath)) || undefined
        } catch {
          base = undefined
        }
      }
      await get().createSession(projectId, repoPath, name, base, startupCommand, undefined, {
        ...options,
        background: { pendingId },
      })
      set({ creatingSessions: get().creatingSessions.filter((c) => c.id !== pendingId) })
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      set({
        creatingSessions: get().creatingSessions.map((c) => (c.id === pendingId ? { ...c, error: message } : c)),
      })
      useToastStore.getState().addToast('error', `Couldn't start ${label}: ${message}`)
    }
  },

  openWhenReady: (pendingId) => {
    set({
      creatingSessions: get().creatingSessions.map((c) => (c.id === pendingId ? { ...c, openWhenReady: true } : c)),
    })
  },

  dismissCreatingSession: (pendingId) => {
    set({ creatingSessions: get().creatingSessions.filter((c) => c.id !== pendingId) })
  },

  recordActivity: (sessionId, projectId) => {
    const now = Date.now()
    const shown = get().sessions.find((s) => s.id === sessionId)
    const owner = shown?.projectId ?? projectId
    if (!owner) return
    const last = shown?.lastActiveAt ?? unsavedActivity.get(owner)?.get(sessionId)
    if (last && now - Date.parse(last) < ACTIVITY_STEP_MS) return
    const at = new Date(now).toISOString()
    const times = unsavedActivity.get(owner) ?? new Map<string, string>()
    unsavedActivity.set(owner, times.set(sessionId, at))
    if (shown) set({ sessions: get().sessions.map((s) => (s.id === sessionId ? { ...s, lastActiveAt: at } : s)) })
    if (activityTimer) clearTimeout(activityTimer)
    activityTimer = setTimeout(() => void saveActivity(), ACTIVITY_SAVE_DELAY_MS)
  },

  patchSession: async (projectId, sessionId, patch) => {
    if (!get().sessions.some((s) => s.id === sessionId)) return
    const sessions = get().sessions.map((s) => (s.id === sessionId ? { ...s, ...patch } : s))
    await window.api.session.save(projectId, sessions)
    if (get().currentProjectId === projectId) set({ sessions })
  },

  consumePendingStartup: (sessionId: string) => {
    const background = get().backgroundStartups[sessionId]
    if (background !== undefined) {
      const { [sessionId]: _, ...rest } = get().backgroundStartups
      set({ backgroundStartups: rest })
      return background
    }
    const pending = get().pendingStartup
    if (!pending || pending.sessionId !== sessionId) return null
    set({ pendingStartup: null })
    return pending.command
  },

  consumePendingFocus: (sessionId: string) => {
    if (get().pendingFocusSessionId !== sessionId) return false
    set({ pendingFocusSessionId: null })
    return true
  },

  removeSession: async (projectId, repoPath, sessionId, opts) => {
    const before = get().sessions
    const session = before.find((s) => s.id === sessionId)
    const index = session ? before.indexOf(session) : -1
    const visible = () => get().currentProjectId === projectId

    // Hide it straight away, so a delete feels instant even though the
    // worktree (and any sandbox) can take a while to tear down. If the
    // teardown fails it comes back below so the user can try again.
    if (session && visible()) {
      const sessions = get().sessions.filter((s) => s.id !== sessionId)
      set({
        sessions,
        activeSessionId:
          get().activeSessionId === sessionId ? (sessions[0]?.id ?? null) : get().activeSessionId,
      })
    }

    // Stop everything running in the worktree first (terminals, dev servers,
    // agents): anything still alive keeps writing files (.claude settings,
    // .vite caches) into the directory after it has been removed.
    await useTerminalStore.getState().killAllForSession(sessionId)
    await window.api.terminal.killSession(sessionId)
    await useVisualAgentStore.getState().releaseSession(sessionId)

    // A repo-root agent runs in the main checkout: there is no worktree or
    // branch to remove, and the repo itself must never be touched.
    if (session && !session.repoRoot) {
      try {
        // session/* branches are always cleaned up by the main process; a
        // custom-named branch only when the app created it.
        const report = await window.api.worktree.remove(
          repoPath,
          session.worktreePath,
          session.ownsBranch && session.branchName ? { deleteBranch: session.branchName } : undefined
        )
        warnAboutSandboxTeardown(report, repoPath)
      } catch (err) {
        const reason = err instanceof Error ? err.message : String(err)
        // A cloud session's work lives on claude.ai and origin, not in its
        // local worktree, so a failed teardown must not keep it in the
        // sidebar (its PR merged, or the user deleted it): drop it anyway and
        // say what is left on disk.
        if (session.location === 'cloud') {
          useToastStore
            .getState()
            .addToast('error', `Removed "${session.name}", but its local worktree is still on disk: ${reason}`)
          const sessions = (visible() ? get().sessions : before).filter((s) => s.id !== sessionId)
          await window.api.session.save(projectId, sessions)
          if (visible()) set({ sessions })
          disposeSession(sessionId)
          return
        }
        // A worktree that was already gone is not an error (the main process
        // treats it as removed), so this means files are still on disk: put
        // the session back rather than lose track of them.
        useToastStore
          .getState()
          .addToast(
            'error',
            `Couldn't delete "${session.name}": ${reason}. It's back in the list so you can try again.`
          )
        if (visible() && !get().sessions.some((s) => s.id === sessionId)) {
          const sessions = [...get().sessions]
          sessions.splice(Math.min(index, sessions.length), 0, session)
          set({ sessions })
        }
        return
      }
      const remoteBranch = sessionRemoteBranch(session)
      if (opts?.deleteRemoteBranch && remoteBranch) {
        try {
          await window.api.worktree.deleteRemoteBranch(repoPath, remoteBranch)
        } catch (err) {
          useToastStore
            .getState()
            .addToast('error', `Couldn't delete origin/${remoteBranch}: ${err instanceof Error ? err.message : String(err)}`)
        }
      }
    }

    // Persist from the live list when this project is still shown (it may have
    // gained sessions meanwhile), otherwise from the list we started with.
    const sessions = (visible() ? get().sessions : before).filter((s) => s.id !== sessionId)
    await window.api.session.save(projectId, sessions)
    if (visible()) set({ sessions })
    disposeSession(sessionId)
  },

  renameSession: async (projectId, repoPath, sessionId, newName) => {
    const trimmed = newName.trim()
    if (!trimmed) throw new Error('Name cannot be empty')
    if (!/^[A-Za-z0-9._/-]+$/.test(trimmed)) {
      throw new Error('Name can only contain letters, numbers, dots, dashes, underscores and slashes')
    }
    const session = get().sessions.find((s) => s.id === sessionId)
    if (!session) throw new Error('Session not found')
    if (session.name === trimmed) return
    if (get().sessions.some((s) => s.id !== sessionId && s.name === trimmed)) {
      throw new Error('Another session already uses this name')
    }

    // A cloud (or teleported) session's branch is bound to the cloud session
    // on origin, and a custom branch is the user's choice: only the display
    // name changes. A local session still on its default `session/<name>`
    // branch follows the new name.
    let newBranch = session.branchName
    if (renameMovesBranch(session)) {
      ;({ newBranch } = await window.api.worktree.renameBranch(
        repoPath,
        session.worktreePath,
        session.branchName,
        defaultSessionBranch(trimmed)
      ))
    }

    // A name the user picked is never replaced by a suggested one, and a
    // branch that followed it is no longer a placeholder either.
    const moved = newBranch !== session.branchName
    const sessions = get().sessions.map((s) =>
      s.id === sessionId
        ? { ...(moved ? withoutPending(s) : withoutNamePending(s)), name: trimmed, branchName: newBranch }
        : s
    )
    await window.api.session.save(projectId, sessions)
    if (get().currentProjectId !== projectId) return
    set({ sessions })
  },

  assignSessionPR: async (projectId, sessionId, prNumber) => {
    const session = get().sessions.find((s) => s.id === sessionId)
    if (!session) throw new Error('Session not found')
    if (!canAssignSessionPR(session)) {
      throw new Error('Only a session with no worktree can have a PR assigned: a worktree session uses its branch\'s PR')
    }
    if ((session.prNumber ?? null) === prNumber) return
    const sessions = get().sessions.map((s) => (s.id === sessionId ? withAssignedPR(s, prNumber) : s))
    await window.api.session.save(projectId, sessions)
    if (get().currentProjectId !== projectId) return
    set({ sessions })
  },

  nameFromFirstMessage: async (sessionId, message) => {
    const session = get().sessions.find((s) => s.id === sessionId)
    const text = message.trim()
    // A bare slash command says nothing about the task: wait for a real message.
    if (!session || !(session.namePending || session.branchPending) || !namesTask(text) || naming.has(sessionId)) return
    naming.add(sessionId)
    const { projectId, name: placeholder, branchName: placeholderBranch } = session
    try {
      const suggested = await suggestNaming(projectId, text)
      if (get().currentProjectId !== projectId) return
      const current = get().sessions.find((s) => s.id === sessionId)
      if (!current) return

      // Renamed while Haiku was thinking: the user's name stays.
      const name =
        current.namePending && current.name === placeholder && suggested
          ? uniqueSessionName(suggested.name, get().sessions.filter((s) => s.id !== sessionId).map((s) => s.name))
          : current.name

      // The branch only moves while it is still the untouched placeholder; the
      // main process re-checks that (and that it was never pushed) on disk.
      let branchName = current.branchName
      const repoPath = useProjectStore.getState().projects.find((p) => p.id === projectId)?.repoPath
      if (current.branchPending && current.branchName === placeholderBranch && suggested?.branch && repoPath) {
        try {
          const target = await freeBranchName(repoPath, suggested.branch, placeholderBranch)
          ;({ newBranch: branchName } = await window.api.worktree.renameBranch(
            repoPath,
            current.worktreePath,
            placeholderBranch,
            target,
            { placeholder: true }
          ))
        } catch (err) {
          useToastStore
            .getState()
            .addToast('error', `Couldn't rename branch ${placeholderBranch}: ${err instanceof Error ? err.message : String(err)}`)
        }
      }

      // Re-read: the session may have changed during the rename.
      const latest = get().sessions.find((s) => s.id === sessionId)
      if (!latest || get().currentProjectId !== projectId) return
      const sessions = get().sessions.map((s) =>
        s.id === sessionId
          ? {
              ...withoutPending(s),
              name: s.name === current.name ? name : s.name,
              branchName: s.branchName === current.branchName ? branchName : s.branchName,
            }
          : s
      )
      await window.api.session.save(projectId, sessions)
      if (get().currentProjectId !== projectId) return
      set({ sessions })
    } finally {
      naming.delete(sessionId)
    }
  },

  followWorktreeBranches: async (projectId) => {
    const candidates = get().sessions.filter(
      (s) => s.projectId === projectId && followsWorktreeBranch(s) && !naming.has(s.id)
    )
    if (candidates.length === 0) return
    const actual = new Map<string, string>()
    await Promise.all(
      candidates.map(async (s) => {
        try {
          const branch = await window.api.worktree.currentBranch(s.worktreePath)
          if (branch && branch !== s.branchName) actual.set(s.id, branch)
        } catch {
          // Worktree missing or unreadable: leave the session as it is.
        }
      })
    )
    if (actual.size === 0 || get().currentProjectId !== projectId) return
    const sessions = get().sessions.map((s) => {
      const branch = actual.get(s.id)
      // Re-check against the live session: it may have moved meanwhile.
      const original = candidates.find((c) => c.id === s.id)
      if (!branch || !original || s.branchName !== original.branchName) return s
      // The agent made this branch, not the app: deleting the session must not
      // delete it as if the app owned it (a session/* placeholder still goes).
      const { branchPending: _b, ...rest } = s
      return { ...rest, branchName: branch, ownsBranch: false }
    })
    await window.api.session.save(projectId, sessions)
    if (get().currentProjectId === projectId) set({ sessions })
  },

  setSessionVisualAgent: async (projectId, sessionId, tabKey, entry) => {
    const current = get().sessions.find((s) => s.id === sessionId)
    if (!current) return
    const held = current.visualAgents?.[tabKey]
    if (
      entry === null
        ? !held
        : held?.claudeSessionId === entry.claudeSessionId &&
          held?.model === entry.model &&
          (entry.effort === undefined || held?.effort === entry.effort)
    ) return
    const sessions = get().sessions.map((s) => {
      if (s.id !== sessionId) return s
      const visualAgents = { ...s.visualAgents }
      if (entry === null) delete visualAgents[tabKey]
      else {
        const effort = entry.effort !== undefined ? entry.effort : held?.effort
        visualAgents[tabKey] = {
          claudeSessionId: entry.claudeSessionId,
          model: entry.model,
          ...(effort !== undefined ? { effort } : {}),
        }
      }
      const next: Session = { ...s, visualAgents }
      if (Object.keys(visualAgents).length === 0) delete next.visualAgents
      return next
    })
    await window.api.session.save(projectId, sessions)
    if (get().currentProjectId === projectId) set({ sessions })
  },

  openBranch: async (projectId, repoPath, branch, sessionName) => {
    const worktreeInfo = await window.api.worktree.createFromBranch(repoPath, sessionName, branch)
    const session: Session = {
      id: crypto.randomUUID(),
      name: sessionName,
      branchName: worktreeInfo.branch,
      worktreePath: worktreeInfo.path,
      projectId,
      createdAt: new Date().toISOString(),
      lastActiveAt: new Date().toISOString(),
    }

    const sessions = sortByCreatedAtDesc([...get().sessions, session])
    await window.api.session.save(projectId, sessions)
    if (get().currentProjectId !== projectId) return
    await restoreDetachedWorktree(get().detachedWorktree)
    set({ sessions, activeSessionId: session.id, activePRNumber: null, detachedWorktree: null })
    saveLastActiveContext(projectId, { sessionId: session.id, prNumber: null, openedAsMainBranch: null, previousMainBranch: null, detachedWorktree: null, didStash: false })
  },

  importWorktree: async (projectId, worktree) => {
    // Derive session name from the worktree directory name
    const segments = worktree.path.split('/')
    const name = segments[segments.length - 1] || worktree.branch

    const session: Session = {
      id: crypto.randomUUID(),
      name,
      branchName: worktree.branch,
      worktreePath: worktree.path,
      projectId,
      createdAt: new Date().toISOString(),
      lastActiveAt: new Date().toISOString(),
    }

    const sessions = sortByCreatedAtDesc([...get().sessions, session])
    await window.api.session.save(projectId, sessions)
    if (get().currentProjectId !== projectId) return
    await restoreDetachedWorktree(get().detachedWorktree)
    set({ sessions, activeSessionId: session.id, activePRNumber: null, detachedWorktree: null })
    saveLastActiveContext(projectId, { sessionId: session.id, prNumber: null, openedAsMainBranch: null, previousMainBranch: null, detachedWorktree: null, didStash: false })
  },

  setActiveSession: async (id: string, repoPath?: string) => {
    const { openedAsMainBranch } = get()
    // If a session is opened as main branch, preserve that state —
    // don't restore the worktree or undo the checkout until the user
    // explicitly clicks "Return to worktree".
    if (openedAsMainBranch) {
      set({ activeSessionId: id, activePRNumber: null })
    } else {
      const { detachedWorktree } = get()
      await restoreDetachedWorktree(detachedWorktree)
      set({ activeSessionId: id, activePRNumber: null, didStash: false, detachedWorktree: null })
    }
    const projectId = get().currentProjectId
    if (projectId) saveLastActiveContext(projectId, {
      sessionId: id,
      prNumber: null,
      openedAsMainBranch: get().openedAsMainBranch,
      previousMainBranch: get().previousMainBranch,
      detachedWorktree: get().detachedWorktree,
      didStash: get().didStash,
    })
  },

  openPR: async (_repoPath, pr) => {
    // PRs are view-only: clicking one just switches the UI to it. Nothing is
    // checked out — no worktree, and the main repo's branch is left alone.
    set({
      activeSessionId: null,
      activePRNumber: pr.number,
      didStash: false,
      detachedWorktree: null,
    })

    const projectId = get().currentProjectId
    if (projectId) saveLastActiveContext(projectId, {
      sessionId: null,
      prNumber: pr.number,
      openedAsMainBranch: get().openedAsMainBranch,
      previousMainBranch: get().previousMainBranch,
      detachedWorktree: get().detachedWorktree,
      didStash: get().didStash,
    })
  },

  reconcilePRWorktrees: async (repoPath, openPRNumbers) => {
    let existing: Array<{ prNumber: number; path: string; branch: string | null }>
    try {
      existing = await window.api.worktree.listPR(repoPath)
    } catch {
      return
    }
    const openSet = new Set(openPRNumbers)
    const stale = existing.filter((w) => !openSet.has(w.prNumber))
    if (stale.length === 0) return

    await Promise.all(stale.map(async (w) => {
      try {
        warnAboutSandboxTeardown(await window.api.worktree.removePR(repoPath, w.prNumber), repoPath)
      } catch (err) {
        // Best-effort; will retry on next poll.
        console.warn(`Couldn't remove PR #${w.prNumber} worktree:`, err)
      }
    }))

    // If the active PR was torn down, clear it so the user isn't stuck on a
    // stale view.
    const activePR = get().activePRNumber
    if (activePR != null && stale.some((w) => w.prNumber === activePR)) {
      set({ activePRNumber: null })
      const projectId = get().currentProjectId
      if (projectId) saveLastActiveContext(projectId, { sessionId: get().activeSessionId, prNumber: null, openedAsMainBranch: get().openedAsMainBranch, previousMainBranch: get().previousMainBranch, detachedWorktree: get().detachedWorktree, didStash: get().didStash })
    }
  },

  openAsMainBranch: async (repoPath, sessionId) => {
    const { addToast } = useToastStore.getState()

    // Restore any previously detached worktree first
    await restoreDetachedWorktree(get().detachedWorktree)

    const session = get().sessions.find((s) => s.id === sessionId)
    // A repo-root agent is already in the main checkout, on no branch of its own.
    if (!session || session.repoRoot) return

    try {
      // Remember what branch main repo is on so we can restore later
      const status = await window.api.git.status(repoPath)
      const previousBranch = status.current ?? null

      const { stashed, detachedWorktree, error } = await window.api.git.checkout(repoPath, session.branchName)
      if (error) {
        addToast('error', error)
      }
      set({
        activeSessionId: sessionId,
        activePRNumber: null,
        openedAsMainBranch: sessionId,
        previousMainBranch: previousBranch,
        didStash: stashed,
        detachedWorktree: detachedWorktree
          ? { worktreePath: detachedWorktree, branch: session.branchName }
          : null,
      })
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : String(err))
    }
  },

  returnToWorktree: async (repoPath) => {
    const { addToast } = useToastStore.getState()
    const { detachedWorktree, previousMainBranch } = get()

    // Put main repo back on its original branch FIRST to free the session branch
    if (previousMainBranch) {
      try {
        await window.api.git.checkout(repoPath, previousMainBranch)
      } catch (err) {
        addToast('error', `Failed to restore main branch: ${err instanceof Error ? err.message : String(err)}`)
      }
    }

    // Now the session branch is free — restore it on the worktree
    await restoreDetachedWorktree(detachedWorktree)

    set({
      openedAsMainBranch: null,
      previousMainBranch: null,
      detachedWorktree: null,
      didStash: false,
    })
  },

  clearActiveContext: async () => {
    await restoreDetachedWorktree(get().detachedWorktree)
    set({ activeSessionId: null, activePRNumber: null, didStash: false, detachedWorktree: null, openedAsMainBranch: null, previousMainBranch: null })
    const projectId = get().currentProjectId
    if (projectId) saveLastActiveContext(projectId, { sessionId: null, prNumber: null, openedAsMainBranch: null, previousMainBranch: null, detachedWorktree: null, didStash: false })
  },
}))
