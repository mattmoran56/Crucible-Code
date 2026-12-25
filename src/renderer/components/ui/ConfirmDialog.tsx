import React, { useState } from 'react'
import { Button } from './Button'
import { Dialog } from './Dialog'

interface ConfirmDialogProps {
  open: boolean
  onClose: () => void
  /** What the button does, naming the thing: "Delete session". */
  action: string
  /** Defaults to the action as a question: "Delete session?" */
  title?: string
  description?: React.ReactNode
  variant?: 'primary' | 'danger'
  /** Given a promise, the dialog stays open and busy until it settles. */
  onConfirm: () => Promise<unknown> | void
  /** What will be lost, and what won't. */
  children?: React.ReactNode
}

/** Asks before doing something that can't simply be done again. */
export function ConfirmDialog({
  open,
  onClose,
  action,
  title = `${action}?`,
  description,
  variant = 'danger',
  onConfirm,
  children,
}: ConfirmDialogProps) {
  const [busy, setBusy] = useState(false)

  const confirm = async () => {
    const done = onConfirm()
    try {
      if (done) {
        setBusy(true)
        await done
      }
    } finally {
      setBusy(false)
      onClose()
    }
  }

  return (
    <Dialog
      open={open}
      onClose={busy ? () => {} : onClose}
      title={title}
      description={description}
      footer={
        <>
          <Button variant="ghost" disabled={busy} onClick={onClose}>
            Cancel
          </Button>
          <Button variant={variant} loading={busy} onClick={() => void confirm()}>
            {action}
          </Button>
        </>
      }
    >
      {children ? <div className="text-text-muted">{children}</div> : null}
    </Dialog>
  )
}
