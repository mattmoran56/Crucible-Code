import React, { useCallback, useEffect, useState } from 'react'
import { useSessionStore } from '../../stores/sessionStore'
import { useProjectStore } from '../../stores/projectStore'
import { useTerminalStore } from '../../stores/terminalStore'
import { useWorkspaceLayoutStore } from '../../stores/workspaceLayoutStore'
import { useToastStore } from '../../stores/toastStore'
import { Banner, Button, EmptyState, Spinner } from '../ui'
import { SandboxIcon } from '../ui/icons'
import { RightPanel, type RightPanelProps } from '../layout/RightPanel'
import { JobCard } from './JobCard'
import { SandboxCard, isStopped } from './SandboxCard'
import type { SandboxInfo, SandboxJob, Session } from '../../../shared/types'

/** Poll quickly while something is coming up, slowly once everything answers. */
const FAST_POLL_MS = 3_000
const SLOW_POLL_MS = 10_000

function shellQuote(s: string): string {
  return `'${s.replace(/'/g, `'\\''`)}'`
}

/** Interactive commands (logs -f, shell) still belong in a terminal tab. */
async function runInSessionTerminal(session: Session, command: string): Promise<void> {
  const terminalId = await window.api.button.execute(
    command,
    session.worktreePath,
    'shell',
    'terminal',
    session.id
  )
  const { columns, addDynamicTab } = useWorkspaceLayoutStore.getState()
  const columnId = columns[0]?.id
  if (!columnId) return
  const tab = addDynamicTab(columnId, 'terminal')
  useTerminalStore.getState().registerDynamicTerminal(tab, terminalId, session.id, session.name, 'shell')
}

/**
 * Right-panel view of the active session's Sandboxer sandbox: progress of
 * `sandboxer up` and builds, the sandbox's state, and every URL with whether it
 * answers yet. Only polls while open, and only for projects with Sandboxer on.
 */
export function SandboxPanel({ onClose }: RightPanelProps) {
  const { sessions, activeSessionId } = useSessionStore()
  const projects = useProjectStore((s) => s.projects)
  const addToast = useToastStore((s) => s.addToast)
  const session = sessions.find((s) => s.id === activeSessionId) ?? null
  const project = session ? projects.find((p) => p.id === session.projectId) ?? null : null
  const enabled = !!project?.sandboxer?.enabled

  const [sandboxes, setSandboxes] = useState<SandboxInfo[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [job, setJob] = useState<SandboxJob | null>(null)
  const [dismissedJob, setDismissedJob] = useState<string | null>(null)

  const worktreePath = session?.worktreePath
  const refresh = useCallback(async () => {
    if (!worktreePath) return
    try {
      setSandboxes(await window.api.sandboxer.status(worktreePath))
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    }
  }, [worktreePath])

  useEffect(() => {
    setSandboxes(null)
    setError(null)
  }, [worktreePath])

  // The job for this worktree: whatever is already running, then live updates.
  useEffect(() => {
    setJob(null)
    if (!enabled || !worktreePath) return
    let cancelled = false
    void window.api.sandboxer.job(worktreePath).then((j) => {
      if (!cancelled && j) setJob((current) => current ?? j)
    })
    const off = window.api.sandboxer.onJobEvent((j) => {
      if (j.worktreePath !== worktreePath) return
      setJob(j)
      // Finished: look at the sandbox now rather than at the next poll.
      if (j.state !== 'running') void refresh()
    })
    return () => {
      cancelled = true
      off()
    }
  }, [enabled, worktreePath, refresh])

  const settling =
    job?.state === 'running' ||
    !!sandboxes?.some((sb) => (sb.state !== 'running' && !isStopped(sb.state)) || Object.values(sb.links ?? {}).includes('starting'))

  useEffect(() => {
    if (!enabled || !worktreePath) return
    void refresh()
    const timer = setInterval(() => void refresh(), settling ? FAST_POLL_MS : SLOW_POLL_MS)
    return () => clearInterval(timer)
  }, [enabled, worktreePath, refresh, settling])

  if (!session || !project) {
    return (
      <RightPanel title="Sandbox" onClose={onClose}>
        <EmptyState compact icon={SandboxIcon} title="No session selected" description="A sandbox belongs to a session." />
      </RightPanel>
    )
  }
  if (!enabled) {
    return (
      <RightPanel title="Sandbox" onClose={onClose}>
        <EmptyState
          compact
          icon={SandboxIcon}
          title={`Sandboxer is off for ${project.name}`}
          description="Turn it on in Settings, under Sandboxer."
        />
      </RightPanel>
    )
  }

  const act = async (fn: () => Promise<unknown>) => {
    setBusy(true)
    try {
      await fn()
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
      void refresh()
    }
  }

  const up = () =>
    act(async () => {
      setJob(await window.api.sandboxer.up(project.repoPath, session.worktreePath, project.sandboxer?.configPath))
    })

  const destroy = () =>
    act(async () => {
      const report = await window.api.sandboxer.down(session.worktreePath)
      if (report.failed.length > 0) throw new Error(`Could not destroy: ${report.failed.join('; ')}`)
      if (report.skipped) throw new Error(`Sandboxer unavailable: ${report.skipped}`)
    })

  const jobRunning = job?.state === 'running'
  const target = (sb: SandboxInfo) => `${shellQuote(sb.slug)} --project ${shellQuote(sb.project)}`

  return (
    <RightPanel title="Sandbox" onClose={onClose}>
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3">
        {error ? <Banner tone="danger">{error}</Banner> : null}

        {session.location === 'cloud' ? (
          <Banner>This session runs in the cloud. The sandbox runs your local worktree, which may be behind.</Banner>
        ) : null}

        {job && job.startedAt !== dismissedJob ? (
          <JobCard
            key={job.startedAt}
            job={job}
            onCancel={() => void window.api.sandboxer.cancelJob(session.worktreePath)}
            onDismiss={() => setDismissedJob(job.startedAt)}
          />
        ) : null}

        {sandboxes === null && !error ? (
          <div className="flex justify-center py-6 text-text-muted">
            <Spinner label="Checking for a sandbox" />
          </div>
        ) : null}

        {sandboxes?.length === 0 && !jobRunning ? (
          <EmptyState
            compact
            icon={SandboxIcon}
            title="No sandbox yet"
            description="Run this session's worktree in its own container, with its own URLs."
            action={
              <Button onClick={() => void up()} disabled={busy}>
                Start sandbox
              </Button>
            }
          />
        ) : null}

        {sandboxes?.map((sb) => (
          <SandboxCard
            key={`${sb.project}/${sb.slug}`}
            sandbox={sb}
            busy={busy}
            canBuild={!jobRunning}
            onOpen={(url) => void window.api.sandboxer.openUrl(url)}
            onBuild={(label) => void act(async () => setJob(await window.api.sandboxer.build(sb, label)))}
            onStart={() => void act(() => window.api.sandboxer.start(sb))}
            onStop={() => void act(() => window.api.sandboxer.stop(sb))}
            onLogs={() => void runInSessionTerminal(session, `sandboxer logs -f ${target(sb)}`)}
            onShell={() => void runInSessionTerminal(session, `sandboxer shell ${target(sb)}`)}
            onDestroy={() => void destroy()}
          />
        ))}
      </div>
    </RightPanel>
  )
}
