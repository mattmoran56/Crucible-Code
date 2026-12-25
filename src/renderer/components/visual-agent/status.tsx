import React from 'react'
import type { VisualAgentRunState } from '../../../shared/visual-agent'
import { StatusDot, type Tone } from '../ui'
import type { ThreadStatus } from './transcript'

interface StatusLook {
  tone: Tone
  word: string
  pulse?: boolean
}

export const RUN_STATE: Record<VisualAgentRunState, StatusLook> = {
  starting: { word: 'Starting', tone: 'neutral', pulse: true },
  running: { word: 'Working', tone: 'accent', pulse: true },
  idle: { word: 'Ready', tone: 'neutral' },
  'needs-input': { word: 'Needs you', tone: 'warning', pulse: true },
  done: { word: 'Ended', tone: 'neutral' },
  failed: { word: 'Failed', tone: 'danger' },
}

/** A sub-agent's or aside's status. */
export const THREAD_STATUS: Record<ThreadStatus, StatusLook> = {
  running: { word: 'working', tone: 'accent', pulse: true },
  done: { word: 'finished', tone: 'success' },
  failed: { word: 'failed', tone: 'danger' },
  stopped: { word: 'stopped', tone: 'neutral' },
}

/** Whether a turn is in flight, waiting on the person included. */
export const isLive = (state: VisualAgentRunState): boolean => state === 'running' || state === 'needs-input'

export const hasEnded = (state: VisualAgentRunState): boolean => state === 'done' || state === 'failed'

/** Dot and word: the status on its own needs no other explanation. */
export function ThreadStatusLabel({ status }: { status: ThreadStatus }) {
  const { tone, word, pulse } = THREAD_STATUS[status]
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 text-xs text-text-muted">
      <StatusDot tone={tone} pulse={pulse} />
      <span>{word}</span>
    </span>
  )
}
