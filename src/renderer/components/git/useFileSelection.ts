import { useMemo, useState } from 'react'

/**
 * Click, Shift-click and Cmd-click over a list of files. The file whose diff is
 * open (`active`) is always part of the selection.
 */
export function useFileSelection({
  paths,
  active,
  show,
  multiple,
}: {
  paths: string[]
  active: string | null
  /** Opens a file's diff, which makes it the active one. */
  show: (path: string) => void
  multiple: boolean
}) {
  const [extra, setExtra] = useState<string[]>([])
  const [anchor, setAnchor] = useState<string | null>(null)

  // Files that left the list, or another commit's, don't count.
  const selected = useMemo(() => {
    const present = new Set(paths)
    return new Set([...(multiple ? extra : []), active].filter((p): p is string => p !== null && present.has(p)))
  }, [paths, extra, active, multiple])

  const pick = (path: string, others: Iterable<string>) => {
    setExtra([...others].filter((p) => p !== path))
    show(path)
  }

  const pickOnly = (path: string) => {
    setAnchor(path)
    pick(path, [])
  }

  const click = (e: { metaKey: boolean; ctrlKey: boolean; shiftKey: boolean }, path: string) => {
    if (multiple && e.shiftKey) {
      const from = paths.indexOf(anchor ?? active ?? path)
      const to = paths.indexOf(path)
      if (from !== -1) return pick(path, paths.slice(Math.min(from, to), Math.max(from, to) + 1))
    } else if (multiple && (e.metaKey || e.ctrlKey)) {
      setAnchor(path)
      if (!selected.has(path)) return pick(path, selected)
      const rest = [...selected].filter((p) => p !== path)
      // Something stays open, so the last one can't be taken out.
      if (rest.length === 0) return
      if (path === active) return pick(rest[0], rest)
      return setExtra(rest)
    }
    pickOnly(path)
  }

  return { selected, click, pickOnly }
}
