import { StatusDot, TONE_TEXT, type Tone } from '@renderer/components/ui'
import { cn } from '@renderer/lib/cn'
import type { SessionStatus } from '../api/sessionStatus'

const LOOK: Record<SessionStatus, { tone: Tone; label: string }> = {
  running: { tone: 'accent', label: 'Running' },
  attention: { tone: 'warning', label: 'Needs you' },
  completed: { tone: 'success', label: 'Finished' },
}

/** Only "needs you" moves: it is the one that wants something done. */
export function SessionStatusDot({ status, className }: { status: SessionStatus; className?: string }) {
  return <StatusDot tone={LOOK[status].tone} pulse={status === 'attention'} className={className} />
}

export function SessionStatusBadge({ status }: { status: SessionStatus }) {
  return (
    <span className={cn('flex shrink-0 items-center gap-1.5 text-xs', TONE_TEXT[LOOK[status].tone])}>
      <SessionStatusDot status={status} />
      {LOOK[status].label}
    </span>
  )
}
