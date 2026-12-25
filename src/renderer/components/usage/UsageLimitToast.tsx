import React, { useEffect, useState } from 'react'
import { useSettingsStore } from '../../stores/settingsStore'
import { useSchedulerStore } from '../../stores/schedulerStore'
import { useSessionStore } from '../../stores/sessionStore'
import { useToastStore } from '../../stores/toastStore'
import { Banner, Button, Dialog, Input } from '../ui'
import { clockTime } from '../../lib/time'
import type { UsageLimitEvent, QueuedMessage } from '../../../shared/types'

interface PendingEvent extends UsageLimitEvent {
  uid: string
}

const DEFAULT_MESSAGE = 'continue'

/**
 * Listens for `usage:limit-reached` events from the main process.
 * - If the user has opted into auto-queue, immediately enqueues a 'continue'
 *   message at (resetsAt + delayMinutes) and shows a status toast.
 * - Otherwise, opens an interactive confirmation dialog where the user can
 *   tweak the message text or dismiss.
 *
 * Mount once at the top of the component tree.
 */
export function UsageLimitToast() {
  const autoQueueContinue = useSettingsStore((s) => s.autoQueueContinue)
  const usageResetDelayMinutes = useSettingsStore((s) => s.usageResetDelayMinutes)
  const addQueuedMessage = useSchedulerStore((s) => s.addQueuedMessage)
  const queuedMessages = useSchedulerStore((s) => s.queuedMessages)

  const [pending, setPending] = useState<PendingEvent[]>([])
  const [draft, setDraft] = useState(DEFAULT_MESSAGE)

  useEffect(() => {
    const unsubscribe = window.api.usage.onLimitReached((event) => {
      const sessions = useSessionStore.getState().sessions
      const session = sessions.find((s) => s.id === event.sessionId)
      // Skip: limit reached for a session that already has a queued message
      // (avoids stacking dialogs after main-process-broadcast races).
      const alreadyQueued = useSchedulerStore
        .getState()
        .queuedMessages.some((m) => m.sessionId === event.sessionId)
      if (alreadyQueued) return

      const scheduledFor = event.resetsAt * 1000 + usageResetDelayMinutes * 60_000

      if (autoQueueContinue) {
        const item: QueuedMessage = {
          id: crypto.randomUUID(),
          sessionId: event.sessionId,
          message: DEFAULT_MESSAGE,
          scheduledFor,
          createdAt: new Date().toISOString(),
          reason: 'usage-reset',
        }
        addQueuedMessage(item)
        useToastStore.getState().addToast(
          'info',
          `Auto-continue queued for ${clockTime(scheduledFor)}${session ? ` (${session.name})` : ''}`
        )
        return
      }

      setPending((p) => [...p, { ...event, uid: crypto.randomUUID() }])
    })
    return () => { unsubscribe() }
  }, [autoQueueContinue, usageResetDelayMinutes, addQueuedMessage])

  // Each event starts from the default message, not the last one's edits.
  const current = pending[0] ?? null
  useEffect(() => {
    if (current) setDraft(DEFAULT_MESSAGE)
  }, [current?.uid])

  if (!current) return null

  const session = useSessionStore.getState().sessions.find((s) => s.id === current.sessionId)
  const scheduledFor = current.resetsAt * 1000 + usageResetDelayMinutes * 60_000
  const alreadyQueuedNow = queuedMessages.some((m) => m.sessionId === current.sessionId)

  const handleQueue = async () => {
    const trimmed = draft.trim()
    if (!trimmed) return
    const item: QueuedMessage = {
      id: crypto.randomUUID(),
      sessionId: current.sessionId,
      message: trimmed,
      scheduledFor,
      createdAt: new Date().toISOString(),
      reason: 'usage-reset',
    }
    await addQueuedMessage(item)
    useToastStore.getState().addToast(
      'success',
      `Queued '${trimmed}' for ${clockTime(scheduledFor)}${session ? ` (${session.name})` : ''}`
    )
    setPending((p) => p.slice(1))
  }

  const dismiss = () => setPending((p) => p.slice(1))

  return (
    <Dialog
      open
      onClose={dismiss}
      title="Usage limit reached"
      footer={
        <>
          <Button variant="ghost" onClick={dismiss}>
            Dismiss
          </Button>
          <Button onClick={handleQueue} disabled={!draft.trim()}>
            Queue message
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <p>
          {session ? (
            <>
              <strong className="font-medium">{session.name}</strong> has hit its 5-hour usage limit.
            </>
          ) : (
            'A session has hit its 5-hour usage limit.'
          )}{' '}
          Queue a message and it carries on when the limit resets.
        </p>
        <Input
          label={`Send at ${clockTime(scheduledFor)}`}
          value={draft}
          autoFocus
          onChange={(e) => setDraft(e.target.value)}
          placeholder={DEFAULT_MESSAGE}
          hint={`${usageResetDelayMinutes} minute${usageResetDelayMinutes === 1 ? '' : 's'} after the limit resets.`}
        />
        {alreadyQueuedNow ? (
          <Banner tone="warning">This session already has a queued message. Yours will replace it.</Banner>
        ) : null}
      </div>
    </Dialog>
  )
}
