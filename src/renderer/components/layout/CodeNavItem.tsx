import React, { useCallback, useEffect, useState } from 'react'
import type { Project } from '../../../shared/types'
import { useEditorStore } from '../../stores/editorStore'
import { useNotificationStore } from '../../stores/notificationStore'
import { useToastStore } from '../../stores/toastStore'
import { cn } from '../../lib/cn'
import { editorContextIdFor } from '../editor/EditorWorkspace'
import { Pressable, StatusDot } from '../ui'
import { CodeIcon } from '../ui/icons'
import { CodeBranchPicker } from './CodeBranchPicker'
import { DirtyCheckoutDialog } from './DirtyCheckoutDialog'

const toastError = (err: unknown) =>
  useToastStore.getState().addToast('error', err instanceof Error ? err.message : String(err))

/** Opens the Code workspace, and switches the branch of the main checkout it shows. */
export function CodeNavItem({ project }: { project: Project }) {
  const { id: projectId, repoPath } = project
  const { editorMode, setEditorMode, currentBranch, loadBranch } = useEditorStore()
  const contextId = editorContextIdFor(projectId)
  const { getContextStatus, clearContextStatuses } = useNotificationStore()
  const needsAttention = getContextStatus(contextId) === 'attention'

  const [pendingBranch, setPendingBranch] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    void loadBranch(repoPath)
  }, [repoPath, loadBranch])

  const checkout = useCallback(
    async (branch: string, mode: 'stash' | 'carry') => {
      const { addToast } = useToastStore.getState()
      setBusy(true)
      try {
        const result = await window.api.git.checkout(repoPath, branch, mode)
        if (result.error) {
          addToast('error', result.error)
          return
        }
        if (result.stashed) addToast('info', `Stashed local changes before switching to ${branch}`)
        if (result.detachedWorktree) {
          addToast('info', `Detached worktree at ${result.detachedWorktree} to free this branch`)
        }
        addToast('success', `Switched to ${branch}`)
        await loadBranch(repoPath)
        const { openFiles, handleExternalChange } = useEditorStore.getState()
        await Promise.all(openFiles.map((f) => handleExternalChange(f.path, repoPath)))
        setPendingBranch(null)
      } catch (err) {
        toastError(err)
      } finally {
        setBusy(false)
      }
    },
    [repoPath, loadBranch]
  )

  const selectBranch = async (branch: string) => {
    try {
      const dirty = await window.api.git.workingFiles(repoPath)
      if (dirty.length > 0) setPendingBranch(branch)
      else await checkout(branch, 'stash')
    } catch (err) {
      toastError(err)
    }
  }

  return (
    <div
      className={cn(
        'flex h-9 shrink-0 items-center border-b border-border pr-2 transition-colors',
        editorMode ? 'bg-accent-subtle' : 'hover:bg-hover'
      )}
    >
      <Pressable
        aria-current={editorMode || undefined}
        onClick={() => {
          setEditorMode(true)
          clearContextStatuses(contextId)
        }}
        className="flex h-full min-w-fit flex-1 items-center gap-2 rounded-none pl-3 text-sm font-medium text-text"
      >
        <CodeIcon className="text-text-muted" />
        Code
        {needsAttention ? <StatusDot tone="warning" label="Agent waiting for attention" className="size-2" /> : null}
      </Pressable>
      {currentBranch ? (
        <>
          <CodeBranchPicker repoPath={repoPath} currentBranch={currentBranch} onSelect={selectBranch} />
          <DirtyCheckoutDialog
            open={pendingBranch != null}
            fromBranch={currentBranch}
            targetBranch={pendingBranch ?? ''}
            busy={busy}
            onCancel={() => setPendingBranch(null)}
            onLeave={() => pendingBranch && checkout(pendingBranch, 'stash')}
            onCarry={() => pendingBranch && checkout(pendingBranch, 'carry')}
          />
        </>
      ) : null}
    </div>
  )
}
