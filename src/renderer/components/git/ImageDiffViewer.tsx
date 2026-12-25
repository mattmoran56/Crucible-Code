import React, { useEffect, useState } from 'react'
import { cn } from '../../lib/cn'
import { imageDataUrl } from '../../lib/images'
import { EmptyState, Spinner, ToggleGroup } from '../ui'
import { ImageIcon } from '../ui/icons'

export { isImageFile } from '../../lib/images'

type View = 'both' | 'before' | 'after'

interface ImageDiffViewerProps {
  repoPath: string
  filePath: string
  status: 'added' | 'modified' | 'deleted' | 'renamed'
  /** Git ref of the old image (e.g. "abc123~1", "main"). */
  beforeRef?: string
  /** Git ref of the new image. None: read it from the working tree. */
  afterRef?: string | null
}

export function ImageDiffViewer({ repoPath, filePath, status, beforeRef, afterRef }: ImageDiffViewerProps) {
  const [images, setImages] = useState<{ before: string | null; after: string | null } | null>(null)
  const [view, setView] = useState<View>('both')
  const hasBefore = status !== 'added'
  const hasAfter = status !== 'deleted'

  useEffect(() => {
    let cancelled = false
    setImages(null)
    const load = (data: Promise<string | null>) =>
      data.then(
        (base64) => (base64 ? imageDataUrl(filePath, base64) : null),
        () => null
      )
    void Promise.all([
      hasBefore && beforeRef ? load(window.api.git.showFileBase64(repoPath, beforeRef, filePath)) : null,
      !hasAfter
        ? null
        : load(
            afterRef
              ? window.api.git.showFileBase64(repoPath, afterRef, filePath)
              : window.api.file.readBase64(`${repoPath}/${filePath}`, repoPath)
          ),
    ]).then(([before, after]) => {
      if (!cancelled) setImages({ before, after })
    })
    return () => {
      cancelled = true
    }
  }, [repoPath, filePath, beforeRef, afterRef, hasBefore, hasAfter])

  if (!images) {
    return (
      <div className="flex flex-1 items-center justify-center text-text-muted">
        <Spinner size={16} label="Loading image" />
      </div>
    )
  }
  if (!images.before && !images.after) {
    return <EmptyState icon={ImageIcon} title="This image can't be shown" description={filePath} />
  }

  const both = hasBefore && hasAfter
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {both ? (
        <div className="flex h-9 shrink-0 items-center justify-center border-b border-border">
          {/* Before and After draw in the same place, so flicking between them shows what moved. */}
          <ToggleGroup
            label="Image view"
            options={[
              { value: 'both', label: 'Side by side' },
              { value: 'before', label: 'Before' },
              { value: 'after', label: 'After' },
            ]}
            value={view}
            onChange={setView}
          />
        </div>
      ) : null}
      <div className="flex min-h-0 flex-1 gap-4 overflow-auto p-4">
        {hasBefore && (!both || view !== 'after') ? (
          <Picture src={images.before} label={both ? 'Before' : 'Deleted'} tone="danger" />
        ) : null}
        {hasAfter && (!both || view !== 'before') ? (
          <Picture src={images.after} label={both ? 'After' : 'Added'} tone="success" />
        ) : null}
      </div>
    </div>
  )
}

function Picture({ src, label, tone }: { src: string | null; label: string; tone: 'success' | 'danger' }) {
  return (
    <figure className="flex min-w-0 flex-1 flex-col items-center gap-2">
      <figcaption className={cn('text-xs font-medium', tone === 'danger' ? 'text-danger' : 'text-success')}>
        {label}
      </figcaption>
      {src ? (
        <img
          src={src}
          alt={label}
          draggable={false}
          className={cn(
            'max-h-[60vh] max-w-full rounded-sm border',
            tone === 'danger' ? 'border-danger-border' : 'border-success-border'
          )}
        />
      ) : (
        <span className="text-sm text-text-muted">Not available</span>
      )}
    </figure>
  )
}
