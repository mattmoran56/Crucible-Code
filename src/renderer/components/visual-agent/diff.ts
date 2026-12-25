// The line diffs a file-editing tool call describes.

import type { ToolEvent } from './transcript'

export interface DiffLine {
  type: 'add' | 'del' | 'ctx'
  text: string
}

const MAX_LCS = 400

/** Line-level diff of two strings (LCS; falls back to all-removed/all-added when large). */
export const lineDiff = (before: string, after: string): DiffLine[] => {
  const a = before === '' ? [] : before.split('\n')
  const b = after === '' ? [] : after.split('\n')
  if (a.length > MAX_LCS || b.length > MAX_LCS) {
    return [...a.map((text) => ({ type: 'del' as const, text })), ...b.map((text) => ({ type: 'add' as const, text }))]
  }
  const n = a.length
  const m = b.length
  const dp: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0))
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1])
    }
  }
  const out: DiffLine[] = []
  let i = 0
  let j = 0
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      out.push({ type: 'ctx', text: a[i] })
      i++
      j++
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      out.push({ type: 'del', text: a[i++] })
    } else {
      out.push({ type: 'add', text: b[j++] })
    }
  }
  while (i < n) out.push({ type: 'del', text: a[i++] })
  while (j < m) out.push({ type: 'add', text: b[j++] })
  return out
}

export const str = (value: unknown): string => (typeof value === 'string' ? value : '')
export const record = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {}

/** The diff a file-editing tool call describes, or null for any other tool. */
export const diffOf = (call: ToolEvent): DiffLine[] | null => {
  const input = record(call.input)
  if (call.name === 'Edit') return lineDiff(str(input.old_string), str(input.new_string))
  if (call.name === 'MultiEdit' && Array.isArray(input.edits)) {
    return input.edits.flatMap((edit, index) => {
      const held = record(edit)
      const lines = lineDiff(str(held.old_string), str(held.new_string))
      return index > 0 ? [{ type: 'ctx' as const, text: '⋯' }, ...lines] : lines
    })
  }
  if (call.name === 'Write') return lineDiff('', str(input.content))
  return null
}
