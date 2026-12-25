import React, { useState } from 'react'
import type { QueuedSession } from '../../../shared/types'
import {
  fromLocalDateTimeInputValue,
  toLocalDateTimeInputValue,
} from '../../lib/scheduleTime'
import { clockTime, timeUntil } from '../../lib/time'
import { absoluteTime } from '../../lib/time'
import { Button, ConfirmDialog, Dialog, DropdownMenu, IconButton, Input } from '../ui'
import { ClockIcon, MoreIcon, TrashIcon } from '../ui/icons'
import { SessionRow } from './SessionRow'

interface Props {
  session: QueuedSession
  onFireNow: () => void
  onCancel: () => void
  onReschedule: (scheduledFor: number) => void
}

export function ScheduledSessionCard({ session, onFireNow, onCancel, onReschedule }: Props) {
  const [dialog, setDialog] = useState<'reschedule' | 'delete' | null>(null)
  const close = () => setDialog(null)
  return (
    <>
      <SessionRow
        name={session.name}
        label={session.name}
        tooltip={`Starts ${absoluteTime(session.scheduledFor)}\n${session.startupPrompt}`}
        indicator={<ClockIcon size={12} className="text-text-muted" />}
        trailing={timeUntil(session.scheduledFor)}
        detail={
          <>
            <span className="shrink-0 tabular-nums">{clockTime(session.scheduledFor)}</span>
            {session.startupPrompt ? <span className="truncate">{session.startupPrompt}</span> : null}
          </>
        }
        actions={
          <DropdownMenu
            items={[
              { label: 'Start now', onClick: onFireNow },
              { label: 'Reschedule…', onClick: () => setDialog('reschedule'), separatorAfter: true },
              { label: 'Delete…', icon: TrashIcon, variant: 'danger', onClick: () => setDialog('delete') },
            ]}
          >
            <IconButton label={`Actions for ${session.name}`}>
              <MoreIcon />
            </IconButton>
          </DropdownMenu>
        }
      />
      {dialog === 'reschedule' ? (
        <RescheduleDialog scheduledFor={session.scheduledFor} onClose={close} onReschedule={onReschedule} />
      ) : null}
      <ConfirmDialog
        open={dialog === 'delete'}
        onClose={close}
        action="Delete scheduled session"
        onConfirm={() => void onCancel()}
      >
        <strong className="font-medium text-text">{session.name}</strong> will not start, and its task is lost.
      </ConfirmDialog>
    </>
  )
}

function RescheduleDialog({
  scheduledFor,
  onClose,
  onReschedule,
}: {
  scheduledFor: number
  onClose: () => void
  onReschedule: (scheduledFor: number) => void
}) {
  const [value, setValue] = useState(() => toLocalDateTimeInputValue(scheduledFor))
  const ms = fromLocalDateTimeInputValue(value)
  const inPast = ms != null && ms < Date.now() + 30_000
  return (
    <Dialog
      open
      onClose={onClose}
      title="Reschedule session"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={ms == null || inPast}
            onClick={() => {
              if (ms == null) return
              onReschedule(ms)
              onClose()
            }}
          >
            Reschedule
          </Button>
        </>
      }
    >
      <Input
        label="Scheduled for"
        type="datetime-local"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        error={inPast ? 'Pick a time at least 30 seconds from now.' : undefined}
      />
    </Dialog>
  )
}
