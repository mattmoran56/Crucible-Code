import React, { useEffect, useState } from 'react'
import type { Project, WorktreeInfo } from '../../../shared/types'
import { useSessionStore } from '../../stores/sessionStore'
import { useToastStore } from '../../stores/toastStore'
import { Button, Dialog, EmptyState, ListBox, ListItem, Spinner } from '../ui'

interface Props {
  open: boolean
  project: Project
  onClose: () => void
}

const errorText = (err: unknown) => (err instanceof Error ? err.message : String(err))

export function ImportWorktreeDialog({ open, project, onClose }: Props) {
  const [worktrees, setWorktrees] = useState<WorktreeInfo[] | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [selectedPath, setSelectedPath] = useState<string | null>(null)
  const [importing, setImporting] = useState(false)
  const { sessions, importWorktree } = useSessionStore()

  useEffect(() => {
    if (!open) return
    setSelectedPath(null)
    setWorktrees(null)
    setLoadError(null)
    window.api.worktree
      .list(project.repoPath)
      .then((all: WorktreeInfo[]) => {
        const taken = new Set([project.repoPath, ...sessions.map((s) => s.worktreePath)])
        setWorktrees(all.filter((wt) => !taken.has(wt.path)))
      })
      .catch((err) => setLoadError(errorText(err)))
    // Not on `sessions`: a background change to them must not reset the choice.
  }, [open, project.repoPath])

  const importSelected = async () => {
    const worktree = worktrees?.find((w) => w.path === selectedPath)
    if (!worktree) return
    setImporting(true)
    try {
      await importWorktree(project.id, worktree)
      onClose()
    } catch (err) {
      useToastStore.getState().addToast('error', errorText(err))
    } finally {
      setImporting(false)
    }
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Import existing worktree"
      description="Makes a session from a worktree created outside Crucible."
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={importSelected} disabled={!selectedPath} loading={importing}>
            Import worktree
          </Button>
        </>
      }
    >
      {loadError ? (
        <EmptyState compact title="Couldn't list worktrees" description={loadError} />
      ) : !worktrees ? (
        <div className="flex justify-center py-6 text-text-muted">
          <Spinner label="Loading worktrees" />
        </div>
      ) : worktrees.length === 0 ? (
        <EmptyState compact title="Nothing to import" description="Every worktree of this repo already has a session." />
      ) : (
        <ListBox
          label="Worktrees"
          className="max-h-60 overflow-y-auto rounded-md border border-border p-1"
          onSelect={(i) => setSelectedPath(worktrees[i].path)}
        >
          {worktrees.map((wt) => (
            <ListItem
              key={wt.path}
              selected={selectedPath === wt.path}
              onClick={() => setSelectedPath(wt.path)}
              title={wt.path}
              className="rounded-sm px-2 py-1.5"
            >
              <div className="truncate text-sm font-medium text-text">{wt.path.split('/').pop() || wt.path}</div>
              <div className="truncate font-mono text-xs text-text-muted">{wt.branch}</div>
            </ListItem>
          ))}
        </ListBox>
      )}
    </Dialog>
  )
}
