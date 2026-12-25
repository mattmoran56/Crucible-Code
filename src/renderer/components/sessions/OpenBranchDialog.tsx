import React, { useEffect, useState } from 'react'
import type { Project } from '../../../shared/types'
import { useSessionStore } from '../../stores/sessionStore'
import { BranchCombobox, Button, Dialog } from '../ui'

interface Props {
  open: boolean
  project: Project
  onClose: () => void
}

const sessionNameFor = (branch: string): string =>
  branch.replace(/^(session|feature|feat|fix|bugfix|hotfix)\//, '').replace(/\//g, '-')

export function OpenBranchDialog({ open, project, onClose }: Props) {
  const [branches, setBranches] = useState<string[]>([])
  const [loading, setLoading] = useState(false)
  const [search, setSearch] = useState('')
  const [selectedBranch, setSelectedBranch] = useState<string | null>(null)
  const [opening, setOpening] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const { sessions, openBranch } = useSessionStore()

  useEffect(() => {
    if (!open) return
    setSearch('')
    setSelectedBranch(null)
    setError(null)
    setLoading(true)
    window.api.git
      .listBranches(project.repoPath)
      .then((list) => {
        const taken = new Set(sessions.map((s) => s.branchName))
        setBranches(list.filter((b) => !taken.has(b)))
      })
      .catch((err) => setError(err instanceof Error ? err.message : String(err)))
      .finally(() => setLoading(false))
    // Not on `sessions`: a background change to them must not reset the choice.
  }, [open, project.repoPath])

  const openSelected = async () => {
    if (!selectedBranch) return
    setOpening(true)
    setError(null)
    try {
      await openBranch(project.id, project.repoPath, selectedBranch, sessionNameFor(selectedBranch))
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to open branch')
    } finally {
      setOpening(false)
    }
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Open existing branch"
      description="Starts a session on a branch that has none yet."
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={openSelected} disabled={!selectedBranch} loading={opening}>
            Open branch
          </Button>
        </>
      }
    >
      <BranchCombobox
        label="Branch"
        autoFocus
        value={search}
        onChange={(value) => {
          setSearch(value)
          setSelectedBranch(null)
        }}
        onSelect={(branch) => {
          setSelectedBranch(branch)
          setSearch(branch)
        }}
        branches={branches}
        loading={loading}
        placeholder="Search branches"
        error={error || undefined}
      />
    </Dialog>
  )
}
