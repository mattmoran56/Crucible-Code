import React, { useEffect, useState } from 'react'
import { useGitStore } from '../../stores/gitStore'
import { useToastStore } from '../../stores/toastStore'
import { Banner, Button, Dialog, Spinner } from '../ui'
import { BranchPicker } from './BranchPicker'

type Check = 'checking' | 'clean' | 'conflicts'

/** Merge another branch into the one checked out here. Mount it only while open. */
export function MergeDialog({ repoPath, onClose }: { repoPath: string; onClose: () => void }) {
  const [branch, setBranch] = useState<string | null>(null)
  const [check, setCheck] = useState<Check | null>(null)
  const [merging, setMerging] = useState(false)

  useEffect(() => {
    if (!branch) return
    let current = true
    setCheck('checking')
    window.api.git.mergeCheck(repoPath, branch).then(
      ({ hasConflicts }) => current && setCheck(hasConflicts ? 'conflicts' : 'clean'),
      () => current && setCheck('conflicts')
    )
    return () => {
      current = false
    }
  }, [branch, repoPath])

  const merge = async () => {
    if (!branch) return
    const { addToast } = useToastStore.getState()
    setMerging(true)
    try {
      await window.api.git.merge(repoPath, branch)
      addToast('success', `Merged ${branch}`)
      void useGitStore.getState().refresh(repoPath)
      onClose()
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : String(err))
      setMerging(false)
    }
  }

  return (
    <Dialog
      open
      onClose={onClose}
      title="Merge a branch in"
      description="Brings another branch's commits into this one."
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={check !== 'clean'} loading={merging} onClick={() => void merge()}>
            Merge
          </Button>
        </>
      }
    >
      <div className="flex min-h-20 flex-col gap-3">
        <BranchPicker
          repoPath={repoPath}
          value={branch}
          onSelect={setBranch}
          matchWidth
          button={{ variant: 'secondary', className: 'w-full justify-start font-normal' }}
        >
          <span className="truncate">{branch ?? 'Choose a branch'}</span>
        </BranchPicker>
        {check === 'checking' ? (
          <p className="flex items-center gap-2 text-text-muted">
            <Spinner /> Checking for conflicts
          </p>
        ) : check === 'conflicts' ? (
          <Banner tone="danger">This branch conflicts with yours. Merge it from a terminal, or ask the agent to.</Banner>
        ) : check === 'clean' ? (
          <Banner tone="success">No conflicts.</Banner>
        ) : null}
      </div>
    </Dialog>
  )
}
