import React, { useState } from 'react'
import { useGitStore, WORKING_CHANGES_HASH } from '../../stores/gitStore'
import { useToastStore } from '../../stores/toastStore'
import type { FileDiff } from '../../../shared/types'
import { ConfirmDialog, ListBox, ListItem, PanelHeader, useContextMenu, type ContextMenuItem } from '../ui'
import { DiffStat, FileName, FileStatusBadge } from '../files'
import { useFileSelection } from './useFileSelection'

const count = (n: number) => `${n} file${n === 1 ? '' : 's'}`

/** The files of the selected commit. Uncommitted ones can be picked together and acted on. */
export function ChangedFiles({ repoPath }: { repoPath: string }) {
  const { changedFiles, selectedCommitHash, selectedFilePath, selectFile, loadWorkingFiles } = useGitStore()
  const isWorking = selectedCommitHash === WORKING_CHANGES_HASH
  const show = (path: string) => {
    if (selectedCommitHash) void selectFile(repoPath, selectedCommitHash, path)
  }
  const { selected, click, pickOnly } = useFileSelection({
    paths: changedFiles.map((f) => f.filePath),
    active: selectedFilePath,
    show,
    multiple: isWorking,
  })
  const { onContextMenu, menu } = useContextMenu()
  const [discarding, setDiscarding] = useState<string[] | null>(null)

  const runAll = async (paths: string[], action: (path: string) => Promise<void>, done?: string) => {
    const { addToast } = useToastStore.getState()
    const errors: string[] = []
    for (const path of paths) {
      try {
        await action(path)
      } catch (err) {
        errors.push(`${path}: ${err instanceof Error ? err.message : String(err)}`)
      }
    }
    await loadWorkingFiles(repoPath)
    if (errors.length > 0) addToast('error', errors.join('\n'))
    else if (done) addToast('success', done)
  }

  const itemsFor = ({ filePath }: FileDiff): ContextMenuItem[] => {
    const targets = selected.has(filePath) ? [...selected] : [filePath]
    const many = targets.length > 1
    const what = many ? count(targets.length) : 'file'
    const items: ContextMenuItem[] = [
      { label: 'Reveal in Finder', onClick: () => void window.api.git.revealFile(`${repoPath}/${filePath}`) },
      {
        label: many ? `Copy ${targets.length} paths` : 'Copy path',
        onClick: () => void navigator.clipboard.writeText(targets.join('\n')),
        separatorAfter: isWorking,
      },
    ]
    if (!isWorking) return items
    const { git } = window.api
    return [
      ...items,
      { label: `Stage ${what}`, onClick: () => void runAll(targets, (p) => git.stageFile(repoPath, p)) },
      { label: `Unstage ${what}`, onClick: () => void runAll(targets, (p) => git.unstageFile(repoPath, p)) },
      {
        label: `Stash ${what}`,
        onClick: () =>
          void runAll(targets, (p) => git.stashFile(repoPath, p), `Stashed ${many ? what : targets[0]}`),
        separatorAfter: true,
      },
      {
        label: many ? `Discard changes to ${what}` : 'Discard changes',
        variant: 'danger',
        onClick: () => setDiscarding(targets),
      },
    ]
  }

  const total = (key: 'insertions' | 'deletions') => changedFiles.reduce((sum, f) => sum + f[key], 0)

  return (
    <>
      <PanelHeader
        title="Files"
        count={changedFiles.length}
        actions={<DiffStat additions={total('insertions')} deletions={total('deletions')} className="pr-1" />}
      />
      <ListBox
        label="Changed files"
        className="min-h-0 flex-1 overflow-y-auto py-1"
        onSelect={(index) => pickOnly(changedFiles[index].filePath)}
      >
        {changedFiles.map((file) => (
          <ListItem
            key={file.filePath}
            selected={selected.has(file.filePath)}
            onClick={(e) => click(e, file.filePath)}
            onContextMenu={(e) => {
              if (isWorking && !selected.has(file.filePath)) pickOnly(file.filePath)
              onContextMenu(e, itemsFor(file))
            }}
            className="flex h-7 items-center gap-2 px-3 text-sm"
          >
            <FileStatusBadge status={file.status} />
            <FileName path={file.filePath} />
            <DiffStat additions={file.insertions} deletions={file.deletions} className="ml-auto" />
          </ListItem>
        ))}
      </ListBox>
      {menu}
      <ConfirmDialog
        open={discarding !== null}
        onClose={() => setDiscarding(null)}
        action="Discard changes"
        onConfirm={() => runAll(discarding ?? [], (p) => window.api.git.discardFile(repoPath, p))}
      >
        {discarding?.length === 1 ? (
          <span className="break-all font-mono text-text">{discarding[0]}</span>
        ) : (
          count(discarding?.length ?? 0)
        )}{' '}
        will go back to the last commit; new files are deleted. This can't be undone.
      </ConfirmDialog>
    </>
  )
}
