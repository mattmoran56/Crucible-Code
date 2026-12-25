import { useEffect } from 'react'
import { selectActiveAccount, useUsageStore } from '../stores/usageStore'
import { useProjectStore } from '../stores/projectStore'

const POLL_MS = 5 * 60_000

/**
 * Keeps plan limits fresh: on mount, when the project's account changes, and
 * every five minutes, but only while the window is visible.
 */
export function usePlanUsagePolling() {
  const fetchPlanUsage = useUsageStore((s) => s.fetchPlanUsage)
  const hasProject = useProjectStore((s) => s.activeProjectId !== null)
  const configDir = useProjectStore((s) => selectActiveAccount(s)?.configDir)

  useEffect(() => {
    if (!hasProject) return
    let fetchedAt = -Infinity
    const refresh = () => {
      if (document.visibilityState !== 'visible' || Date.now() - fetchedAt < POLL_MS) return
      fetchedAt = Date.now()
      void fetchPlanUsage()
    }
    refresh()
    const timer = setInterval(refresh, 60_000)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [hasProject, configDir, fetchPlanUsage])
}
