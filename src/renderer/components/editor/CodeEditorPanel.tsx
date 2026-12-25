import React, { useState } from 'react'
import { isImageFile } from '../../lib/images'
import { useEditorStore, type OpenFile } from '../../stores/editorStore'
import { TabClose, closeOnDelete } from '../layout/TabClose'
import { PRMarkdown } from '../pullrequests/PRMarkdown'
import { EmptyState, IconButton, Kbd, StatusDot, Tab, Tabs } from '../ui'
import { ChevronRightIcon, CodeIcon, EyeIcon } from '../ui/icons'
import { CodeMirrorEditor } from './CodeMirrorEditor'
import { ImagePreview } from './ImagePreview'

const isMarkdown = (path: string) => /\.(md|mdx|markdown)$/i.test(path)
const isDirty = (file: OpenFile) => file.content !== file.savedContent

export function CodeEditorPanel({ repoPath }: { repoPath: string }) {
  const { openFiles, activeFilePath, setActiveFile, closeFile, saveFile } = useEditorStore()
  const [preview, setPreview] = useState(false)
  // Files of other projects stay open, but out of sight.
  const files = openFiles.filter((f) => f.path.startsWith(`${repoPath}/`))
  const file = files.find((f) => f.path === activeFilePath) ?? files[0]

  if (!file) {
    return (
      <EmptyState icon={CodeIcon} title="No file open" description="Pick one from the list on the left to view or edit it." />
    )
  }

  const close = (path: string) => {
    void saveFile(path, repoPath)
    void closeFile(path)
  }
  const image = isImageFile(file.path)
  const markdown = isMarkdown(file.path)

  return (
    <div className="flex h-full min-h-0 flex-col">
      <Tabs label="Open files" className="shrink-0 border-b border-border bg-bg-secondary">
        {files.map((f) => (
          <Tab
            key={f.path}
            active={f === file}
            title={f.path}
            onClick={() => setActiveFile(f.path)}
            onAuxClick={(e) => {
              if (e.button === 1) close(f.path)
            }}
            onKeyDown={closeOnDelete(() => close(f.path))}
            trailing={
              <span className="relative flex size-4 items-center justify-center">
                {isDirty(f) ? (
                  <StatusDot
                    tone="accent"
                    label="Unsaved"
                    className="absolute group-hover:hidden group-focus-visible:hidden"
                  />
                ) : null}
                <TabClose label={f.name} onClose={() => close(f.path)} />
              </span>
            }
          >
            <span className="max-w-40 truncate">{f.name}</span>
          </Tab>
        ))}
      </Tabs>

      <div className="flex h-8 shrink-0 items-center gap-2 border-b border-border px-3 text-xs">
        <Breadcrumb path={file.path.slice(repoPath.length + 1)} />
        <span className="ml-auto flex shrink-0 items-center gap-2 text-text-muted">
          {isDirty(file) ? (
            <>
              Unsaved <Kbd>⌘S</Kbd>
            </>
          ) : null}
          {markdown ? (
            <IconButton label={preview ? 'Hide preview' : 'Show preview'} active={preview} onClick={() => setPreview((v) => !v)}>
              <EyeIcon />
            </IconButton>
          ) : null}
        </span>
      </div>

      <div className="min-h-0 flex-1">
        {image ? (
          <ImagePreview key={file.path} filePath={file.path} repoPath={repoPath} />
        ) : (
          <div className="flex h-full min-h-0">
            <div className="min-h-0 min-w-0 flex-1">
              <CodeMirrorEditor file={file} repoPath={repoPath} />
            </div>
            {markdown && preview ? (
              <div className="min-h-0 flex-1 overflow-auto border-l border-border p-4">
                <PRMarkdown body={file.content} />
              </div>
            ) : null}
          </div>
        )}
      </div>
    </div>
  )
}

function Breadcrumb({ path }: { path: string }) {
  const parts = path.split('/')
  return (
    <nav aria-label="File path" title={path} className="flex min-w-0 items-center gap-1 text-text-muted">
      {parts.map((part, i) =>
        i === parts.length - 1 ? (
          <span key={i} className="shrink-0 text-text">
            {part}
          </span>
        ) : (
          <React.Fragment key={i}>
            <span className="truncate">{part}</span>
            <ChevronRightIcon size={12} />
          </React.Fragment>
        )
      )}
    </nav>
  )
}
