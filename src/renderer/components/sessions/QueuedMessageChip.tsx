import React from 'react'
import { useSchedulerStore } from '../../stores/schedulerStore'
import { useSessionStore } from '../../stores/sessionStore'
import { useNow } from '../../hooks/useNow'
import { clockTime, timeUntil } from '../../lib/time'
import { IconButton } from '../ui'
import { ClockIcon, CloseIcon } from '../ui/icons'

/** Floats over the active session's terminal while a message is waiting to be sent to it. */
export function QueuedMessageChip() {
  const activeSessionId = useSessionStore((s) => s.activeSessionId)
  const queued = useSchedulerStore((s) => s.queuedMessages.find((m) => m.sessionId === activeSessionId))
  const cancelQueuedMessage = useSchedulerStore((s) => s.cancelQueuedMessage)
  const now = useNow(30_000)

  if (!activeSessionId || !queued) return null

  return (
    <div
      role="status"
      className="absolute left-1/2 top-2 z-sticky flex max-w-[calc(100%-16px)] -translate-x-1/2 items-center gap-2 rounded-md border border-border bg-bg-secondary py-0.5 pl-3 pr-1 text-xs text-text shadow-popover"
    >
      <ClockIcon size={12} className="text-text-muted" />
      <span className="truncate">
        Queued <span className="font-mono">{queued.message}</span> for {clockTime(queued.scheduledFor)}
        <span className="text-text-muted"> · {timeUntil(queued.scheduledFor, now)}</span>
      </span>
      <IconButton label="Cancel queued message" onClick={() => cancelQueuedMessage(queued.id)}>
        <CloseIcon size={12} />
      </IconButton>
    </div>
  )
}
