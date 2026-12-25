/**
 * The part of a multi-file diff about one file, matched on its path after the
 * change. A file can appear twice (committed, then edited again): both parts
 * are kept, in order.
 */
export function extractFileDiff(fullDiff: string, filePath: string): string {
  if (!filePath) return ''
  const suffix = ` b/${filePath}`
  let capture = false
  const result: string[] = []
  for (const line of fullDiff.split('\n')) {
    if (line.startsWith('diff --git ')) capture = line.trimEnd().endsWith(suffix)
    if (capture) result.push(line)
  }
  return result.join('\n')
}
