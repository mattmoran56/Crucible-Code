import type { PRFile } from '../../shared/types'

/** The files a unified diff touches, with their own line counts. */
export function parseDiffFiles(diff: string): PRFile[] {
  const files: PRFile[] = []
  let file: PRFile | null = null
  let inHunk = false
  for (const line of diff.split('\n')) {
    if (line.startsWith('diff --git ')) {
      const at = line.lastIndexOf(' b/')
      file = at === -1 ? null : { path: line.slice(at + 3), additions: 0, deletions: 0, status: 'modified' }
      if (file) files.push(file)
      inHunk = false
    } else if (!file) {
      continue
    } else if (line.startsWith('@@')) {
      inHunk = true
    } else if (inHunk) {
      if (line.startsWith('+')) file.additions++
      else if (line.startsWith('-')) file.deletions++
    } else if (line.startsWith('new file')) file.status = 'added'
    else if (line.startsWith('deleted file')) file.status = 'deleted'
    else if (line.startsWith('rename to')) file.status = 'renamed'
  }
  return files
}
