import React from 'react'
import type { VisualAgentSnapshot } from '../../../shared/visual-agent'
import { useNow } from '../../hooks/useNow'
import { Button, Spinner, StatusDot } from '../ui'
import { StopIcon } from '../ui/icons'
import { activityOf } from './activity'
import { isLive } from './status'
import { clockOf, type Thread } from './transcript'

/** While a turn runs: what Claude is doing, for how long, and the way to stop it. */
export function TurnStatus({ snap, main, onStop }: { snap: VisualAgentSnapshot; main: Thread; onStop: () => void }) {
  const live = isLive(snap.state)
  const now = useNow(1000, live)
  if (!live) return null
  const started = snap.turnStartedAt ? Date.parse(snap.turnStartedAt) : NaN
  const waiting = snap.state === 'needs-input'
  const writing = snap.partial?.threadId === 'main'
  return (
    <div className="flex h-8 shrink-0 items-center gap-2 text-xs text-text-muted">
      <span role="status" aria-live="polite" className="flex min-w-0 items-center gap-2">
        {waiting ? <StatusDot tone="warning" /> : <Spinner className="text-accent" />}
        <span className={waiting ? 'font-medium text-warning' : 'min-w-0 truncate text-text'}>
          {waiting ? 'Waiting for your answer' : writing ? 'Writing' : activityOf(main)}
        </span>
      </span>
      {!waiting && Number.isFinite(started) ? <span className="shrink-0 tabular-nums">{clockOf(now - started)}</span> : null}
      <Button variant="ghost" size="sm" icon={StopIcon} className="-mr-2 ml-auto" onClick={onStop} title="Stop this turn (Esc)">
        Stop turn
      </Button>
    </div>
  )
}
