// The Agent tab while a teleport runs: the steps `claude --teleport` reports,
// over the PTY it runs in. The terminal stays mounted (hidden) so nothing it
// prints is lost; it is revealed on demand, and on its own when the CLI asks
// something, when it is handed over (the REPL has the conversation but Claude
// has not saved it yet) or stalls, and when the teleport fails. When the
// conversation is local the tab switches to the visual agent
// (lib/cloudTeleport) — this view goes away; if it ends with nothing saved,
// the session goes back to the cloud page.

import React, { useEffect, useState } from 'react'
import type { CloudTeleportState } from '../../../shared/types'
import { cn } from '../../lib/cn'
import { TerminalView } from '../terminal/TerminalView'
import { focusTerminal } from '../terminal/useTerminal'
import { Banner, Button, Spinner, StatusDot } from '../ui'
import { CheckIcon } from '../ui/icons'

/** The CLI's progress lines (cloud-teleport.service) and how we show them. */
export const TELEPORT_STEPS: Array<{ cli: string; label: string }> = [
  { cli: 'Validating session', label: 'Validating the cloud session' },
  { cli: 'Fetching session logs', label: 'Fetching the conversation' },
  { cli: 'Getting branch info', label: 'Getting branch info' },
  { cli: 'Checking out branch', label: 'Checking out the branch' },
  { cli: 'Session resumed', label: 'Loading the conversation locally' },
  // The run types its automated first message so Claude saves the conversation.
  { cli: 'Saving the conversation locally', label: 'Saving the conversation locally' },
]
const SAVING_CLI = 'Saving the conversation locally'
const OPENING_LABEL = 'Opening it in the Agent view'

type StepState = 'done' | 'active' | 'todo'

/** Each step's state: everything up to the furthest step seen is done; the next is active. */
export function teleportStepStates(run: CloudTeleportState | null): Array<{ label: string; state: StepState }> {
  const seen = run?.steps ?? []
  let furthest = -1
  TELEPORT_STEPS.forEach((s, i) => {
    // Saving is reported when it starts, not when it is done: it stays active
    // until the run is finishing.
    if (seen.includes(s.cli) && s.cli !== SAVING_CLI) furthest = i
  })
  const finishing = run?.status === 'finishing' || run?.status === 'done'
  const moving = run?.status === 'running' || run?.status === 'needs-input' || !run
  const rows = TELEPORT_STEPS.map((s, i) => ({
    label: s.label,
    state: (finishing || i <= furthest ? 'done' : i === furthest + 1 && moving ? 'active' : 'todo') as StepState,
  }))
  rows.push({ label: OPENING_LABEL, state: run?.status === 'done' ? 'done' : finishing ? 'active' : 'todo' })
  return rows
}

const headline = (run: CloudTeleportState | null): string => {
  switch (run?.status) {
    case 'needs-input':
      if (run.claudeSessionId && run.waiting === 'first-message') return 'Saved locally. Open it in the Agent view when this turn is done.'
      if (run.waiting === 'timeout') return 'This is taking longer than expected. Check the terminal below.'
      return 'Claude needs your input. Answer in the terminal below.'
    case 'finishing':
    case 'done':
      return 'Opening the teleported conversation…'
    case 'failed':
      return "The teleport didn't finish"
    default:
      return 'Bringing this session to your machine…'
  }
}

export interface TeleportProgressProps {
  run: CloudTeleportState | null
  terminalId: string
  sessionId: string
  sessionName: string
  visible: boolean
  /** Close the PTY now and open the conversation in the Agent view. */
  onFinish?: () => void
}

export function TeleportProgress({ run, terminalId, sessionId, sessionName, visible, onFinish }: TeleportProgressProps) {
  const [showTerminal, setShowTerminal] = useState(false)
  const status = run?.status ?? 'running'
  // Reveal the terminal when the CLI waits on the user (for any reason —
  // re-reveal when the reason changes) or the run failed.
  const waiting = run?.waiting
  useEffect(() => {
    if (status === 'needs-input' || status === 'failed') setShowTerminal(true)
  }, [status, waiting])

  const busy = status === 'running' || status === 'finishing' || status === 'done'
  const resumed = run?.steps.includes('Session resumed') ?? false
  const canLeave = !!onFinish && (status === 'needs-input' || (status === 'running' && resumed))
  // Only a conversation Claude has saved locally can open in the Agent view.
  // Before that, leaving closes the CLI and abandons the teleport (the session
  // stays in the cloud), so it is offered as Cancel, never as "Open in Agent
  // view" — clicking that and watching the CLI terminate read as a crash.
  const saved = !!run?.claudeSessionId
  // Handed over with nothing saved yet: the user has to send a message in the
  // terminal, so say so and put the cursor there.
  const needsMessage = status === 'needs-input' && waiting === 'first-message' && !saved
  useEffect(() => {
    if (!visible || !showTerminal || status !== 'needs-input' || saved) return
    const raf = requestAnimationFrame(() => focusTerminal(terminalId))
    return () => cancelAnimationFrame(raf)
  }, [visible, showTerminal, status, waiting, saved, terminalId])

  const actions = (
    <>
      <Button
        variant="ghost"
        size="sm"
        onClick={() => setShowTerminal((v) => !v)}
        aria-expanded={showTerminal}
        data-testid="teleport-terminal-toggle"
      >
        {showTerminal ? 'Hide terminal' : 'Show terminal'}
      </Button>
      {canLeave && !saved ? (
        <Button
          variant="secondary"
          size="sm"
          onClick={onFinish}
          title="Close the terminal and stop the teleport. Nothing is saved locally yet, so the session stays in the cloud."
          data-testid="teleport-cancel"
        >
          Cancel teleport
        </Button>
      ) : null}
      {canLeave && saved ? (
        <Button size="sm" onClick={onFinish} title="Close the terminal and continue in the Agent view" data-testid="teleport-finish">
          Open in Agent view
        </Button>
      ) : null}
    </>
  )

  return (
    <div className="flex min-h-0 flex-1 flex-col" data-testid="teleport-progress">
      {status === 'needs-input' ? (
        <Banner edge tone={saved ? 'success' : 'warning'} role={needsMessage ? 'alert' : 'status'} actions={actions}>
          {needsMessage ? (
            <span data-testid="teleport-send-message">
              <span className="font-medium">Send any message below to finish bringing this session down.</span> Claude saves the
              conversation locally only after your first message.
            </span>
          ) : (
            headline(run)
          )}
        </Banner>
      ) : (
        <div role="status" className="flex h-9 shrink-0 items-center gap-2 border-b border-border px-3 text-sm text-text-muted">
          {busy ? <Spinner className="text-accent" /> : null}
          <span className="min-w-0 flex-1 truncate">{headline(run)}</span>
          {actions}
        </div>
      )}

      <div className="relative min-h-0 flex-1">
        <TerminalView terminalId={terminalId} sessionId={sessionId} sessionName={sessionName} visible={visible && showTerminal} />
        {!showTerminal ? (
          <div className="absolute inset-0 flex items-center justify-center bg-bg">
            <ol className="flex flex-col gap-2 text-sm" aria-label="Teleport progress">
              {teleportStepStates(run).map((step) => (
                <li
                  key={step.label}
                  className={cn('flex items-center gap-2', step.state === 'active' ? 'font-medium text-text' : 'text-text-muted')}
                  data-state={step.state}
                >
                  <span className="flex w-4 justify-center">
                    {step.state === 'done' ? (
                      <CheckIcon size={12} className="text-success" />
                    ) : step.state === 'active' && busy ? (
                      <Spinner className="text-accent" />
                    ) : (
                      <StatusDot tone={step.state === 'active' ? 'warning' : 'neutral'} />
                    )}
                  </span>
                  {step.label}
                </li>
              ))}
            </ol>
          </div>
        ) : null}
      </div>
    </div>
  )
}
