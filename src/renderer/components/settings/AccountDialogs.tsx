import React, { useState } from 'react'
import type { ClaudeAccount } from '../../../shared/types'
import { Button, Dialog, Input } from '../ui'
import { useLoginTerminal } from './useLoginTerminal'

const suggestedDir = (label: string) => {
  const slug = label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  return slug ? `~/.claude-${slug}` : ''
}

export function AddAccountDialog({
  onClose,
  onSave,
}: {
  onClose: () => void
  onSave: (account: ClaudeAccount) => void
}) {
  const [label, setLabel] = useState('')
  // Follows the label until it is edited.
  const [typedDir, setTypedDir] = useState<string | null>(null)
  const configDir = typedDir ?? suggestedDir(label)
  const valid = !!label.trim() && !!configDir.trim()

  return (
    <Dialog
      open
      onClose={onClose}
      title="Add account"
      description="Each account has its own Claude config directory and login."
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={!valid}
            onClick={() =>
              onSave({ id: crypto.randomUUID(), label: label.trim(), configDir: configDir.trim() })
            }
          >
            Save and log in
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <Input label="Label" placeholder="Work" value={label} onChange={(e) => setLabel(e.target.value)} />
        <Input
          label="Config directory"
          placeholder="~/.claude-work"
          hint="Filled in from the label. Change it to use a directory you already have."
          value={configDir}
          onChange={(e) => setTypedDir(e.target.value)}
        />
      </div>
    </Dialog>
  )
}

export function LoginDialog({ account, onClose }: { account: ClaudeAccount; onClose: () => void }) {
  return (
    <Dialog open onClose={onClose} title={`Log in to ${account.label}`} width="42rem">
      <LoginTerminal account={account} onClose={onClose} />
    </Dialog>
  )
}

function LoginTerminal({ account, onClose }: { account: ClaudeAccount; onClose: () => void }) {
  const { host, done } = useLoginTerminal(account.configDir)
  return (
    <>
      <div ref={host} className="h-72 overflow-hidden rounded-md border border-border bg-bg p-2" />
      <div className="mt-3 flex items-center justify-between gap-3">
        <p className="text-xs text-text-muted">
          {done ? 'The login command has finished.' : 'Finish logging in from the browser window that opens.'}
        </p>
        <Button variant={done ? 'primary' : 'secondary'} onClick={onClose}>
          {done ? 'Done' : 'Close'}
        </Button>
      </div>
    </>
  )
}
