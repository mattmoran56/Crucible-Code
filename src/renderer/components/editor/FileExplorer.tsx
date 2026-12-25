import React, { useState } from 'react'
import { cn } from '../../lib/cn'
import type { FileEntry } from '../../../shared/types'
import { useEditorStore } from '../../stores/editorStore'
import { useToastStore } from '../../stores/toastStore'
import { TreeRow, onTreeKeyDown, treeIndent } from '../files'
import {
  ConfirmDialog,
  EmptyState,
  IconButton,
  PanelHeader,
  TextInput,
  useContextMenu,
  type ContextMenuItem,
} from '../ui'
import { FileIcon, FilePlusIcon, FolderIcon, FolderOpenIcon } from '../ui/icons'
import { useFileTree } from './useFileTree'

const DRAG_MIME = 'application/x-file-tree'

const toastError = (err: unknown) =>
  useToastStore.getState().addToast('error', err instanceof Error ? err.message : String(err))

export function FileExplorer({ repoPath }: { repoPath: string }) {
  const { activeFilePath, openFile } = useEditorStore()
  const tree = useFileTree(repoPath, (path) => void useEditorStore.getState().handleExternalChange(path, repoPath))
  const [focused, setFocused] = useState<string | null>(null)
  const [creatingIn, setCreatingIn] = useState<string | null>(null)
  const [dropTarget, setDropTarget] = useState<string | null>(null)
  const [deleting, setDeleting] = useState<string | null>(null)
  const { onContextMenu, menu } = useContextMenu()

  const rows = tree.rows ?? []
  const has = (path: string | null) => rows.some((r) => r.entry.path === path)
  const tabStop = has(focused) ? focused : has(activeFilePath) ? activeFilePath : rows[0]?.entry.path
  const relative = (path: string) => (path.startsWith(`${repoPath}/`) ? path.slice(repoPath.length + 1) : path)

  const activate = ({ path, isDirectory }: FileEntry) => {
    if (isDirectory) tree.expand(path, !tree.isExpanded(path))
    else void openFile(path, repoPath)
  }

  const startCreate = (dir: string) => {
    tree.expand(dir)
    setCreatingIn(dir)
  }

  const create = async (dir: string, name: string) => {
    setCreatingIn(null)
    if (!name.trim()) return
    await useEditorStore.getState().createNewFile(`${dir}/${name.trim()}`, repoPath)
    await tree.load(dir)
  }

  const move = async (from: string, dir: string) => {
    const to = `${dir}/${from.split('/').pop()}`
    if (to === from) return
    try {
      await window.api.file.move(from, to, repoPath)
      await Promise.all([tree.load(tree.parentOf(from)), tree.load(dir)])
      const { openFiles, closeFile, forceOpenFile } = useEditorStore.getState()
      if (openFiles.some((f) => f.path === from)) {
        await closeFile(from)
        await forceOpenFile(to, repoPath)
      }
    } catch (err) {
      toastError(err)
    }
  }

  const remove = async (path: string) => {
    setDeleting(null)
    try {
      await window.api.file.trash(path, repoPath)
      await useEditorStore.getState().closeFile(path)
      await tree.load(tree.parentOf(path))
    } catch (err) {
      toastError(err)
    }
  }

  const itemsFor = (entry: FileEntry): ContextMenuItem[] => [
    entry.isDirectory
      ? { label: 'New file in folder', onClick: () => startCreate(entry.path) }
      : { label: 'Open', onClick: () => activate(entry) },
    { label: 'Copy relative path', onClick: () => void navigator.clipboard.writeText(relative(entry.path)) },
    { label: 'Copy absolute path', onClick: () => void navigator.clipboard.writeText(entry.path) },
    {
      label: 'Reveal in Finder',
      onClick: () => void window.api.git.revealFile(entry.path),
      separatorAfter: !entry.isDirectory,
    },
    ...(entry.isDirectory
      ? []
      : [{ label: 'Delete file', variant: 'danger' as const, onClick: () => setDeleting(entry.path) }]),
  ]

  const dropProps = (dir: string) => ({
    onDragOver: (e: React.DragEvent) => {
      if (!e.dataTransfer.types.includes(DRAG_MIME)) return
      e.preventDefault()
      e.stopPropagation()
      e.dataTransfer.dropEffect = 'move'
      setDropTarget(dir)
    },
    onDragLeave: () => setDropTarget(null),
    onDrop: (e: React.DragEvent) => {
      e.preventDefault()
      e.stopPropagation()
      setDropTarget(null)
      const from = e.dataTransfer.getData(DRAG_MIME)
      if (from) void move(from, dir)
    },
  })

  const newFileRow = (dir: string, depth: number) =>
    creatingIn === dir ? (
      <NewFileRow depth={depth} onSubmit={(name) => void create(dir, name)} onCancel={() => setCreatingIn(null)} />
    ) : null

  return (
    <div className="flex h-full flex-col bg-bg-secondary">
      <PanelHeader
        title="Files"
        actions={
          <IconButton label="New file" onClick={() => startCreate(repoPath)}>
            <FilePlusIcon />
          </IconButton>
        }
      />
      <div
        role="tree"
        aria-label="Files"
        onKeyDown={onTreeKeyDown}
        className={cn('min-h-0 flex-1 overflow-y-auto py-1', dropTarget === repoPath && 'bg-accent-subtle')}
        {...dropProps(repoPath)}
      >
        {newFileRow(repoPath, 0)}
        {tree.rows?.length === 0 && creatingIn !== repoPath ? (
          <EmptyState compact icon={FileIcon} title="No files here" />
        ) : null}
        {rows.map(({ entry, depth }) => {
          const { path, name, isDirectory } = entry
          const open = isDirectory && tree.isExpanded(path)
          const Icon = !isDirectory ? FileIcon : open ? FolderOpenIcon : FolderIcon
          return (
            <React.Fragment key={path}>
              <TreeRow
                depth={depth}
                selected={path === activeFilePath}
                expanded={isDirectory ? open : undefined}
                aria-label={name}
                data-tree-path={path}
                tabIndex={path === tabStop ? 0 : -1}
                onFocus={() => setFocused(path)}
                onClick={() => activate(entry)}
                onContextMenu={(e) => onContextMenu(e, itemsFor(entry))}
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.setData(DRAG_MIME, path)
                  e.dataTransfer.effectAllowed = 'move'
                }}
                {...(isDirectory ? dropProps(path) : {})}
                className={dropTarget === path ? 'bg-accent-subtle' : undefined}
                trailing={
                  isDirectory ? (
                    <IconButton
                      label={`New file in ${name}`}
                      tabIndex={-1}
                      className="opacity-0 group-hover:opacity-100 group-focus-within:opacity-100"
                      onClick={(e) => {
                        e.stopPropagation()
                        startCreate(path)
                      }}
                    >
                      <FilePlusIcon size={12} />
                    </IconButton>
                  ) : undefined
                }
              >
                <Icon className="text-text-muted" />
                <span className="truncate">{name}</span>
              </TreeRow>
              {open ? newFileRow(path, depth + 1) : null}
              {open && tree.isEmpty(path) && creatingIn !== path ? (
                <p className="flex h-7 items-center text-xs text-text-muted" style={{ paddingLeft: treeIndent(depth + 1, 'text') }}>
                  Empty folder
                </p>
              ) : null}
            </React.Fragment>
          )
        })}
      </div>
      {menu}
      <ConfirmDialog
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        action="Delete file"
        onConfirm={() => {
          if (deleting) void remove(deleting)
        }}
      >
        <span className="break-all font-mono text-text">{deleting ? relative(deleting) : ''}</span> will move to the
        trash, with any edits you haven't committed.
      </ConfirmDialog>
    </div>
  )
}

function NewFileRow({
  depth,
  onSubmit,
  onCancel,
}: {
  depth: number
  onSubmit: (name: string) => void
  onCancel: () => void
}) {
  const [name, setName] = useState('')
  return (
    <div className="flex h-7 items-center gap-1.5 pr-2" style={{ paddingLeft: treeIndent(depth, 'text') }}>
      <FileIcon className="text-text-muted" />
      <TextInput
        autoFocus
        aria-label="Name of the new file"
        placeholder="filename.ts"
        value={name}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => {
          e.stopPropagation()
          if (e.key === 'Enter') onSubmit(name)
          if (e.key === 'Escape') onCancel()
        }}
        onBlur={onCancel}
        className="h-6 px-1.5"
      />
    </div>
  )
}
