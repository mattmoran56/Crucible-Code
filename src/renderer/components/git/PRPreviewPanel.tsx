import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { usePRPreviewStore, WORKING_CHANGES_HASH } from '../../stores/prPreviewStore'
import { PRDiffViewer } from './DiffViewer'
import { ImageDiffViewer, isImageFile } from './ImageDiffViewer'
import { FileTree } from '../pullrequests/FileTree'
import { PRScrollableDiffView } from '../pullrequests/PRScrollableDiffView'
import { ResizeHandle } from '../ui/ResizeHandle'
import { ToggleGroup } from '../ui/ToggleGroup'
import { useResizable } from '../../hooks/useResizable'
import type { PRFile } from '../../../shared/types'
import { extractFileDiff } from '../../lib/extractFileDiff'

interface Props {
  repoPath: string
}

export function PRPreviewPanel({ repoPath }: Props) {
  const {
    baseBranch, files, fullDiff, commits, workingFiles,
    selectedFilePath, selectedCommitHash, commitDiff,
    viewMode, loading, refreshing,
    selectFile, selectNextFile, selectPrevFile,
    selectCommit, nextCommit, prevCommit, setViewMode, refresh,
  } = usePRPreviewStore()

  // Auto-refresh while the preview is mounted so committed/working changes
  // pick up quickly as the user works. Skip while the window is hidden — a 4s
  // poll that re-walks the git tree and re-renders the diff is a non-trivial
  // background drain.
  useEffect(() => {
    if (loading) return
    const id = setInterval(() => {
      if (document.hidden) return
      if (!usePRPreviewStore.getState().refreshing) {
        refresh(repoPath)
      }
    }, 4000)
    return () => clearInterval(id)
  }, [repoPath, refresh, loading])

  const hasWorkingChanges = workingFiles.length > 0

  const filesCol = useResizable({ direction: 'horizontal', initialSize: 240, minSize: 160, maxSize: 400 })
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)

  // Keyboard shortcuts: [ / ] for file nav, < / > for commit nav
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
      if (e.key === '[') {
        e.preventDefault()
        selectPrevFile()
      } else if (e.key === ']') {
        e.preventDefault()
        selectNextFile()
      } else if (e.key === '<' || (e.key === ',' && e.shiftKey)) {
        e.preventDefault()
        prevCommit(repoPath)
      } else if (e.key === '>' || (e.key === '.' && e.shiftKey)) {
        e.preventDefault()
        nextCommit(repoPath)
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [repoPath, selectPrevFile, selectNextFile, prevCommit, nextCommit])

  // Use commit-specific diff when a commit is selected, otherwise full diff
  const activeDiff = selectedCommitHash ? commitDiff : fullDiff

  // Filter files when viewing a specific commit or working changes
  const displayFiles = useMemo(() => {
    if (!selectedCommitHash || !commitDiff) return files
    if (selectedCommitHash === WORKING_CHANGES_HASH) return workingFiles
    const fileSet = new Set<string>()
    for (const line of commitDiff.split('\n')) {
      if (line.startsWith('diff --git')) {
        const match = line.match(/b\/(.+)$/)
        if (match) fileSet.add(match[1])
      }
    }
    return files.filter((f) => fileSet.has(f.path))
  }, [selectedCommitHash, commitDiff, files, workingFiles])

  // No-ops for FileTree props we don't need — must be before any early returns
  const emptySet = useMemo(() => new Set<string>(), [])
  const noop = useCallback(() => {}, [])

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center text-text-muted text-sm">
        Loading PR preview...
      </div>
    )
  }

  const fileDiff = selectedFilePath && activeDiff
    ? extractFileDiff(activeDiff, selectedFilePath)
    : ''

  // Build list of all selectable entries for index tracking
  const totalEntries = commits.length + (hasWorkingChanges ? 1 : 0)
  const commitIndex = selectedCommitHash === WORKING_CHANGES_HASH
    ? commits.length // working changes is after all commits
    : selectedCommitHash
      ? commits.findIndex((c) => c.hash === selectedCommitHash)
      : -1

  const totalAdded = files.reduce((s, f) => s + f.additions, 0)
  const totalDeleted = files.reduce((s, f) => s + f.deletions, 0)

  return (
    <div className="flex-1 flex flex-col min-h-0">
      {/* Summary bar */}
      <div
        className="flex items-center justify-between bg-bg-tertiary border-b border-border"
        style={{ padding: '4px 12px' }}
      >
        <span className="text-sm text-text-muted flex items-center gap-2">
          {commits.length} commit{commits.length !== 1 ? 's' : ''} &middot;{' '}
          {files.length} file{files.length !== 1 ? 's' : ''} &middot;{' '}
          <span className="text-success">+{totalAdded}</span>{' '}
          <span className="text-danger">-{totalDeleted}</span>
          <button
            onClick={() => refresh(repoPath)}
            disabled={refreshing}
            aria-label="Refresh comparison"
            title="Refresh comparison"
            className="ml-1 text-text-muted hover:text-text disabled:opacity-60 focus:outline-none focus-visible:ring-1 focus-visible:ring-accent rounded-sm"
            style={{ padding: '2px 4px' }}
          >
            <svg
              width="12" height="12" viewBox="0 0 24 24" fill="none"
              stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
              className={refreshing ? 'animate-spin' : ''}
            >
              <polyline points="23 4 23 10 17 10" />
              <polyline points="1 20 1 14 7 14" />
              <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" />
            </svg>
          </button>
        </span>
        <ToggleGroup
          options={[
            { value: 'single' as const, label: 'File' },
            { value: 'scroll' as const, label: 'Scroll' },
          ]}
          value={viewMode}
          onChange={setViewMode}
        />
      </div>

      {/* Commit selector */}
      {(commits.length > 0 || hasWorkingChanges) && (
        <div
          className="flex items-center gap-2 bg-bg-secondary border-b border-border text-sm"
          style={{ padding: '4px 12px' }}
        >
          <select
            className="bg-bg text-text text-sm border border-border rounded-sm focus:outline-none focus:border-accent cursor-pointer"
            style={{ padding: '2px 6px', maxWidth: 300 }}
            value={selectedCommitHash || ''}
            onChange={(e) => selectCommit(repoPath, e.target.value || null)}
          >
            <option value="">All changes</option>
            {commits.map((c, i) => (
              <option key={c.hash} value={c.hash}>
                {i + 1}. {c.hash.slice(0, 7)} — {c.message.length > 50 ? c.message.slice(0, 50) + '…' : c.message}
              </option>
            ))}
            {hasWorkingChanges && (
              <option value={WORKING_CHANGES_HASH}>
                Uncommitted changes ({workingFiles.length} file{workingFiles.length !== 1 ? 's' : ''})
              </option>
            )}
          </select>
          {selectedCommitHash && (
            <div className="flex items-center gap-1 text-text-muted">
              <button
                className="hover:text-text focus:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-sm"
                style={{ padding: '2px 4px' }}
                onClick={() => prevCommit(repoPath)}
                disabled={commitIndex === 0}
                aria-label="Previous commit"
              >
                ←
              </button>
              <span>
                {selectedCommitHash === WORKING_CHANGES_HASH
                  ? 'Uncommitted changes'
                  : `Commit ${commitIndex + 1} of ${totalEntries}`}
              </span>
              <button
                className="hover:text-text focus:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-sm"
                style={{ padding: '2px 4px' }}
                onClick={() => nextCommit(repoPath)}
                disabled={commitIndex === totalEntries - 1}
                aria-label="Next commit"
              >
                →
              </button>
            </div>
          )}
        </div>
      )}

      {/* Empty state */}
      {files.length === 0 && !loading && (
        <div className="flex-1 flex items-center justify-center text-text-muted text-sm">
          No changes between this branch and {baseBranch}
        </div>
      )}

      {/* Main content area */}
      {files.length > 0 && (
        <div className="flex-1 flex min-h-0">
          {/* File tree sidebar */}
          {!sidebarCollapsed && (
            <>
              <div style={{ width: filesCol.size }} className="flex-shrink-0 flex flex-col min-h-0 border-r border-border">
                <div
                  className="flex items-center justify-between bg-bg-tertiary border-b border-border text-sm text-text-muted"
                  style={{ padding: '6px 12px' }}
                >
                  <span>Files ({displayFiles.length})</span>
                  <button
                    className="text-text-muted hover:text-text focus:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-sm"
                    onClick={() => setSidebarCollapsed(true)}
                    aria-label="Collapse file list"
                    title="Collapse file list"
                  >
                    <svg width="12" height="12" viewBox="0 0 16 16" fill="currentColor">
                      <path d="M9.5 3L4.5 8l5 5V3z"/>
                    </svg>
                  </button>
                </div>
                <FileTree
                  files={displayFiles}
                  selectedFilePath={selectedFilePath}
                  viewedFiles={emptySet}
                  onSelectFile={selectFile}
                  onToggleViewed={noop}
                />
              </div>
              <ResizeHandle direction="horizontal" onMouseDown={filesCol.onMouseDown} />
            </>
          )}
          {sidebarCollapsed && (
            <div className="flex-shrink-0 flex flex-col items-center border-r border-border bg-bg-secondary" style={{ padding: '6px 4px' }}>
              <button
                className="text-text-muted hover:text-text focus:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-sm"
                onClick={() => setSidebarCollapsed(false)}
                aria-label="Expand file list"
                title="Expand file list"
              >
                <svg width="12" height="12" viewBox="0 0 16 16" fill="currentColor">
                  <path d="M6.5 3L11.5 8l-5 5V3z"/>
                </svg>
              </button>
            </div>
          )}

          {/* Diff viewer */}
          <div className="flex-1 flex flex-col min-h-0">
            {viewMode === 'scroll' ? (
              <PRScrollableDiffView
                files={displayFiles}
                fullDiff={activeDiff || ''}
                comments={[]}
                viewedFiles={emptySet}
                onToggleViewed={noop}
                onAddComment={async () => {}}
                repoPath={repoPath}
                beforeRef={baseBranch || 'HEAD'}
                selectedCommitHash={selectedCommitHash}
              />
            ) : (
              <>
                {selectedFilePath && (
                  <div
                    className="flex items-center gap-2 bg-bg-tertiary border-b border-border text-sm"
                    style={{ padding: '4px 12px' }}
                  >
                    <button
                      className="text-text-muted hover:text-text focus:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-sm"
                      style={{ padding: '2px 4px' }}
                      onClick={selectPrevFile}
                      aria-label="Previous file"
                    >
                      ←
                    </button>
                    <span className="text-text-muted">
                      {displayFiles.findIndex((f) => f.path === selectedFilePath) + 1} of {displayFiles.length}
                    </span>
                    <button
                      className="text-text-muted hover:text-text focus:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-sm"
                      style={{ padding: '2px 4px' }}
                      onClick={selectNextFile}
                      aria-label="Next file"
                    >
                      →
                    </button>
                    <span className="text-text truncate ml-1">{selectedFilePath}</span>
                  </div>
                )}
                {selectedFilePath && isImageFile(selectedFilePath) ? (
                  <ImageDiffViewer
                    repoPath={repoPath}
                    filePath={selectedFilePath}
                    status={(() => {
                      const f = displayFiles.find((f) => f.path === selectedFilePath)
                      return (f?.status as 'added' | 'modified' | 'deleted' | 'renamed') || 'modified'
                    })()}
                    beforeRef={selectedCommitHash && selectedCommitHash !== WORKING_CHANGES_HASH
                      ? `${selectedCommitHash}~1`
                      : baseBranch || 'HEAD'}
                    afterRef={selectedCommitHash === WORKING_CHANGES_HASH
                      ? null
                      : selectedCommitHash || undefined}
                  />
                ) : selectedFilePath && fileDiff ? (
                  <PRDiffViewer
                    patch={fileDiff}
                    filePath={selectedFilePath}
                    comments={[]}
                    onAddComment={() => {}}
                  />
                ) : (
                  <div className="flex-1 flex items-center justify-center text-text-muted text-sm">
                    Select a file to view diff
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
