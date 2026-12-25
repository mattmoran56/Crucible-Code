import { useEffect, useRef } from 'react'
import type { Project, Session } from '../../shared/types'
import { useSessionStore } from '../stores/sessionStore'
import { useSettingsStore } from '../stores/settingsStore'
import { useTerminalStore } from '../stores/terminalStore'

const CHECK_INTERVAL = 30_000

/**
 * Applies Settings → Cleanup: once a session's PR has been merged for the
 * chosen delay, delete the session or close its terminals.
 */
export function useMergedSessionCleanup(project: Project | undefined, mergedSessions: Session[]): void {
  const action = useSettingsStore((s) => s.mergedCleanupAction)
  const delayMinutes = useSettingsStore((s) => s.mergedCleanupDelay)
  const firstSeen = useRef<Record<string, number>>({})

  useEffect(() => {
    const merged = new Set(mergedSessions.map((s) => s.id))
    for (const id of merged) firstSeen.current[id] ??= Date.now()
    for (const id of Object.keys(firstSeen.current)) if (!merged.has(id)) delete firstSeen.current[id]
  }, [mergedSessions])

  useEffect(() => {
    if (action === 'nothing' || !project) return
    const check = async () => {
      if (document.hidden) return
      for (const { id } of mergedSessions) {
        const seen = firstSeen.current[id]
        if (!seen || Date.now() - seen < delayMinutes * 60_000) continue
        delete firstSeen.current[id]
        if (action === 'deleteSession') {
          await useSessionStore.getState().removeSession(project.id, project.repoPath, id)
        } else {
          await useTerminalStore.getState().killAllForSession(id)
          await window.api.terminal.killSession(id)
        }
      }
    }
    void check()
    const timer = setInterval(check, CHECK_INTERVAL)
    return () => clearInterval(timer)
  }, [action, delayMinutes, mergedSessions, project?.id])
}
