import { useCallback, useEffect, useRef, useState } from 'react'
import type { FileEntry } from '../../../shared/types'

const parentOf = (path: string) => path.slice(0, path.lastIndexOf('/'))

export interface FileTreeRow {
  entry: FileEntry
  depth: number
}

/** The folders opened so far under `root`, kept up to date with the disk. */
export function useFileTree(root: string, onFileChanged: (path: string) => void) {
  const [folders, setFolders] = useState<ReadonlyMap<string, FileEntry[]>>(new Map())
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set())
  const loaded = useRef(folders)
  loaded.current = folders
  const changed = useRef(onFileChanged)
  changed.current = onFileChanged

  const load = useCallback(async (dir: string) => {
    const entries = await window.api.file.listDir(dir).catch(() => null)
    if (entries) setFolders((prev) => new Map(prev).set(dir, entries))
  }, [])

  useEffect(() => {
    setFolders(new Map())
    setExpanded(new Set())
    void load(root)
    void window.api.file.watch(root)
    const stop = window.api.file.onChanged((path) => {
      changed.current(path)
      const dir = parentOf(path)
      if (loaded.current.has(dir)) void load(dir)
    })
    return () => {
      stop()
      void window.api.file.unwatch(root)
    }
  }, [root, load])

  const expand = (dir: string, open = true) => {
    setExpanded((prev) => {
      const next = new Set(prev)
      if (open) next.add(dir)
      else next.delete(dir)
      return next
    })
    if (open && dir !== root && !folders.has(dir)) void load(dir)
  }

  const rowsIn = (dir: string, depth: number): FileTreeRow[] =>
    (folders.get(dir) ?? []).flatMap((entry) => [
      { entry, depth },
      ...(entry.isDirectory && expanded.has(entry.path) ? rowsIn(entry.path, depth + 1) : []),
    ])

  return {
    /** Null until the root has been read. */
    rows: folders.has(root) ? rowsIn(root, 0) : null,
    isExpanded: (dir: string) => expanded.has(dir),
    isEmpty: (dir: string) => folders.get(dir)?.length === 0,
    expand,
    load,
    parentOf,
  }
}
