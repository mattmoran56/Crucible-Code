import React, { useEffect, useRef } from 'react'
import type { ReviewLoopPhaseSlot, ReviewLoopPhaseStatus, ReviewLoopRound } from '../../../shared/types'
import { useTerminalStore } from '../../stores/terminalStore'
import { cn } from '../../lib/cn'
import { TerminalView } from '../terminal/TerminalView'
import { Badge, type Tone } from '../ui'

const PHASES: { phase: ReviewLoopPhaseSlot['phase']; label: string }[] = [
  { phase: 'review', label: 'Review' },
  { phase: 'triage', label: 'Triage' },
  { phase: 'fix', label: 'Implementation' },
]

const STATUS: Record<ReviewLoopPhaseStatus, { word: string; tone: Tone }> = {
  pending: { word: 'Waiting', tone: 'neutral' },
  running: { word: 'Running', tone: 'accent' },
  completed: { word: 'Done', tone: 'success' },
  error: { word: 'Failed', tone: 'danger' },
  skipped: { word: 'Not needed', tone: 'neutral' },
}

export function PhaseBadge({ status }: { status: ReviewLoopPhaseStatus }) {
  return <Badge tone={STATUS[status].tone}>{STATUS[status].word}</Badge>
}

/** A titled box around a terminal or a transcript. */
export function OutputPane({
  title,
  trailing,
  className,
  children,
}: {
  title: string
  trailing?: React.ReactNode
  className?: string
  children?: React.ReactNode
}) {
  return (
    <section
      aria-label={title}
      className={cn('flex min-w-0 flex-col overflow-hidden rounded-md border border-border', className)}
    >
      <div
        className={cn(
          'flex h-7 shrink-0 items-center gap-2 bg-bg-secondary px-2',
          children ? 'border-b border-border' : ''
        )}
      >
        <h4 className="min-w-0 flex-1 truncate text-xs font-medium text-text">{title}</h4>
        {trailing}
      </div>
      {children}
    </section>
  )
}

const hasOutput = (slot: ReviewLoopPhaseSlot) => !!slot.terminalId || !!slot.transcript || !!slot.errorMessage

/** Review, triage and implementation side by side, wrapping when there is no room. */
export function PhaseColumns({
  round,
  sessionId,
  sessionName,
}: {
  round: ReviewLoopRound
  sessionId: string
  sessionName: string
}) {
  const slots = PHASES.map(({ phase, label }) => ({
    label,
    slot: round.phaseSlots.find((s) => s.phase === phase) ?? { phase, status: 'pending' as const },
  }))
  // With no output anywhere, three tall empty boxes would say nothing: show the states alone.
  const anyOutput = slots.some(({ slot }) => hasOutput(slot))
  return (
    <div
      className={cn('grid gap-2', anyOutput ? 'grid-cols-[repeat(auto-fit,minmax(14rem,1fr))]' : 'grid-cols-3')}
    >
      {slots.map(({ label, slot }) => (
        <OutputPane
          key={slot.phase}
          title={label}
          trailing={<PhaseBadge status={slot.status} />}
          className={anyOutput ? 'h-72' : undefined}
        >
          {anyOutput ? <PhaseOutput slot={slot} sessionId={sessionId} sessionName={sessionName} /> : null}
        </OutputPane>
      ))}
    </div>
  )
}

function PhaseOutput({
  slot,
  sessionId,
  sessionName,
}: {
  slot: ReviewLoopPhaseSlot
  sessionId: string
  sessionName: string
}) {
  if (slot.terminalId) {
    return (
      <LoopTerminal
        terminalId={slot.terminalId}
        tabId={slot.tabId}
        sessionId={sessionId}
        sessionName={sessionName}
        error={slot.errorMessage}
      />
    )
  }
  if (slot.transcript || slot.errorMessage) {
    return <Transcript lines={slot.transcript ?? []} error={slot.errorMessage} />
  }
  const waiting =
    slot.status === 'pending' ? 'Waiting to start' : slot.status === 'running' ? 'Starting' : 'No output'
  return <PaneMessage>{waiting}</PaneMessage>
}

export function PaneMessage({ children }: { children: React.ReactNode }) {
  return (
    <p className="flex min-h-16 flex-1 items-center justify-center p-3 text-center text-xs text-text-muted">
      {children}
    </p>
  )
}

const PaneError = ({ children }: { children: React.ReactNode }) => (
  <p role="alert" className="shrink-0 border-t border-danger-border bg-danger-subtle px-2 py-1.5 text-xs text-danger">
    {children}
  </p>
)

/** A terminal the main process started for the loop, registered so the rest of the app knows it. */
export function LoopTerminal({
  terminalId,
  tabId,
  sessionId,
  sessionName,
  error,
}: {
  terminalId: string
  tabId?: string
  sessionId: string
  sessionName: string
  error?: string
}) {
  const register = useTerminalStore((s) => s.registerDynamicTerminal)
  useEffect(() => {
    if (tabId) register(tabId, terminalId, sessionId, sessionName, 'claude', sessionId)
  }, [terminalId, tabId, sessionId, sessionName, register])
  return (
    <>
      <div className="relative min-h-0 flex-1">
        <TerminalView terminalId={terminalId} sessionId={sessionId} sessionName={sessionName} visible />
      </div>
      {error ? <PaneError>{error}</PaneError> : null}
    </>
  )
}

/** What a headless run printed, following the end as it grows. */
export function Transcript({ lines, error }: { lines: string[]; error?: string }) {
  const ref = useRef<HTMLPreElement>(null)
  useEffect(() => {
    if (ref.current) ref.current.scrollTop = ref.current.scrollHeight
  }, [lines.length])
  return (
    <>
      <pre
        ref={ref}
        className="min-h-0 flex-1 overflow-y-auto whitespace-pre-wrap break-words p-2 font-mono text-xs text-text-muted"
      >
        {lines.length > 0 ? lines.join('\n') : 'Starting'}
      </pre>
      {error ? <PaneError>{error}</PaneError> : null}
    </>
  )
}
