export interface ExpanderMeta {
  prevOldEnd: number
  prevNewEnd: number
  nextOldStart: number | null
  nextNewStart: number | null
  /** True if this expander is positioned after the last hunk (file may extend further). */
  isTail?: boolean
}

export interface DiffLine {
  type: 'header' | 'context' | 'add' | 'delete' | 'hunk' | 'expander'
  content: string
  oldLine?: number
  newLine?: number
  /** Sequential id of the hunk this line belongs to (hunk row included). */
  hunkId?: number
  /** Set on `expander` rows. */
  expander?: ExpanderMeta
}

export function parsePatch(patch: string): DiffLine[] {
  const sourceLines = patch.split('\n')
  // The newline that ends the patch, not an empty line of the file.
  if (sourceLines[sourceLines.length - 1] === '') sourceLines.pop()
  const result: DiffLine[] = []

  let oldLine = 0
  let newLine = 0
  let inDiff = false
  let hunkId = -1

  // Track the running end-of-hunk so we can synthesise expanders.
  let lastOldEnd = 0
  let lastNewEnd = 0
  let lastHadHunk = false
  // A new or deleted file is all in the patch: nothing more to show below.
  let wholeFile = false

  for (const line of sourceLines) {
    // Code lines always start with a space, + or -, so this can only be the
    // start of a second patch (staged then unstaged, or committed then edited).
    if (line.startsWith('diff --git ')) {
      inDiff = false
      lastHadHunk = false
    }
    if (line.startsWith('\\')) {
      // "\ No newline at end of file" is a remark, not a line.
      continue
    }
    if (line.startsWith('@@')) {
      const match = line.match(/@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/)
      const oldStart = match ? parseInt(match[1], 10) : 0
      const oldCount = match ? parseInt(match[2] ?? '1', 10) : 0
      const newStart = match ? parseInt(match[3], 10) : 0
      const newCount = match ? parseInt(match[4] ?? '1', 10) : 0

      // Emit an expander between the previous hunk (or file top) and this hunk.
      const prevOldEnd = lastHadHunk ? lastOldEnd : 0
      const prevNewEnd = lastHadHunk ? lastNewEnd : 0
      const gap = newStart - 1 - prevNewEnd
      if (gap > 0) {
        result.push({
          type: 'expander',
          content: '',
          expander: {
            prevOldEnd,
            prevNewEnd,
            nextOldStart: oldStart,
            nextNewStart: newStart,
          },
        })
      }

      wholeFile = (oldStart === 0 && oldCount === 0) || (newStart === 0 && newCount === 0)
      hunkId += 1
      inDiff = true
      oldLine = oldStart
      newLine = newStart
      lastOldEnd = oldStart + Math.max(oldCount, 1) - 1
      lastNewEnd = newStart + Math.max(newCount, 1) - 1
      lastHadHunk = true

      result.push({ type: 'hunk', content: line, hunkId })
    } else if (!inDiff) {
      result.push({ type: 'header', content: line })
    } else if (line.startsWith('+')) {
      result.push({ type: 'add', content: line.slice(1), newLine: newLine++, hunkId })
    } else if (line.startsWith('-')) {
      result.push({ type: 'delete', content: line.slice(1), oldLine: oldLine++, hunkId })
    } else {
      result.push({
        type: 'context',
        content: line.startsWith(' ') ? line.slice(1) : line,
        oldLine: oldLine++,
        newLine: newLine++,
        hunkId,
      })
    }
  }

  // Tail expander after the last hunk so users can extend down into the file.
  if (lastHadHunk && !wholeFile) {
    result.push({
      type: 'expander',
      content: '',
      expander: {
        prevOldEnd: lastOldEnd,
        prevNewEnd: lastNewEnd,
        nextOldStart: null,
        nextNewStart: null,
        isTail: true,
      },
    })
  }

  return result
}

export interface SplitRow {
  left: DiffLine | null
  right: DiffLine | null
}

/** Pairs each run of deletions with the additions that follow it. */
export function toSplitRows(lines: DiffLine[]): SplitRow[] {
  const rows: SplitRow[] = []
  let i = 0

  while (i < lines.length) {
    const line = lines[i]

    if (line.type === 'header' || line.type === 'hunk' || line.type === 'expander') {
      rows.push({ left: line, right: line })
      i++
    } else if (line.type === 'context') {
      rows.push({ left: line, right: line })
      i++
    } else if (line.type === 'delete') {
      const deletes: DiffLine[] = []
      while (i < lines.length && lines[i].type === 'delete') {
        deletes.push(lines[i])
        i++
      }
      const adds: DiffLine[] = []
      while (i < lines.length && lines[i].type === 'add') {
        adds.push(lines[i])
        i++
      }
      const maxLen = Math.max(deletes.length, adds.length)
      for (let j = 0; j < maxLen; j++) {
        rows.push({
          left: j < deletes.length ? deletes[j] : null,
          right: j < adds.length ? adds[j] : null,
        })
      }
    } else if (line.type === 'add') {
      rows.push({ left: null, right: line })
      i++
    } else {
      i++
    }
  }

  return rows
}

export interface DisplayOptions {
  expandedNewLines: Set<number> | undefined
  blobLines: string[] | null
  collapsedHunks: Set<number>
}

/** What to draw: headers dropped, expanded context spliced in, collapsed hunks folded away. */
export function buildDisplayLines(parsed: DiffLine[], opts: DisplayOptions): DiffLine[] {
  const out: DiffLine[] = []
  const { expandedNewLines, blobLines, collapsedHunks } = opts

  for (const line of parsed) {
    if (line.type === 'expander' && line.expander) {
      const { prevOldEnd, prevNewEnd, nextNewStart, isTail } = line.expander
      const upperBound = isTail
        ? blobLines?.length ?? prevNewEnd
        : (nextNewStart ?? prevNewEnd + 1) - 1

      if (upperBound <= prevNewEnd) {
        // Until the file is loaded there may be more below; once it is, there isn't.
        if (!blobLines) out.push(line)
        continue
      }

      let cursor = prevNewEnd + 1
      const isExpanded = (n: number) => expandedNewLines?.has(n)
      while (cursor <= upperBound) {
        if (isExpanded(cursor) && blobLines && cursor - 1 < blobLines.length) {
          const newLine = cursor
          const oldLine = prevOldEnd + (cursor - prevNewEnd)
          out.push({
            type: 'context',
            content: blobLines[newLine - 1] ?? '',
            oldLine,
            newLine,
          })
          cursor++
        } else {
          // Find run of unexpanded lines
          let runEnd = cursor
          while (runEnd <= upperBound && !isExpanded(runEnd)) runEnd++
          out.push({
            type: 'expander',
            content: '',
            expander: {
              prevOldEnd: prevOldEnd + (cursor - prevNewEnd - 1),
              prevNewEnd: cursor - 1,
              nextOldStart: isTail ? null : line.expander.nextOldStart,
              nextNewStart: isTail ? null : runEnd, // first not-yet-expanded boundary
              isTail,
            },
          })
          cursor = runEnd
        }
      }
      continue
    }

    // The viewer has its own file header.
    if (line.type === 'header') continue

    if (line.hunkId != null && line.type !== 'hunk' && collapsedHunks.has(line.hunkId)) {
      continue
    }
    out.push(line)
  }

  return out
}

/** Lines added and removed across the whole patch. */
export function patchStat(lines: DiffLine[]): { additions: number; deletions: number } {
  let additions = 0
  let deletions = 0
  for (const { type } of lines) {
    if (type === 'add') additions += 1
    else if (type === 'delete') deletions += 1
  }
  return { additions, deletions }
}

/** Why a patch has no lines to show. */
export function emptyPatchReason(lines: DiffLine[]): string {
  const has = (start: string) => lines.some((l) => l.type === 'header' && l.content.startsWith(start))
  if (has('Binary files') || has('GIT binary patch')) return 'Binary file, nothing to compare as text'
  if (has('rename from')) return 'Renamed without changes'
  if (has('new file mode')) return 'New, empty file'
  if (has('deleted file mode')) return 'Deleted, was empty'
  if (has('old mode')) return 'Only its permissions changed'
  return 'No changes in this file'
}
