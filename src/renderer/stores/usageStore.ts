import { create } from 'zustand'
import type { SessionUsage, UsageStats, PlanUsage, TokenUsageReport } from '../../shared/types'
import { rangeStart, tokenUsageRequest, type TokenRange } from '../lib/tokenUsage'
import { useToastStore } from './toastStore'
import { useProjectStore } from './projectStore'
import { useSessionStore } from './sessionStore'

/** The Claude account the active project is set to; undefined for the default one. */
export function selectActiveAccount({
  projects,
  activeProjectId,
  claudeAccounts,
}: Pick<ReturnType<typeof useProjectStore.getState>, 'projects' | 'activeProjectId' | 'claudeAccounts'>) {
  const accountId = projects.find((p) => p.id === activeProjectId)?.claudeAccountId
  return accountId ? claudeAccounts.find((a) => a.id === accountId) : undefined
}

const getActiveConfigDir = () => selectActiveAccount(useProjectStore.getState())?.configDir

const toastError = (err: unknown) =>
  useToastStore.getState().addToast('error', err instanceof Error ? err.message : String(err))

// The account `planUsage` belongs to, and how many times it has been requested.
let planConfigDir: string | undefined
let planRequests = 0

// What `tokenUsage` is about, how often it was requested, and the latest request answered.
let tokenScope: string | undefined
let tokenRequests = 0
let tokenAnswered = 0

/** The project and account token usage is read for; null without a project. */
const getTokenScope = () => {
  const { activeProjectId } = useProjectStore.getState()
  return activeProjectId && JSON.stringify([activeProjectId, getActiveConfigDir()])
}

interface UsageState {
  /** Usage data keyed by sessionId */
  sessionUsages: Record<string, SessionUsage>
  stats: UsageStats | null
  /** Plan limits of the active project's account; null until the CLI has answered. */
  planUsage: PlanUsage | null
  planUsageLoading: boolean
  /** Tokens and estimated cost of the active project; null until read. */
  tokenUsage: TokenUsageReport | null
  /** The range `tokenUsage` covers: behind `tokenRange` while a new one loads. */
  tokenUsageRange: TokenRange | null
  tokenUsageLoading: boolean
  /** The range the person chose, kept until the app closes. */
  tokenRange: TokenRange

  updateSessionUsage: (usage: SessionUsage) => void
  /** Load what the main process already knows; updates are pushed after that. */
  fetchSessionUsages: (sessionIds: string[]) => Promise<void>
  fetchStats: () => Promise<void>
  /**
   * Cached for a minute in the main process. `force` is the person asking: it
   * goes back to the CLI, and says so when that fails. Polls fail quietly.
   */
  fetchPlanUsage: (opts?: { force?: boolean }) => Promise<void>
  setTokenRange: (range: TokenRange) => void
  /** Keeps the old figures while it loads. `force` is the person asking: only then is a failure toasted. */
  fetchTokenUsage: (opts?: { force?: boolean }) => Promise<void>
}

export const useUsageStore = create<UsageState>((set, get) => ({
  sessionUsages: {},
  stats: null,
  planUsage: null,
  planUsageLoading: false,
  tokenUsage: null,
  tokenUsageRange: null,
  tokenUsageLoading: false,
  tokenRange: '7d',

  updateSessionUsage: (usage) => {
    set((state) => ({
      sessionUsages: { ...state.sessionUsages, [usage.sessionId]: usage },
    }))
  },

  fetchSessionUsages: async (sessionIds) => {
    try {
      const found = await Promise.all(sessionIds.map((id) => window.api.usage.getSession(id)))
      set((state) => {
        const sessionUsages = { ...state.sessionUsages }
        for (const usage of found) {
          // An update may have been pushed while this was in flight.
          if (usage && !(sessionUsages[usage.sessionId]?.updatedAt > usage.updatedAt)) {
            sessionUsages[usage.sessionId] = usage
          }
        }
        return { sessionUsages }
      })
    } catch (err) {
      toastError(err)
    }
  },

  fetchStats: async () => {
    try {
      const configDir = getActiveConfigDir()
      const stats = await window.api.usage.getStats(configDir)
      set({ stats })
    } catch (err) {
      toastError(err)
    }
  },

  fetchPlanUsage: async ({ force } = {}) => {
    const configDir = getActiveConfigDir()
    const request = ++planRequests
    // Another account's limits must not stay on screen while this one loads.
    if (configDir !== planConfigDir) set({ planUsage: null })
    planConfigDir = configDir
    set({ planUsageLoading: true })
    // Drop answers for an account that is no longer the active one.
    const isCurrent = () => getActiveConfigDir() === configDir
    try {
      const planUsage = await window.api.usage.getPlan(configDir, { force })
      // null means the CLI couldn't answer: keep what we have.
      if (planUsage && isCurrent()) set({ planUsage })
      else if (force && isCurrent()) toastError('Claude Code could not report the plan limits')
    } catch (err) {
      if (force && isCurrent()) toastError(err)
    } finally {
      if (request === planRequests) set({ planUsageLoading: false })
    }
  },

  setTokenRange: (tokenRange) => set({ tokenRange }),

  fetchTokenUsage: async ({ force } = {}) => {
    const { projects, activeProjectId } = useProjectStore.getState()
    const project = projects.find((p) => p.id === activeProjectId)
    const scope = getTokenScope() ?? undefined
    const range = get().tokenRange
    const request = ++tokenRequests
    // Another project's or account's figures must not stay on screen.
    if (scope !== tokenScope) set({ tokenUsage: null, tokenUsageRange: null })
    tokenScope = scope
    if (!project) {
      set({ tokenUsageLoading: false })
      return
    }
    set({ tokenUsageLoading: true })
    // On a project switch its sessions arrive a little later; asking without
    // them would put their usage down as the main checkout's.
    const { sessions, currentProjectId } = useSessionStore.getState()
    if (currentProjectId !== project.id) return
    // Drop answers about what is no longer on screen, or older than the one shown.
    const isCurrent = () => getTokenScope() === scope && get().tokenRange === range && request > tokenAnswered
    try {
      const tokenUsage = await window.api.usage.getTokens({
        ...tokenUsageRequest(project, sessions, getActiveConfigDir()),
        since: rangeStart(range),
      })
      if (!isCurrent()) return
      tokenAnswered = request
      set({ tokenUsage, tokenUsageRange: range })
    } catch (err) {
      if (!isCurrent()) return
      // Figures for another range would be wrong under this one's name.
      if (get().tokenUsageRange !== range) set({ tokenUsage: null, tokenUsageRange: null })
      if (force) toastError(err)
    } finally {
      if (request === tokenRequests) set({ tokenUsageLoading: false })
    }
  },
}))
