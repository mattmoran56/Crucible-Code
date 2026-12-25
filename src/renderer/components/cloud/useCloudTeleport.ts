import { useCallback, useEffect, useState } from 'react'
import { releaseCloudAgent } from '../../lib/cloudAgents'
import { applyTeleportState } from '../../lib/cloudTeleport'
import { branchMismatchToast, reconcileTeleportBranch } from '../../lib/teleportBranch'
import { projectConfigDir } from '../../lib/visualAgents'
import { useCloudSessionStore } from '../../stores/cloudSessionStore'
import { useProjectStore } from '../../stores/projectStore'
import { useSessionStore } from '../../stores/sessionStore'
import { useSettingsStore } from '../../stores/settingsStore'
import { useToastStore } from '../../stores/toastStore'
import { destroyTerminal } from '../terminal/useTerminal'
import type { CloudAgentPhase } from './types'

/** How often, and for how long, to look for the branch a teleport checks out. */
const BRANCH_POLL_MS = 3_000
const BRANCH_POLL_WINDOW_MS = 2 * 60_000

/** Brings a cloud session down to its worktree, and follows the run until the conversation is local. */
export function useCloudTeleport(sessionId: string, register: (terminalId: string) => void) {
  const session = useSessionStore((s) => s.sessions.find((x) => x.id === sessionId))
  const project = useProjectStore((s) => s.projects.find((p) => p.id === session?.projectId))
  const accounts = useProjectStore((s) => s.claudeAccounts)
  const teleportTerminal = useCloudSessionStore((s) => s.teleports[sessionId] ?? null)
  const teleporting = useCloudSessionStore((s) => !!s.teleporting[sessionId])
  const teleportRun = useCloudSessionStore((s) => {
    const run = s.teleportRuns[sessionId]
    return run && run.terminalId === s.teleports[sessionId] ? run : null
  })
  const [phase, setPhase] = useState<CloudAgentPhase>(teleportTerminal ? 'teleported' : 'web')
  const [error, setError] = useState<string | null>(null)
  const [dirtyFiles, setDirtyFiles] = useState<string[]>([])

  // Once teleported: notice when the local session exits, and check which
  // branch the teleport checked out (it does so early, so poll briefly, and
  // once more on exit).
  useEffect(() => {
    if (!teleportTerminal) return
    let done = false
    const check = async () => {
      if (done) return
      const current = useSessionStore.getState().sessions.find((s) => s.id === sessionId)
      if (!current) return
      const mismatch = await reconcileTeleportBranch(current)
      if (mismatch && !done) {
        done = true
        useCloudSessionStore.getState().setBranchNotice(sessionId, mismatch)
        useToastStore.getState().addToast('info', branchMismatchToast(current.name, mismatch))
      }
    }
    const timer = setInterval(() => void check(), BRANCH_POLL_MS)
    const stop = setTimeout(() => clearInterval(timer), BRANCH_POLL_WINDOW_MS)
    const offExit = window.api.terminal.onExit((id) => {
      if (id !== teleportTerminal) return
      void check()
    })
    return () => {
      done = true
      clearInterval(timer)
      clearTimeout(stop)
      offExit?.()
    }
  }, [teleportTerminal, sessionId])

  // The run lives in the main process; pick it up if this tab was remounted
  // (events only carry changes).
  useEffect(() => {
    if (!teleportTerminal || teleportRun) return
    let cancelled = false
    void window.api.cloudSession
      .teleportState?.(sessionId)
      .then((state) => {
        if (!cancelled && state && state.terminalId === teleportTerminal) useCloudSessionStore.getState().setTeleportRun(state)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [teleportTerminal, teleportRun, sessionId])

  // Done: the conversation is local — resume it as a visual agent (the app-level
  // listener normally gets there first; this is idempotent).
  useEffect(() => {
    if (teleportRun?.status === 'done') void applyTeleportState(teleportRun)
  }, [teleportRun])

  const finishTeleport = useCallback(() => {
    void window.api.cloudSession.finishTeleport?.(sessionId)
  }, [sessionId])

  const teleport = useCallback(async () => {
    if (!session?.cloud) return
    const link = session.cloud
    setPhase('teleport-checking')
    setDirtyFiles([])
    setError(null)
    // The conversation is about to come down and go on locally: stop reading
    // it from claude.ai before the teleport starts. (The tab starts it again
    // if the teleport is refused or fails.) Marked first, so nothing starts
    // it again in between.
    const cloudStore = useCloudSessionStore.getState()
    cloudStore.setTeleporting(session.id, true)
    await releaseCloudAgent(session.id)
    try {
      const result = await window.api.cloudSession.teleport({
        sessionId: session.id,
        projectId: session.projectId,
        worktreePath: session.worktreePath,
        cloudSessionId: link.sessionId,
        configDir: projectConfigDir(project, accounts),
        repoPath: project?.repoPath,
        claudeTheme: useSettingsStore.getState().claudeTheme,
      })
      if (!result.ok) {
        setDirtyFiles(result.files)
        setPhase('teleport-blocked')
        return
      }
      register(result.terminalId)
      // Keep this tab on the teleport view until the conversation is local,
      // even though the session is local from now on.
      if (result.state) useCloudSessionStore.getState().setTeleportRun(result.state)
      useCloudSessionStore.getState().setTeleport(session.id, result.terminalId)
      setPhase('teleported')
      // startedAt was taken before the PTY started, so transcript discovery
      // (if this run is interrupted) looks at files written from then on.
      // Not really local until the conversation is on disk: an abandoned run
      // puts it back in the cloud (lib/teleportRecovery).
      const teleportedAt = result.state?.startedAt ?? new Date().toISOString()
      const { teleportIncomplete: _incomplete, ...rest } = link
      await useSessionStore.getState().patchSession(session.projectId, session.id, {
        location: 'local',
        cloud: { ...rest, teleportedAt },
      })
    } catch (err) {
      setError(`Teleport failed: ${err instanceof Error ? err.message : String(err)}`)
      setPhase('error')
    } finally {
      // Running (the teleport entry holds it now), refused or failed.
      cloudStore.setTeleporting(session.id, false)
    }
  }, [session, project, accounts, register])

  // The teleport went away without the conversation coming down (it is back
  // in the cloud): show the page again.
  useEffect(() => {
    if (!teleportTerminal) setPhase((p) => (p === 'teleported' || p === 'teleport-ended' ? 'web' : p))
  }, [teleportTerminal])

  const dismissIncomplete = useCallback(() => {
    const current = useSessionStore.getState().sessions.find((s) => s.id === sessionId)
    if (!current?.cloud?.teleportIncomplete) return
    const { teleportIncomplete: _incomplete, ...link } = current.cloud
    void useSessionStore.getState().patchSession(current.projectId, current.id, { cloud: link })
  }, [sessionId])

  const dismissError = useCallback(() => {
    setError(null)
    setPhase(teleportTerminal ? 'teleported' : 'web')
  }, [teleportTerminal])

  const openLocally = useCallback(() => {
    if (teleportTerminal) destroyTerminal(teleportTerminal)
    useCloudSessionStore.getState().clearTeleport(sessionId)
  }, [sessionId, teleportTerminal])

  const failed = teleportRun?.status === 'failed'
  return {
    phase: teleportTerminal ? (failed ? ('teleport-ended' as const) : ('teleported' as const)) : phase,
    error: failed ? (teleportRun.error ?? null) : error,
    dirtyFiles,
    terminalId: teleportTerminal,
    run: teleportRun,
    /** On its way down: the cloud agent must not read the session any more. */
    leaving: !!teleportTerminal || teleporting || phase === 'teleport-checking',
    incomplete: !teleportTerminal && !!session?.cloud?.teleportIncomplete,
    teleport,
    finishTeleport,
    openLocally,
    dismissError,
    dismissIncomplete,
  }
}
