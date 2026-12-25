import React, { useState } from 'react'
import type { Meta, StoryObj } from '@storybook/react'
import { DiffStat, FileName, FileStatusBadge, FileTree } from '.'

const FILES = [
  { path: 'src/renderer/components/git/DiffViewer.tsx', status: 'modified', additions: 120, deletions: 640 },
  { path: 'src/renderer/components/files/FileTree.tsx', status: 'added', additions: 196, deletions: 0 },
  { path: 'src/renderer/lib/images.ts', status: 'renamed', additions: 3, deletions: 1 },
  { path: 'src/renderer/lib/old.ts', status: 'deleted', additions: 0, deletions: 42 },
  { path: 'README.md', status: 'modified', additions: 2, deletions: 2 },
]

const meta: Meta = { title: 'UI/Files' }
export default meta

/** How a file looks in a flat list: status, name, directory, counts. */
export const Rows: StoryObj = {
  render: () => (
    <div className="w-80 rounded-lg border border-border bg-bg p-1">
      {FILES.map((f) => (
        <div key={f.path} className="flex h-7 items-center gap-2 px-2 text-sm">
          <FileStatusBadge status={f.status} />
          <FileName path={f.path} />
          <DiffStat additions={f.additions} deletions={f.deletions} className="ml-auto" />
        </div>
      ))}
    </div>
  ),
}

export const Tree: StoryObj = {
  render: function TreeStory() {
    const [selected, setSelected] = useState<string | null>(FILES[0].path)
    const [viewed, setViewed] = useState(() => new Set(['README.md']))
    return (
      <div className="flex w-80 flex-col rounded-lg border border-border bg-bg">
        <FileTree
          files={FILES}
          selectedFilePath={selected}
          onSelectFile={setSelected}
          viewedFiles={viewed}
          unresolvedFiles={new Set(['src/renderer/lib/images.ts'])}
          onToggleViewed={(path) =>
            setViewed((prev) => {
              const next = new Set(prev)
              if (!next.delete(path)) next.add(path)
              return next
            })
          }
        />
      </div>
    )
  },
}
