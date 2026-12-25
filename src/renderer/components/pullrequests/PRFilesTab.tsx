import React, { useEffect, useMemo, useRef, useState } from 'react'
import type { PRFile } from '../../../shared/types'
import { usePRReviewStore } from '../../stores/prReviewStore'
import { useResizable } from '../../hooks/useResizable'
import { parseDiffFiles } from '../../lib/parseDiffFiles'
import { FileDiffList, FileTree, Stepper } from '../files'
import { Button, EmptyState, IconButton, ResizeHandle, Select, Spinner, ToggleGroup } from '../ui'
import { CommentIcon, ListIcon } from '../ui/icons'
import { DiffModeToggle } from '../git/DiffViewer'
import { filesInTreeOrder } from './filesInTreeOrder'
import { PRFileDiff } from './PRFileDiff'
import { useActivePR, usePRActions, useUnresolvedFiles } from './useActivePR'
import { useReviewKeys } from './useReviewKeys'

/** The changed files: a tree, and either one diff or all of them in a column. */
export function PRFilesTab() {
  const repoPath = useActivePR().project?.repoPath ?? ''
  const actions = usePRActions()
  const unresolvedFiles = useUnresolvedFiles()
  const {
    files, commits, fullDiff, selectedFilePath, selectedCommitHash, commitDiff, viewMode, viewedFiles, commentFilter,
    selectFile, stepFile, selectCommit, nextCommit, prevCommit, setViewMode, setCommentFilter,
  } = usePRReviewStore()
  const [treeOpen, setTreeOpen] = useState(true)
  const treeCol = useResizable({ direction: 'horizontal', initialSize: 240, minSize: 160, maxSize: 400 })
  const root = useRef<HTMLDivElement>(null)

  const onlyUnresolved = commentFilter === 'unresolved' && unresolvedFiles.size > 0
  const visible = useMemo<PRFile[]>(() => {
    const all = selectedCommitHash ? parseDiffFiles(commitDiff ?? '') : files
    return filesInTreeOrder(onlyUnresolved ? all.filter((f) => unresolvedFiles.has(f.path)) : all)
  }, [files, selectedCommitHash, commitDiff, onlyUnresolved, unresolvedFiles])
  const selected = visible.find((f) => f.path === selectedFilePath)

  useEffect(() => {
    if (visible.length > 0 && !selected) selectFile(visible[0].path)
  }, [visible, selected, selectFile])

  const step = (by: 1 | -1) => stepFile(visible.map((f) => f.path), by)
  const stepCommit = (by: 1 | -1) => void (by === 1 ? nextCommit(repoPath) : prevCommit(repoPath))
  useReviewKeys(root, { stepFile: step, stepCommit })

  const viewed = visible.filter((f) => viewedFiles.has(f.path)).length
  const commitAt = commits.findIndex((c) => c.hash === selectedCommitHash) + 1
  const diff = selectedCommitHash ? commitDiff : fullDiff
  const loadingCommit = selectedCommitHash !== null && commitDiff === null

  return (
    <div ref={root} className="flex min-h-0 min-w-0 flex-1 flex-col">
      <div
        role="toolbar"
        aria-label="Files"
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
        {commits.length > 0 ? (
          <Select
            aria-label="Changes from"
            className="w-56 shrink"
            value={selectedCommitHash ?? ''}
            onChange={(e) => void selectCommit(repoPath, e.target.value || null)}
          >
            <option value="">All commits</option>
            {commits.map((c, i) => (
              <option key={c.hash} value={c.hash}>
                {i + 1}. {c.message.split('\n')[0]}
              </option>
            ))}
          </Select>
        ) : null}
        {commitAt > 0 ? (
          <Stepper label="commit" position={commitAt} total={commits.length} onStep={stepCommit} />
        ) : null}
        {visible.length > 0 ? (
          <span className="shrink-0 tabular-nums">
            {viewed}/{visible.length} viewed
          </span>
        ) : null}
        {unresolvedFiles.size > 0 ? (
          <Button
            variant="ghost"
            size="sm"
            icon={CommentIcon}
            aria-pressed={onlyUnresolved}
            className={onlyUnresolved ? 'bg-accent-subtle text-accent' : undefined}
            title={onlyUnresolved ? 'Show all files' : 'Show only files with unresolved comments'}
            onClick={() => setCommentFilter(onlyUnresolved ? 'all' : 'unresolved')}
          >
            Unresolved
          </Button>
        ) : null}
        <span className="ml-auto flex shrink-0 items-center gap-2">
          {viewMode === 'scroll' ? (
            <DiffModeToggle fallback="split" />
          ) : selected ? (
            <Stepper label="file" position={visible.indexOf(selected) + 1} total={visible.length} onStep={step} />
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
            <div style={{ width: treeCol.size }} className="flex min-h-0 shrink-0 flex-col">
              <FileTree
                files={visible}
                selectedFilePath={selectedFilePath}
                viewedFiles={viewedFiles}
                unresolvedFiles={unresolvedFiles}
                onSelectFile={selectFile}
                onToggleViewed={actions?.toggleViewed}
                label="PR files"
              />
            </div>
            <ResizeHandle direction="horizontal" onMouseDown={treeCol.onMouseDown} />
          </>
        ) : null}
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          {loadingCommit ? (
            <div className="flex flex-1 items-center justify-center text-text-muted">
              <Spinner label="Loading the commit" />
            </div>
          ) : visible.length === 0 ? (
            <EmptyState title="No files changed" />
          ) : viewMode === 'scroll' ? (
            <FileDiffList
              key={selectedCommitHash}
              files={visible}
              renderDiff={(file) => <PRFileDiff file={file} diff={diff} commitHash={selectedCommitHash} hideHeader />}
              selectedFilePath={selectedFilePath}
              viewedFiles={viewedFiles}
              onToggleViewed={actions?.toggleViewed}
            />
          ) : selected ? (
            <PRFileDiff
              key={`${selectedCommitHash}:${selected.path}`}
              file={selected}
              diff={diff}
              commitHash={selectedCommitHash}
            />
          ) : null}
        </div>
      </div>
    </div>
  )
}
