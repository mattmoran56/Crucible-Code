import React, { useMemo, useRef, useState } from 'react'
import { useDiffHighlighting } from '../../hooks/useDiffHighlighting'
import { WORKING_CHANGES_HASH, useGitStore } from '../../stores/gitStore'
import type { PRComment, PRReviewThread } from '../../../shared/types'
import { isImageFile } from '../../lib/images'
import { DiffErrorBoundary, EmptyState, Spinner } from '../ui'
import { FileIcon } from '../ui/icons'
import { ImageDiffViewer } from './ImageDiffViewer'
import { DiffHeader, DiffModeToggle } from './diff/DiffHeader'
import type { NoteHandlers } from './diff/DiffParts'
import { DiffRows } from './diff/DiffRows'
import type { OnExpand } from './diff/ExpanderRow'
import { useDiffModeStore, type DiffMode } from './diff/diffMode'
import { buildDisplayLines, emptyPatchReason, parsePatch, patchStat } from './diff/parsePatch'
import type { AddComment } from './diff/useLineComments'
import { useExpandableBlob } from './useExpandableBlob'

export { DiffModeToggle }
export { buildDisplayLines, parsePatch, type DiffLine, type ExpanderMeta } from './diff/parsePatch'

const NO_COMMENTS: PRComment[] = []
const NO_THREADS: PRReviewThread[] = []

export interface PRDiffViewerProps extends NoteHandlers {
  patch: string
  filePath: string
  /** Shown as A, M, D or R in the header. */
  status?: string
  comments?: PRComment[]
  threads?: PRReviewThread[]
  /** Without it, lines can't be commented on. */
  onAddComment?: AddComment
  blobLines?: string[] | null
  expandedNewLines?: Set<number>
  /** Without it, there are no "Show unchanged lines" strips. */
  onExpand?: OnExpand
  expandEnabled?: boolean
  /** The layout until the user has chosen one. */
  initialMode?: DiffMode
  /** Drawn first in the header: buttons to step between files. */
  headerLeading?: React.ReactNode
  /** For lists of diffs that draw their own file headers. Pair with `DiffModeToggle`. */
  hideHeader?: boolean
}

/** One file's diff, with its header. Comments, threads and expandable context are optional. */
export function PRDiffViewer(props: PRDiffViewerProps) {
  // Folded hunks and scroll position belong to one file.
  return <FileDiffView key={props.filePath} {...props} />
}

function FileDiffView({
  patch,
  filePath,
  status,
  comments = NO_COMMENTS,
  threads = NO_THREADS,
  onAddComment,
  blobLines = null,
  expandedNewLines,
  onExpand,
  expandEnabled = false,
  initialMode = 'split',
  headerLeading,
  hideHeader = false,
  ...handlers
}: PRDiffViewerProps) {
  const mode = useDiffModeStore((s) => s.mode) ?? initialMode
  const scrollRef = useRef<HTMLDivElement>(null)
  const [collapsedHunks, setCollapsedHunks] = useState<Set<number>>(() => new Set())

  const parsed = useMemo(() => parsePatch(patch), [patch])
  const stat = useMemo(() => patchStat(parsed), [parsed])
  const canExpand = onExpand !== undefined
  const lines = useMemo(() => {
    const all = buildDisplayLines(parsed, { expandedNewLines, blobLines, collapsedHunks })
    return canExpand ? all : all.filter((l) => l.type !== 'expander')
  }, [parsed, expandedNewLines, blobLines, collapsedHunks, canExpand])
  const tokenMap = useDiffHighlighting(lines, filePath, blobLines)

  const toggleHunk = (id: number) =>
    setCollapsedHunks((prev) => {
      const next = new Set(prev)
      if (!next.delete(id)) next.add(id)
      return next
    })
  const toggleAll = () =>
    setCollapsedHunks(
      collapsedHunks.size > 0 ? new Set() : new Set(parsed.flatMap((l) => (l.type === 'hunk' ? [l.hunkId!] : [])))
    )

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      {hideHeader ? null : (
        <DiffHeader
          filePath={filePath}
          status={status}
          {...stat}
          leading={headerLeading}
          hunks={lines.length > 0 ? { collapsed: collapsedHunks.size > 0, onToggle: toggleAll } : undefined}
        >
          <DiffModeToggle fallback={initialMode} />
        </DiffHeader>
      )}
      <div ref={scrollRef} className="flex-1 overflow-auto font-mono text-sm">
        {lines.length === 0 ? (
          <EmptyState icon={FileIcon} title={emptyPatchReason(parsed)} className="font-sans" />
        ) : (
          <DiffErrorBoundary filePath={filePath}>
            <DiffRows
              mode={mode}
              lines={lines}
              filePath={filePath}
              tokenMap={tokenMap}
              comments={comments}
              threads={threads}
              onAddComment={onAddComment}
              onExpand={onExpand}
              expandEnabled={expandEnabled}
              collapsedHunks={collapsedHunks}
              onToggleHunk={toggleHunk}
              scrollRef={scrollRef}
              {...handlers}
            />
          </DiffErrorBoundary>
        )}
      </div>
    </div>
  )
}

/** The diff of the file selected in the Worktree tab. */
export function DiffViewer({ repoPath }: { repoPath: string }) {
  const { filePatch, selectedFilePath, selectedCommitHash, changedFiles } = useGitStore()
  const { blobLines, expandedNewLines, handleExpand } = useExpandableBlob({
    repoPath,
    filePath: selectedFilePath,
    commitHash: selectedCommitHash,
    version: filePatch,
  })

  if (!selectedFilePath || !selectedCommitHash) return null
  if (filePatch === null) {
    return (
      <div className="flex flex-1 items-center justify-center text-text-muted">
        <Spinner size={16} label="Loading diff" />
      </div>
    )
  }

  const status = changedFiles.find((f) => f.filePath === selectedFilePath)?.status ?? 'modified'

  if (isImageFile(selectedFilePath)) {
    const isWorking = selectedCommitHash === WORKING_CHANGES_HASH
    return (
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <DiffHeader filePath={selectedFilePath} status={status} />
        <ImageDiffViewer
          repoPath={repoPath}
          filePath={selectedFilePath}
          status={status}
          beforeRef={isWorking ? 'HEAD' : `${selectedCommitHash}~1`}
          afterRef={isWorking ? null : selectedCommitHash}
        />
      </div>
    )
  }

  return (
    <PRDiffViewer
      patch={filePatch}
      filePath={selectedFilePath}
      status={status}
      blobLines={blobLines}
      expandedNewLines={expandedNewLines}
      onExpand={handleExpand}
      expandEnabled
      initialMode="unified"
    />
  )
}
