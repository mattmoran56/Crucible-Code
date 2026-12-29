import { useEffect, useMemo } from 'react'
import { selectActiveAccount, useUsageStore } from '../../stores/usageStore'
import { useProjectStore } from '../../stores/projectStore'
import { useSessionStore } from '../../stores/sessionStore'
import { tokenUsageRequest } from '../../lib/tokenUsage'

const REFRESH_MS = 30_000

/**
 * Keeps token usage current while the panel is open: at once when the project,
 * account, sessions or range change, then every 30s.
 */
export function useTokenUsageRefresh() {
  const fetchTokenUsage = useUsageStore((s) => s.fetchTokenUsage)
  const tokenRange = useUsageStore((s) => s.tokenRange)
  const project = useProjectStore((s) => s.projects.find((p) => p.id === s.activeProjectId))
  const configDir = useProjectStore((s) => selectActiveAccount(s)?.configDir)
  const sessions = useSessionStore((s) => s.sessions)
  // Behind the active project until its sessions have loaded.
  const sessionsProjectId = useSessionStore((s) => s.currentProjectId)
  // Sessions change for many reasons (activity times); only what is asked for matters.
  const request = useMemo(
    () => (project ? JSON.stringify(tokenUsageRequest(project, sessions, configDir)) : null),
    [project, sessions, configDir]
  )

  // A plain timer: cloud sessions and terminals use tokens without telling the
  // renderer. Cheap, since the main process only reads what was added.
  useEffect(() => {
    void fetchTokenUsage()
    const timer = setInterval(() => {
      if (!document.hidden) void fetchTokenUsage()
    }, REFRESH_MS)
    return () => clearInterval(timer)
  }, [request, sessionsProjectId, tokenRange, fetchTokenUsage])
}
