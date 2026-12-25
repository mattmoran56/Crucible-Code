import React, { useEffect, useMemo, useRef, useState } from 'react'
import { usePRReviewStore } from '../../stores/prReviewStore'
import { useResizable } from '../../hooks/useResizable'
import { parseDiffFiles } from '../../lib/parseDiffFiles'
import { absoluteTime, relativeTime } from '../../lib/time'
import { FileTree } from '../files'
import { Button, EmptyState, ListBox, ListItem, ResizeHandle, Spinner } from '../ui'
import { CommitIcon, ErrorIcon } from '../ui/icons'
import { filesInTreeOrder } from './filesInTreeOrder'
import { PRFileDiff } from './PRFileDiff'
import { useActivePR, useUnresolvedFiles } from './useActivePR'
import { useReviewKeys } from './useReviewKeys'

/** The pull request one commit at a time. What is picked here leaves the Files tab alone. */
export function PRCommitsTab() {
  const repoPath = useActivePR().project?.repoPath
  const { commits, commitsTabHash, setCommitsTabHash } = usePRReviewStore()
  const unresolvedFiles = useUnresolvedFiles()
  const [filePath, setFilePath] = useState<string | null>(null)
  const side = useResizable({ direction: 'horizontal', initialSize: 240, minSize: 160, maxSize: 450 })
  const list = useResizable({ direction: 'vertical', initialSize: 220, minSize: 80, maxSize: 600 })
  const root = useRef<HTMLDivElement>(null)

  const hash = commits.some((c) => c.hash === commitsTabHash) ? commitsTabHash : (commits[0]?.hash ?? null)
  const { diff, error, retry } = useCommitDiff(repoPath, hash)
  const files = useMemo(() => filesInTreeOrder(parseDiffFiles(diff ?? '')), [diff])
  const file = files.find((f) => f.path === filePath) ?? files[0]

  useReviewKeys(root, {
    stepFile: (by) => {
      const next = files[files.indexOf(file) + by]
      if (next) setFilePath(next.path)
    },
    stepCommit: (by) => {
      const next = commits[commits.findIndex((c) => c.hash === hash) + by]
      if (next) setCommitsTabHash(next.hash)
    },
  })

  if (commits.length === 0) return <EmptyState icon={CommitIcon} title="No commits in this pull request" />

  return (
    <div ref={root} className="flex min-h-0 min-w-0 flex-1">
      <div style={{ width: side.size }} className="flex min-h-0 shrink-0 flex-col">
        <div style={{ height: list.size }} className="min-h-0 overflow-y-auto">
          <ListBox label="PR commits" onSelect={(index) => setCommitsTabHash(commits[index].hash)}>
            {commits.map((commit) => (
              <ListItem
                key={commit.hash}
                selected={commit.hash === hash}
                onClick={() => setCommitsTabHash(commit.hash)}
                title={commit.message}
                className="px-3 py-1.5 text-sm"
              >
                <div className="truncate">{commit.message.split('\n')[0]}</div>
                <div className="mt-0.5 flex gap-2 text-xs text-text-muted">
                  <span className="font-mono">{commit.hash.slice(0, 7)}</span>
                  <span className="min-w-0 flex-1 truncate">{commit.author}</span>
                  <span title={absoluteTime(commit.date)}>{relativeTime(commit.date)}</span>
                </div>
              </ListItem>
            ))}
          </ListBox>
        </div>
        <ResizeHandle direction="vertical" onMouseDown={list.onMouseDown} />
        <FileTree
          files={files}
          selectedFilePath={file?.path ?? null}
          unresolvedFiles={unresolvedFiles}
          onSelectFile={setFilePath}
          label="Files in this commit"
        />
      </div>
      <ResizeHandle direction="horizontal" onMouseDown={side.onMouseDown} />
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        {error ? (
          <EmptyState
            icon={ErrorIcon}
            title="Couldn’t load this commit"
            description={error}
            action={
              <Button variant="secondary" onClick={retry}>
                Try again
              </Button>
            }
          />
        ) : diff === null ? (
          <div className="flex flex-1 items-center justify-center text-text-muted">
            <Spinner label="Loading the commit" />
          </div>
        ) : file ? (
          <PRFileDiff key={`${hash}:${file.path}`} file={file} diff={diff} commitHash={hash} />
        ) : (
          <EmptyState title="This commit changes no files" />
        )}
      </div>
    </div>
  )
}

function useCommitDiff(repoPath: string | undefined, hash: string | null) {
  const [state, setState] = useState<{ hash: string | null; diff: string | null; error: string | null }>({
    hash: null,
    diff: null,
    error: null,
  })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!repoPath || !hash) return
    let current = true
    setState({ hash, diff: null, error: null })
    window.api.github.getCommitDiff(repoPath, hash).then(
      (diff) => current && setState({ hash, diff, error: null }),
      (err) => current && setState({ hash, diff: null, error: err instanceof Error ? err.message : String(err) })
    )
    return () => {
      current = false
    }
  }, [repoPath, hash, attempt])

  const loaded = state.hash === hash
  return {
    diff: loaded ? state.diff : null,
    error: loaded ? state.error : null,
    retry: () => setAttempt((n) => n + 1),
  }
}
