import React, { useId, useState } from 'react'
import type { PullRequest, Session } from '../../../shared/types'
import {
  defaultSessionBranch,
  renameMovesBranch,
  sessionDeletesLocalBranch,
  sessionRemoteBranch,
} from '../../../shared/branch-name'
import { Button, Checkbox, ConfirmDialog, Dialog, Input } from '../ui'
import { PRStateIcon } from '../pullrequests/PRStateIcon'

export function RenameSessionDialog({
  session,
  onClose,
  onRename,
}: {
  session: Session
  onClose: () => void
  onRename: (name: string) => Promise<void>
}) {
  const formId = useId()
  const [name, setName] = useState(session.name)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (saving) return
    setSaving(true)
    setError(null)
    try {
      await onRename(name)
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
      setSaving(false)
    }
  }

  const hint = session.repoRoot
    ? undefined
    : renameMovesBranch(session) && name.trim() !== session.name
      ? `The git branch will be renamed to ${defaultSessionBranch(name.trim() || '<new name>')}`
      : `The git branch stays ${session.branchName}`

  return (
    <Dialog
      open
      onClose={() => !saving && onClose()}
      title="Rename session"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" form={formId} disabled={!name.trim()} loading={saving}>
            Rename session
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={submit}>
        <Input
          label="Session name"
          autoFocus
          value={name}
          onChange={(e) => setName(e.target.value)}
          disabled={saving}
          error={error || undefined}
          hint={hint}
        />
      </form>
    </Dialog>
  )
}

export function DeleteSessionDialog({
  session,
  onClose,
  onDelete,
}: {
  session: Session
  onClose: () => void
  onDelete: (opts?: { deleteRemoteBranch?: boolean }) => void
}) {
  const [deleteRemote, setDeleteRemote] = useState(false)
  const remoteBranch = session.cloud || session.cloudPending ? sessionRemoteBranch(session) : undefined
  const name = <strong className="font-medium text-text">{session.name}</strong>
  return (
    <ConfirmDialog
      open
      onClose={onClose}
      action="Delete session"
      onConfirm={() => void onDelete(remoteBranch && deleteRemote ? { deleteRemoteBranch: true } : undefined)}
    >
      <div className="flex flex-col gap-3">
        <p>
          {session.repoRoot ? (
            <>This will stop the agent and remove {name}. The repo and its files are left as they are.</>
          ) : (
            <>
              This will remove the worktree{sessionDeletesLocalBranch(session) ? ' and local branch' : ''} for {name}.
              This cannot be undone.
            </>
          )}
        </p>
        {remoteBranch ? (
          <Checkbox
            checked={deleteRemote}
            onChange={setDeleteRemote}
            label={`Also delete the remote branch origin/${remoteBranch}`}
          />
        ) : null}
      </div>
    </ConfirmDialog>
  )
}

export function CleanUpMergedDialog({
  items,
  onClose,
  onConfirm,
}: {
  items: { session: Session; pr: PullRequest }[]
  onClose: () => void
  onConfirm: () => void
}) {
  const one = items.length === 1
  return (
    <ConfirmDialog
      open
      onClose={onClose}
      action={one ? 'Delete session' : `Delete ${items.length} sessions`}
      title={one ? 'Delete merged session?' : `Delete ${items.length} merged sessions?`}
      description={`This removes ${one ? 'the session with its worktree' : 'each session with its worktree'} and local branch, and cannot be undone.`}
      onConfirm={onConfirm}
    >
      <ul className="divide-y divide-border rounded-md border border-border">
        {items.map(({ session, pr }) => (
          <li key={session.id} className="flex items-center gap-2 px-3 py-1.5">
            <span className="min-w-0 flex-1 truncate text-text">{session.name}</span>
            <span title={pr.title} className="flex shrink-0 items-center gap-1 text-xs tabular-nums text-text-muted">
              <PRStateIcon pr={pr} size={12} />#{pr.number}
            </span>
          </li>
        ))}
      </ul>
    </ConfirmDialog>
  )
}
