import { useCallback, useEffect, useRef, useState } from 'react'
import type { CloudCreateState } from '../../../shared/types'
import { applyCloudCreated } from '../../lib/cloudCreate'
import { projectConfigDir } from '../../lib/visualAgents'
import { useCloudSessionStore } from '../../stores/cloudSessionStore'
import { useProjectStore } from '../../stores/projectStore'
import { useSessionStore } from '../../stores/sessionStore'
import { useSettingsStore } from '../../stores/settingsStore'
import type { CloudAgentPhase } from './types'

/** Which create phase a pending session is in, from its run (or the lack of one). */
export function createPhaseFor(run: CloudCreateState | null, starting: boolean): CloudAgentPhase {
  if (!run) return starting ? 'creating' : 'create-interrupted'
  return run.status === 'failed' ? 'create-failed' : 'creating'
}

/** Creates a pending session's cloud session: a visible `claude --cloud <task>` terminal the user can answer. */
export function useCloudCreate(sessionId: string, register: (terminalId: string) => void) {
  const session = useSessionStore((s) => s.sessions.find((x) => x.id === sessionId))
  const project = useProjectStore((s) => s.projects.find((p) => p.id === session?.projectId))
  const accounts = useProjectStore((s) => s.claudeAccounts)
  const pending = !!session?.cloudPending && !session.cloud
  const run = useCloudSessionStore((s) => s.creates[sessionId] ?? null)
  const [starting, setStarting] = useState(false)
  const [startError, setStartError] = useState<string | null>(null)
  /** After creation: show the still-attached local CLI instead of the session. */
  const [showCli, setShowCli] = useState(false)
  const createTerminal = run?.terminalId ?? null
  const attached = !!run?.attached && !!createTerminal

  // Every create PTY goes into the terminal store so the Agent tab's status
  // (and the TerminalView) follow it.
  useEffect(() => {
    if (createTerminal) register(createTerminal)
  }, [createTerminal, register])

  const startCreate = useCallback(async () => {
    const current = useSessionStore.getState().sessions.find((s) => s.id === sessionId)
    const pendingLink = current?.cloudPending
    if (!current || !pendingLink || current.cloud) return
    setStarting(true)
    setStartError(null)
    try {
      const state = await window.api.cloudSession.start({
        sessionId: current.id,
        projectId: current.projectId,
        worktreePath: current.worktreePath,
        branch: pendingLink.branch,
        task: pendingLink.task,
        mode: pendingLink.mode,
        autoMode: pendingLink.autoMode,
        effort: pendingLink.effort,
        configDir: projectConfigDir(project, accounts),
        repoPath: project?.repoPath,
        claudeTheme: useSettingsStore.getState().claudeTheme,
      })
      // An event may already have moved the run on (session found quickly).
      const known = useCloudSessionStore.getState().creates[sessionId]
      if (!known || known.terminalId !== state.terminalId || state.status === 'failed') {
        useCloudSessionStore.getState().setCreate(state)
      }
    } catch (err) {
      setStartError(`Couldn't start the cloud session: ${err instanceof Error ? err.message : String(err)}`)
    } finally {
      setStarting(false)
    }
  }, [sessionId, project, accounts])

  // A pending session: pick up a run already going in the main process (the
  // tab was remounted), start one if this session was just created, else
  // (app restarted mid-create) wait for the user — re-running the CLI on its
  // own could create a second cloud session.
  const checkedRun = useRef(false)
  useEffect(() => {
    if (!pending || checkedRun.current) return
    checkedRun.current = true
    void (async () => {
      let run: CloudCreateState | null = useCloudSessionStore.getState().creates[sessionId] ?? null
      if (!run) {
        try {
          run = (await window.api.cloudSession.createState?.(sessionId)) ?? null
        } catch {
          run = null
        }
        if (run) useCloudSessionStore.getState().setCreate(run)
      }
      if (run) {
        void applyCloudCreated(run)
        return
      }
      if (useCloudSessionStore.getState().consumeAutoStart(sessionId)) void startCreate()
    })()
  }, [pending, sessionId, startCreate])

  const closeCli = useCallback(() => {
    if (!createTerminal) return
    // The CLI says detaching leaves the cloud session running.
    void window.api.terminal.kill(createTerminal)
    setShowCli(false)
  }, [createTerminal])

  return {
    pending,
    phase: startError ? ('create-failed' as const) : createPhaseFor(run, starting),
    error: startError ?? (run?.status === 'failed' ? (run.error ?? null) : null),
    mayExist: pending && !!run?.mayExist,
    start: startCreate,
    attached: !pending && attached,
    showCli,
    toggleCli: () => setShowCli((v) => !v),
    closeCli,
    /** The create PTY while creating (and its scrollback after a failure), or the attached CLI when asked for. */
    terminalId: pending || (showCli && attached) ? createTerminal : null,
  }
}
