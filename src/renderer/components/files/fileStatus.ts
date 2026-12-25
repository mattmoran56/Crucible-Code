import type { Tone } from '../ui'

export type FileStatus = 'added' | 'modified' | 'deleted' | 'renamed'

const STATUS: Record<FileStatus, { letter: string; label: string; tone: Tone }> = {
  added: { letter: 'A', label: 'Added', tone: 'success' },
  modified: { letter: 'M', label: 'Modified', tone: 'neutral' },
  deleted: { letter: 'D', label: 'Deleted', tone: 'danger' },
  renamed: { letter: 'R', label: 'Renamed', tone: 'neutral' },
}

/** GitHub and git spell these differently ("removed", "changed"); anything else is a modification. */
export function toFileStatus(status: string): FileStatus {
  const s = status.toLowerCase()
  if (s === 'added' || s === 'copied') return 'added'
  if (s === 'deleted' || s === 'removed') return 'deleted'
  if (s === 'renamed') return 'renamed'
  return 'modified'
}

export const fileStatusInfo = (status: string) => STATUS[toFileStatus(status)]

export function splitPath(path: string): { name: string; dir: string } {
  const at = path.lastIndexOf('/')
  return at === -1 ? { name: path, dir: '' } : { name: path.slice(at + 1), dir: path.slice(0, at) }
}
