import React, { useMemo, useState } from 'react'
import { IconButton } from '../ui'
import { CommentIcon, EyeIcon, FolderIcon, FolderOpenIcon } from '../ui/icons'
import type { PRFile } from '../../../shared/types'
import { DiffStat, FileStatusBadge } from './FileParts'
import { TreeRow, onTreeKeyDown } from './TreeRow'

interface TreeNode {
  name: string
  path: string
  children: TreeNode[]
  file?: PRFile
}

export interface FileTreeRow extends TreeNode {
  depth: number
}

/** Folders first, then files, alphabetical; a folder holding only a folder is folded into it. */
export function buildFileTree(files: PRFile[]): TreeNode[] {
  const root: TreeNode = { name: '', path: '', children: [] }
  for (const file of files) {
    const parts = file.path.split('/')
    let node = root
    parts.forEach((name, i) => {
      const isFile = i === parts.length - 1
      let child = node.children.find((c) => c.name === name && !c.file === !isFile)
      if (!child) {
        child = { name, path: parts.slice(0, i + 1).join('/'), children: [], file: isFile ? file : undefined }
        node.children.push(child)
      }
      node = child
    })
  }

  const tidy = (node: TreeNode): TreeNode => {
    let { name, path, children } = node
    while (name && children.length === 1 && !children[0].file) {
      name = `${name}/${children[0].name}`
      path = children[0].path
      children = children[0].children
    }
    return {
      name,
      path,
      file: node.file,
      children: children
        .map(tidy)
        .sort((a, b) => (!a.file !== !b.file ? (a.file ? 1 : -1) : a.name.localeCompare(b.name))),
    }
  }
  return tidy(root).children
}

function flatten(nodes: TreeNode[], collapsed: Set<string>, depth = 0): FileTreeRow[] {
  return nodes.flatMap((node) => [
    { ...node, depth },
    ...(node.file || collapsed.has(node.path) ? [] : flatten(node.children, collapsed, depth + 1)),
  ])
}

export interface FileTreeProps {
  files: PRFile[]
  selectedFilePath: string | null
  onSelectFile: (path: string) => void
  /** With `onToggleViewed`, each file gets a "viewed" toggle. */
  viewedFiles?: Set<string>
  onToggleViewed?: (path: string) => void
  unresolvedFiles?: Set<string>
  label?: string
}

/** The changed files of a pull request or comparison, as a tree. */
export function FileTree({
  files,
  selectedFilePath,
  onSelectFile,
  viewedFiles,
  onToggleViewed,
  unresolvedFiles,
  label = 'Changed files',
}: FileTreeProps) {
  const tree = useMemo(() => buildFileTree(files), [files])
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set())
  const [focused, setFocused] = useState<string | null>(null)
  const rows = useMemo(() => flatten(tree, collapsed), [tree, collapsed])

  // One tab stop for the whole tree.
  const has = (path: string | null) => path !== null && rows.some((r) => r.path === path)
  const tabStop = has(focused) ? focused : has(selectedFilePath) ? selectedFilePath : rows[0]?.path

  const toggle = (path: string) =>
    setCollapsed((prev) => {
      const next = new Set(prev)
      if (!next.delete(path)) next.add(path)
      return next
    })

  return (
    <div role="tree" aria-label={label} onKeyDown={onTreeKeyDown} className="min-h-0 flex-1 overflow-y-auto py-1">
      {rows.map(({ path, name, depth, file }) => {
        const common = {
          depth,
          tabIndex: path === tabStop ? 0 : -1,
          onFocus: () => setFocused(path),
        }
        if (!file) {
          const open = !collapsed.has(path)
          const Icon = open ? FolderOpenIcon : FolderIcon
          return (
            <TreeRow key={`${path}/`} {...common} expanded={open} onClick={() => toggle(path)} title={path}>
              <Icon className="text-text-muted" />
              <span className="truncate text-text-muted">{name}</span>
            </TreeRow>
          )
        }
        const viewed = viewedFiles?.has(path) ?? false
        return (
          <TreeRow
            key={path}
            {...common}
            selected={path === selectedFilePath}
            onClick={() => onSelectFile(path)}
            title={path}
            trailing={
              <>
                <DiffStat additions={file.additions} deletions={file.deletions} />
                {onToggleViewed ? (
                  <IconButton
                    label={viewed ? `Mark ${path} as unviewed` : `Mark ${path} as viewed`}
                    className={
                      viewed
                        ? 'text-accent'
                        : 'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100'
                    }
                    onClick={(e) => {
                      e.stopPropagation()
                      onToggleViewed(path)
                    }}
                  >
                    <EyeIcon />
                  </IconButton>
                ) : null}
              </>
            }
          >
            <FileStatusBadge status={file.status} />
            <span className={viewed ? 'truncate text-text-muted' : 'truncate'}>{name}</span>
            {unresolvedFiles?.has(path) ? (
              <CommentIcon size={12} className="text-warning" aria-label="Has unresolved comments" />
            ) : null}
          </TreeRow>
        )
      })}
    </div>
  )
}
