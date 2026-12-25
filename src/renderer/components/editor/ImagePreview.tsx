import React, { useEffect, useState } from 'react'
import { imageDataUrl } from '../../lib/images'
import { EmptyState, Spinner } from '../ui'
import { ImageIcon } from '../ui/icons'

/** An image opened in the editor. Mount it with a key per file. */
export function ImagePreview({ filePath, repoPath }: { filePath: string; repoPath: string }) {
  const [src, setSrc] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let current = true
    window.api.file.readBase64(filePath, repoPath).then(
      (data) => current && setSrc(imageDataUrl(filePath, data)),
      () => current && setFailed(true)
    )
    return () => {
      current = false
    }
  }, [filePath, repoPath])

  if (failed) return <EmptyState icon={ImageIcon} title="This image can't be shown" />
  return (
    <div className="flex h-full items-center justify-center overflow-auto p-4 text-text-muted">
      {src ? (
        <img
          src={src}
          alt={filePath.split('/').pop()}
          draggable={false}
          className="max-h-full max-w-full object-contain"
        />
      ) : (
        <Spinner size={16} label="Loading image" />
      )}
    </div>
  )
}
