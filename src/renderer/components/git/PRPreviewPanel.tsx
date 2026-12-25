import React, { useEffect, useMemo, useRef, useState } from 'react'
import type { PRFile } from '../../../shared/types'
import { useResizable } from '../../hooks/useResizable'
import { extractFileDiff } from '../../lib/extractFileDiff'
import { isImageFile } from '../../lib/images'
import { listedFiles, previewSteps, usePRPreviewStore, WORKING_CHANGES_HASH } from '../../stores/prPreviewStore'
import { DiffStat, FileDiffList, FileTree, Stepper, toFileStatus } from '../files'
import { filesInTreeOrder } from '../pullrequests/filesInTreeOrder'
import { useReviewKeys } from '../pullrequests/useReviewKeys'
import { EmptyState, IconButton, ResizeHandle, Select, Spinner, ToggleGroup } from '../ui'
import { CompareIcon, ListIcon } from '../ui/icons'
import { DiffModeToggle, PRDiffViewer } from './DiffViewer'
import { DiffHeader } from './diff/DiffHeader'
import { ImageDiffViewer } from './ImageDiffViewer'
import { useExpandableBlob } from './useExpandableBlob'

const POLL_INTERVAL = 4_000

/** This branch, uncommitted changes included, against another: what its pull request would show. */
export function PRPreviewPanel({ repoPath, visible }: { repoPath: string; visible: boolean }) {
  const state = usePRPreviewStore()
  const {
    baseBranch, fullDiff, commits, workingFiles, selectedFilePath, selectedCommitHash, commitDiff,
    viewMode, loading, refresh, selectFile, selectCommit, nextCommit, prevCommit,
    setViewMode,
  } = state
  const listed = listedFiles(state)
  const files = useMemo(() => filesInTreeOrder(listed), [listed])
  const steps = previewSteps(state)
  const selected = files.find((f) => f.path === selectedFilePath) ?? files[0]
  const diff = selectedCommitHash ? commitDiff : fullDiff

  const [treeOpen, setTreeOpen] = useState(true)
  const treeCol = useResizable({ direction: 'horizontal', initialSize: 260, minSize: 160, maxSize: 400 })
  const root = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (loading || !visible) return
    const id = setInterval(() => {
      if (!document.hidden && !usePRPreviewStore.getState().refreshing) void refresh(repoPath)
    }, POLL_INTERVAL)
    return () => clearInterval(id)
  }, [repoPath, refresh, loading, visible])

  const stepFile = (by: 1 | -1) => {
    const next = files[files.indexOf(selected) + by]
    if (next) selectFile(next.path)
  }
  const stepCommit = (by: 1 | -1) => void (by === 1 ? nextCommit(repoPath) : prevCommit(repoPath))
  useReviewKeys(root, { stepFile, stepCommit })

  if (loading) {
    return (
      <div className="flex flex-1 items-center justify-center text-text-muted">
        <Spinner size={16} label="Comparing branches" />
      </div>
    )
  }
  if (state.files.length === 0 && commits.length === 0) {
    return (
      <EmptyState
        icon={CompareIcon}
        title={`Nothing differs from ${baseBranch}`}
        description="New commits and uncommitted changes show up here as they are made."
      />
    )
  }

  const total = (key: 'additions' | 'deletions') => files.reduce((sum, f) => sum + f[key], 0)

  return (
    <div ref={root} className="flex min-h-0 min-w-0 flex-1 flex-col">
      <div
        role="toolbar"
        aria-label="Comparison"
        className="flex h-9 shrink-0 items-center gap-2 border-b border-border bg-bg-secondary px-2 text-xs text-text-muted"
      >
        <IconButton
          label={treeOpen ? 'Hide the file list' : 'Show the file list'}
          active={treeOpen}
          aria-expanded={treeOpen}
          onClick={() => setTreeOpen((v) => !v)}
        >
          <ListIcon />
        </IconButton>
        <Select
          aria-label="Changes from"
          className="w-56 shrink"
          value={selectedCommitHash ?? ''}
          onChange={(e) => void selectCommit(repoPath, e.target.value || null)}
        >
          <option value="">All changes</option>
          {commits.map((c, i) => (
            <option key={c.hash} value={c.hash}>
              {i + 1}. {c.message.split('\n')[0]}
            </option>
          ))}
          {workingFiles.length > 0 ? <option value={WORKING_CHANGES_HASH}>Uncommitted changes</option> : null}
        </Select>
        {selectedCommitHash ? (
          <Stepper
            label="commit"
            position={steps.indexOf(selectedCommitHash) + 1}
            total={steps.length}
            onStep={stepCommit}
          />
        ) : (
          <span className="truncate">
            {commits.length} commit{commits.length === 1 ? '' : 's'}, {files.length} file{files.length === 1 ? '' : 's'}
          </span>
        )}
        <DiffStat additions={total('additions')} deletions={total('deletions')} />
        <span className="ml-auto flex shrink-0 items-center gap-2">
          {viewMode === 'scroll' ? (
            <DiffModeToggle fallback="split" />
          ) : selected ? (
            <Stepper label="file" position={files.indexOf(selected) + 1} total={files.length} onStep={stepFile} />
          ) : null}
          <ToggleGroup
            label="Show"
            options={[
              { value: 'single', label: 'File' },
              { value: 'scroll', label: 'Scroll' },
            ]}
            value={viewMode}
            onChange={setViewMode}
          />
        </span>
      </div>

      <div className="flex min-h-0 min-w-0 flex-1">
        {treeOpen ? (
          <>
            <div style={{ width: treeCol.size }} className="flex min-h-0 min-w-36 flex-col">
              <FileTree files={files} selectedFilePath={selected?.path ?? null} onSelectFile={selectFile} />
            </div>
            <ResizeHandle direction="horizontal" onMouseDown={treeCol.onMouseDown} />
          </>
        ) : null}
        <div className="flex min-h-0 min-w-80 flex-1 flex-col">
          {diff === null ? (
            <div className="flex flex-1 items-center justify-center text-text-muted">
              <Spinner size={16} label="Loading the commit" />
            </div>
          ) : files.length === 0 ? (
            <EmptyState title="No files changed" />
          ) : viewMode === 'scroll' ? (
            <FileDiffList
              key={selectedCommitHash}
              files={files}
              selectedFilePath={selectedFilePath}
              renderDiff={(file) => <ComparedFile repoPath={repoPath} file={file} diff={diff} hideHeader />}
            />
          ) : selected ? (
            <ComparedFile key={`${selectedCommitHash}:${selected.path}`} repoPath={repoPath} file={selected} diff={diff} />
          ) : null}
        </div>
      </div>
    </div>
  )
}

function ComparedFile({
  repoPath,
  file,
  diff,
  hideHeader = false,
}: {
  repoPath: string
  file: PRFile
  diff: string
  hideHeader?: boolean
}) {
  const { baseBranch, selectedCommitHash, workingFiles } = usePRPreviewStore()
  const patch = useMemo(() => extractFileDiff(diff, file.path), [diff, file.path])
  const { blobLines, expandedNewLines, handleExpand } = useExpandableBlob({
    repoPath,
    filePath: file.path,
    // Everything together ends at the working tree, just like the uncommitted part.
    commitHash: selectedCommitHash ?? WORKING_CHANGES_HASH,
    version: patch,
  })
  const working = selectedCommitHash === WORKING_CHANGES_HASH
  // Committed and then edited: its two patches number their lines differently.
  const twoPatches = selectedCommitHash === null && workingFiles.some((f) => f.path === file.path)

  if (isImageFile(file.path)) {
    return (
      <>
        {hideHeader ? null : <DiffHeader filePath={file.path} status={file.status} />}
        <ImageDiffViewer
          repoPath={repoPath}
          filePath={file.path}
          status={toFileStatus(file.status)}
          beforeRef={working ? 'HEAD' : selectedCommitHash ? `${selectedCommitHash}~1` : (baseBranch ?? 'HEAD')}
          afterRef={working ? null : selectedCommitHash}
        />
      </>
    )
  }
  return (
    <PRDiffViewer
      patch={patch}
      filePath={file.path}
      status={file.status}
      hideHeader={hideHeader}
      blobLines={blobLines}
      expandedNewLines={expandedNewLines}
      onExpand={twoPatches ? undefined : handleExpand}
      expandEnabled
    />
  )
}
