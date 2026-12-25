import React, { useEffect, useRef, useState } from 'react'
import type { PRFile } from '../../../shared/types'
import { cn } from '../../lib/cn'
import { Checkbox, DiffErrorBoundary, IconButton } from '../ui'
import { ChevronRightIcon } from '../ui/icons'
import { DiffStat, FileName, FileStatusBadge } from './FileParts'

interface FileDiffListProps {
  files: PRFile[]
  /** Draws one file's diff, without a header: this list has its own. */
  renderDiff: (file: PRFile) => React.ReactNode
  /** Scrolled to when it changes. */
  selectedFilePath: string | null
  /** With `onToggleViewed`, each file gets a "Viewed" box that folds it away. */
  viewedFiles?: Set<string>
  onToggleViewed?: (path: string) => void
}

/** Every changed file in one column. */
export function FileDiffList({ files, renderDiff, selectedFilePath, viewedFiles, onToggleViewed }: FileDiffListProps) {
  const root = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const sections = root.current?.querySelectorAll<HTMLElement>('[data-file-path]') ?? []
    for (const el of sections) {
      if (el.dataset.filePath === selectedFilePath) el.scrollIntoView?.({ block: 'start' })
    }
  }, [selectedFilePath])

  return (
    <div ref={root} className="min-h-0 flex-1 overflow-y-auto">
      {files.map((file) => (
        <FileSection
          key={file.path}
          file={file}
          renderDiff={renderDiff}
          selected={file.path === selectedFilePath}
          viewed={viewedFiles?.has(file.path) ?? false}
          onToggleViewed={onToggleViewed && (() => onToggleViewed(file.path))}
        />
      ))}
    </div>
  )
}

function FileSection({
  file,
  renderDiff,
  selected,
  viewed,
  onToggleViewed,
}: Pick<FileDiffListProps, 'renderDiff'> & { file: PRFile; selected: boolean; viewed: boolean; onToggleViewed?: () => void }) {
  const ref = useRef<HTMLElement>(null)
  const [reached, setReached] = useState(selected)
  // Drawn at full height straight away, so scrolling to it lands on it.
  if (selected && !reached) setReached(true)
  const [collapsed, setCollapsed] = useState(viewed)

  // Marking a file as viewed folds it away; unmarking leaves it as it is.
  useEffect(() => {
    if (viewed) setCollapsed(true)
  }, [viewed])

  // Drawing every diff at once is slow, so each waits until it is nearly in view.
  useEffect(() => {
    if (!ref.current) return
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return
        setReached(true)
        observer.disconnect()
      },
      { rootMargin: '200px' }
    )
    observer.observe(ref.current)
    return () => observer.disconnect()
  }, [])

  return (
    <section ref={ref} data-file-path={file.path} aria-label={file.path}>
      <div className="sticky top-0 z-sticky flex h-9 items-center gap-2 border-b border-border bg-bg-secondary px-2 text-sm">
        <IconButton
          label={collapsed ? 'Expand file diff' : 'Collapse file diff'}
          aria-expanded={!collapsed}
          onClick={() => setCollapsed((v) => !v)}
        >
          <ChevronRightIcon className={cn('transition-transform', !collapsed && 'rotate-90')} />
        </IconButton>
        <FileStatusBadge status={file.status} />
        <FileName path={file.path} />
        <span className="ml-auto flex shrink-0 items-center gap-3">
          <DiffStat additions={file.additions} deletions={file.deletions} />
          {onToggleViewed ? <Checkbox checked={viewed} onChange={onToggleViewed} label="Viewed" /> : null}
        </span>
      </div>
      {collapsed ? null : reached ? (
        <DiffErrorBoundary filePath={file.path}>{renderDiff(file)}</DiffErrorBoundary>
      ) : (
        <div className="h-24" />
      )}
    </section>
  )
}
