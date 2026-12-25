import { create } from 'zustand'
import type { SessionUsage, UsageStats, PlanUsage } from '../../shared/types'
import { useToastStore } from './toastStore'
import { useProjectStore } from './projectStore'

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

interface UsageState {
  /** Usage data keyed by sessionId */
  sessionUsages: Record<string, SessionUsage>
  stats: UsageStats | null
  /** Plan limits of the active project's account; null until the CLI has answered. */
  planUsage: PlanUsage | null
  planUsageLoading: boolean

  updateSessionUsage: (usage: SessionUsage) => void
  /** Load what the main process already knows; updates are pushed after that. */
  fetchSessionUsages: (sessionIds: string[]) => Promise<void>
  fetchStats: () => Promise<void>
  /**
   * Cached for a minute in the main process. `force` is the person asking: it
   * goes back to the CLI, and says so when that fails. Polls fail quietly.
   */
  fetchPlanUsage: (opts?: { force?: boolean }) => Promise<void>
}

export const useUsageStore = create<UsageState>((set) => ({
  sessionUsages: {},
  stats: null,
  planUsage: null,
  planUsageLoading: false,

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
}))
