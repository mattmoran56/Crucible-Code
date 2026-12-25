import { create } from 'zustand'
import type { SessionUsage, UsageStats, PlanUsage } from '../../shared/types'
import { useToastStore } from './toastStore'
import { useProjectStore } from './projectStore'

function getActiveConfigDir(): string | undefined {
  const { projects, activeProjectId, claudeAccounts } = useProjectStore.getState()
  const project = projects.find((p) => p.id === activeProjectId)
  if (!project?.claudeAccountId) return undefined
  const account = claudeAccounts.find((a) => a.id === project.claudeAccountId)
  return account?.configDir
}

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
  /** @deprecated Alias of `planUsage`, until UsagePanel reads that. */
  subscription: Pick<PlanUsage, 'subscriptionType'> | null
  statsLoading: boolean

  updateSessionUsage: (usage: SessionUsage) => void
  fetchSessionUsage: (sessionId: string) => Promise<void>
  fetchStats: () => Promise<void>
  /** Cached for a minute in the main process; `force` asks the CLI again. */
  fetchPlanUsage: (opts?: { force?: boolean }) => Promise<void>
  /** @deprecated Use `fetchPlanUsage`. */
  fetchSubscription: () => Promise<void>
}

export const useUsageStore = create<UsageState>((set, get) => ({
  sessionUsages: {},
  stats: null,
  planUsage: null,
  planUsageLoading: false,
  subscription: null,
  statsLoading: false,

  updateSessionUsage: (usage) => {
    set((state) => ({
      sessionUsages: { ...state.sessionUsages, [usage.sessionId]: usage },
    }))
  },

  fetchSessionUsage: async (sessionId) => {
    try {
      const usage = await window.api.usage.getSession(sessionId)
      if (usage) {
        get().updateSessionUsage(usage)
      }
    } catch (err) {
      useToastStore.getState().addToast('error', err instanceof Error ? err.message : String(err))
    }
  },

  fetchStats: async () => {
    set({ statsLoading: true })
    try {
      const configDir = getActiveConfigDir()
      const stats = await window.api.usage.getStats(configDir)
      set({ stats, statsLoading: false })
    } catch (err) {
      set({ statsLoading: false })
      useToastStore.getState().addToast('error', err instanceof Error ? err.message : String(err))
    }
  },

  fetchPlanUsage: async ({ force } = {}) => {
    const configDir = getActiveConfigDir()
    const request = ++planRequests
    // Another account's limits must not stay on screen while this one loads.
    if (configDir !== planConfigDir) set({ planUsage: null, subscription: null })
    planConfigDir = configDir
    set({ planUsageLoading: true })
    // Drop answers for an account that is no longer the active one.
    const isCurrent = () => getActiveConfigDir() === configDir
    try {
      const planUsage = await window.api.usage.getPlan(configDir, { force })
      // null means the CLI couldn't answer: keep what we have.
      if (planUsage && isCurrent()) set({ planUsage, subscription: planUsage })
    } catch (err) {
      if (isCurrent()) {
        useToastStore.getState().addToast('error', err instanceof Error ? err.message : String(err))
      }
    } finally {
      if (request === planRequests) set({ planUsageLoading: false })
    }
  },

  fetchSubscription: () => get().fetchPlanUsage(),
}))
