import React from 'react'
import { Button, Dialog } from '../ui'

interface DirtyCheckoutDialogProps {
  open: boolean
  /** Branch the user is switching to. */
  targetBranch: string
  /** Branch the user is switching from. */
  fromBranch: string
  onCancel: () => void
  onLeave: () => void
  onCarry: () => void
  busy?: boolean
}

export function DirtyCheckoutDialog({
  open,
  targetBranch,
  fromBranch,
  onCancel,
  onLeave,
  onCarry,
  busy,
}: DirtyCheckoutDialogProps) {
  const from = <span className="break-all font-mono">{fromBranch}</span>
  const target = <span className="break-all font-mono">{targetBranch}</span>
  return (
    <Dialog
      open={open}
      onClose={busy ? () => {} : onCancel}
      title="Switch branch with uncommitted changes"
      width="30rem"
      footer={
        <>
          <Button variant="ghost" onClick={onCancel} disabled={busy}>
            Cancel
          </Button>
          <Button variant="secondary" onClick={onLeave} loading={busy}>
            Leave changes here
          </Button>
          <Button onClick={onCarry} loading={busy}>
            Bring them with me
          </Button>
        </>
      }
    >
      <p>
        You have uncommitted changes on {from}. What should happen to them when you switch to {target}?
      </p>
      <ul className="mt-3 flex list-disc flex-col gap-1.5 pl-4 text-text-muted">
        <li>
          <span className="font-medium text-text">Leave changes here</span> stashes them on {from}. Get them back with{' '}
          <code className="font-mono">git stash pop</code>.
        </li>
        <li>
          <span className="font-medium text-text">Bring them with me</span> carries them onto {target}. Git refuses if
          they would overwrite files there.
        </li>
      </ul>
    </Dialog>
  )
}
