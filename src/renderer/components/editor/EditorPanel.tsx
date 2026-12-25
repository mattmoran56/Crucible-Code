import React from 'react'
import { useResizable } from '../../hooks/useResizable'
import { useEditorStore } from '../../stores/editorStore'
import { Button, Dialog, ResizeHandle } from '../ui'
import { CodeEditorPanel } from './CodeEditorPanel'
import { FileExplorer } from './FileExplorer'

export function EditorPanel({ repoPath }: { repoPath: string }) {
  const tree = useResizable({ direction: 'horizontal', initialSize: 240, minSize: 160, maxSize: 400 })
  const { pendingLargeFile, forceOpenFile, dismissLargeFile } = useEditorStore()

  return (
    <div className="flex h-full min-h-0">
      <div style={{ width: tree.size }} className="min-w-36">
        <FileExplorer repoPath={repoPath} />
      </div>
      <ResizeHandle direction="horizontal" onMouseDown={tree.onMouseDown} />
      <div className="min-w-0 flex-1">
        <CodeEditorPanel repoPath={repoPath} />
      </div>
      <Dialog
        open={pendingLargeFile !== null}
        onClose={dismissLargeFile}
        title="Open large file"
        footer={
          <>
            <Button variant="ghost" onClick={dismissLargeFile}>
              Cancel
            </Button>
            <Button onClick={() => pendingLargeFile && void forceOpenFile(pendingLargeFile.path, repoPath)}>
              Open anyway
            </Button>
          </>
        }
      >
        <p>
          This file is {((pendingLargeFile?.size ?? 0) / 1024 / 1024).toFixed(1)} MB. Files this large can make the
          editor slow.
        </p>
      </Dialog>
    </div>
  )
}
