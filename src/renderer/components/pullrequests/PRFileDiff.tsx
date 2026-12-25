import React, { useEffect, useMemo, useState } from 'react'
import type { PRFile } from '../../../shared/types'
import { usePRReviewStore } from '../../stores/prReviewStore'
import { extractFileDiff } from '../../lib/extractFileDiff'
import { toFileStatus } from '../files'
import { PRDiffViewer, type PRDiffViewerProps } from '../git/DiffViewer'
import { ImageDiffViewer, isImageFile } from '../git/ImageDiffViewer'
import { EmptyState, Spinner } from '../ui'
import { useActivePR, usePRActions } from './useActivePR'

const EXPAND_STEP = 20

/** The lines a click on "show more lines" asks for. */
export function expandRange(
  direction: Parameters<NonNullable<PRDiffViewerProps['onExpand']>>[0],
  meta: Parameters<NonNullable<PRDiffViewerProps['onExpand']>>[1]
): { from: number; to: number } {
  const first = meta.prevNewEnd + 1
  const last = meta.isTail ? null : meta.nextNewStart != null ? meta.nextNewStart - 1 : meta.prevNewEnd
  if (last === null) return { from: first, to: meta.prevNewEnd + EXPAND_STEP }
  if (direction === 'up') return { from: Math.max(first, last - EXPAND_STEP + 1), to: last }
  if (direction === 'all') return { from: first, to: last }
  return { from: first, to: Math.min(last, meta.prevNewEnd + EXPAND_STEP) }
}

/**
 * One file of the pull request, with its comment threads. `diff` is the whole
 * diff to take it from; null means GitHub wouldn't give one for a pull request
 * this large, and the file's own patch is fetched instead.
 */
export function PRFileDiff({
  file,
  diff,
  commitHash = null,
  hideHeader,
}: {
  file: PRFile
  diff: string | null
  commitHash?: string | null
  hideHeader?: boolean
}) {
  const { path } = file
  const { project, prNumber, pr } = useActivePR()
  const actions = usePRActions()
  const repoPath = project?.repoPath
  const {
    detail, comments, reviewThreads, blobCache, expandedLines, fileDiffCache,
    loadFileDiff, expandContext, applySuggestion,
  } = usePRReviewStore()
  const image = isImageFile(path)

  const [failed, setFailed] = useState(false)
  const fetchPatch = diff === null && !image
  useEffect(() => {
    setFailed(false)
    if (!fetchPatch || !repoPath || prNumber == null) return
    let current = true
    void loadFileDiff(repoPath, prNumber, path).then(() => {
      if (current) setFailed(usePRReviewStore.getState().fileDiffCache[path] === undefined)
    })
    return () => {
      current = false
    }
  }, [fetchPatch, repoPath, prNumber, path, loadFileDiff])

  const patch = useMemo(
    () => (diff === null ? fileDiffCache[path] : extractFileDiff(diff, path)),
    [diff, fileDiffCache, path]
  )
  const fileComments = useMemo(() => comments.filter((c) => c.path === path), [comments, path])
  const threads = useMemo(() => reviewThreads.filter((t) => t.path === path), [reviewThreads, path])

  if (!repoPath) return null

  if (image) {
    return (
      <ImageDiffViewer
        repoPath={repoPath}
        filePath={path}
        status={toFileStatus(file.status)}
        beforeRef={commitHash ? `${commitHash}~1` : `origin/${detail?.baseRefName ?? pr?.baseRefName ?? 'main'}`}
        afterRef={commitHash ?? `origin/${detail?.headRefName ?? pr?.headRefName ?? 'HEAD'}`}
      />
    )
  }

  if (patch === undefined && !failed) {
    return (
      <div className="flex min-h-24 flex-1 items-center justify-center text-text-muted">
        <Spinner label="Loading the diff" />
      </div>
    )
  }
  if (!patch) {
    return (
      <EmptyState
        compact
        className="flex-1"
        title={failed ? 'Couldn’t load this file' : 'No changes to show'}
        description={failed ? undefined : 'The file was moved, is binary, or is too large for GitHub to show.'}
      />
    )
  }

  const key = `head:${path}`
  return (
    <PRDiffViewer
      patch={patch}
      filePath={path}
      status={file.status}
      hideHeader={hideHeader}
      comments={fileComments}
      threads={threads}
      onAddComment={(startLine, endLine, side, body) => actions?.addComment(path, startLine, endLine, side, body)}
      blobLines={blobCache[key]?.lines ?? null}
      expandedNewLines={expandedLines[key]}
      onExpand={(direction, meta) => {
        const { from, to } = expandRange(direction, meta)
        if (to >= from) return expandContext(repoPath, path, 'head', from, to)
      }}
      // Line numbers in one commit's diff aren't those of the head we'd read from.
      expandEnabled={!commitHash && !!detail?.headRefOid}
      onReplyThread={actions?.reply}
      onResolveThread={actions?.resolve}
      onUnresolveThread={actions?.unresolve}
      onApplySuggestion={async (startLine, endLine, text, author) => {
        await applySuggestion(repoPath, path, startLine, endLine, text, author)
      }}
    />
  )
}
