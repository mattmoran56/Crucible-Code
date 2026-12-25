import React, { useEffect } from 'react'
import { useTerminalStore } from '../../stores/terminalStore'
import { useSessionStore } from '../../stores/sessionStore'
import { Spinner } from '../ui'
import { TerminalView } from './TerminalView'
import type { WorkspaceTab } from '../../stores/workspaceLayoutStore'

interface Props {
  tabId: WorkspaceTab
  visible: boolean
  /** False while the tab still belongs to the context being left, so nothing is spawned for it. */
  ready?: boolean
  /** Override cwd for editor mode (uses repo root instead of worktree) */
  overrideCwd?: string
  /** Override session ID for editor mode */
  overrideSessionId?: string
  /** Override context ID for hook routing (e.g. __code-editor__:projectId or __pr__:n) */
  overrideContextId?: string
}

/**
 * Renders a single terminal instance for a dynamic terminal:N tab.
 * Auto-spawns the terminal for the active session when it first becomes visible.
 * Renders all session terminals for this tab (so they persist across session switches).
 */
export function DynamicTerminalPanel({ tabId, visible, ready = true, overrideCwd, overrideSessionId, overrideContextId }: Props) {
  const { activeSessionId, sessions } = useSessionStore()
  const { terminals, spawnDynamicTerminal, getDynamicTerminal } = useTerminalStore()

  const effectiveSessionId = overrideSessionId ?? activeSessionId

  // Always a shell: a claude custom button registers its own PTY here instead.
  useEffect(() => {
    if (!ready) return
    if (overrideCwd && overrideSessionId) {
      const existing = getDynamicTerminal(tabId, overrideSessionId)
      if (!existing) {
        spawnDynamicTerminal(
          tabId,
          overrideSessionId,
          'Code Editor',
          overrideCwd,
          'shell',
          overrideContextId ?? overrideSessionId
        )
      }
      return
    }

    const activeSession = sessions.find((s) => s.id === activeSessionId)
    if (!activeSession) return

    const existing = getDynamicTerminal(tabId, activeSession.id)
    if (!existing) {
      spawnDynamicTerminal(
        tabId,
        activeSession.id,
        activeSession.name,
        activeSession.worktreePath,
        'shell',
        activeSession.id
      )
    }
  }, [ready, effectiveSessionId, tabId, sessions, getDynamicTerminal, spawnDynamicTerminal, overrideCwd, overrideSessionId, overrideContextId])

  const prefix = `dyn:${tabId}:`
  const allInstances = Object.entries(terminals)
    .filter(([key]) => key.startsWith(prefix))
    .map(([, instance]) => instance)

  if (allInstances.length === 0) {
    return (
      <div className="flex flex-1 items-center justify-center text-text-muted">
        <Spinner size={16} label="Starting the terminal" />
      </div>
    )
  }

  return (
    <div className="flex-1 relative min-h-0">
      {allInstances.map((instance) => (
        <TerminalView
          key={instance.terminalId}
          terminalId={instance.terminalId}
          sessionId={instance.sessionId}
          sessionName={instance.sessionName}
          visible={instance.sessionId === effectiveSessionId && visible}
        />
      ))}
    </div>
  )
}
