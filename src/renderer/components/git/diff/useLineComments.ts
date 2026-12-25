import { useCallback, useMemo, useRef, useState } from 'react'
import type { PRComment, PRReviewThread } from '../../../../shared/types'

export type Side = 'LEFT' | 'RIGHT'
export type RangePosition = 'none' | 'first' | 'middle' | 'last' | 'only'
/** Reject to keep the form open with its text. */
export type AddComment = (startLine: number, endLine: number, side: Side, body: string) => void | Promise<void>

export interface CommentRange {
  startLine: number
  endLine: number
  side: Side
}

/** Pressing a line's + and dragging picks the lines a new comment is about. */
export function useCommentRange(onAddComment?: AddComment) {
  const [dragRange, setDragRange] = useState<{ start: number; end: number; side: Side } | null>(null)
  const [commentRange, setCommentRange] = useState<CommentRange | null>(null)
  const isDragging = useRef(false)

  const startDrag = useCallback(
    (lineNum: number, side: Side) => {
      if (!onAddComment) return
      isDragging.current = true
      setDragRange({ start: lineNum, end: lineNum, side })
      setCommentRange(null)
      document.addEventListener(
        'mouseup',
        () => {
          isDragging.current = false
          setDragRange((prev) => {
            if (prev) {
              setCommentRange({
                startLine: Math.min(prev.start, prev.end),
                endLine: Math.max(prev.start, prev.end),
                side: prev.side,
              })
            }
            return null
          })
        },
        { once: true }
      )
    },
    [onAddComment]
  )

  const extendDrag = useCallback((lineNum: number, side: Side) => {
    if (!isDragging.current) return
    setDragRange((prev) => (!prev || prev.side !== side ? prev : { ...prev, end: lineNum }))
  }, [])

  const picked = dragRange
    ? { lo: Math.min(dragRange.start, dragRange.end), hi: Math.max(dragRange.start, dragRange.end), side: dragRange.side }
    : commentRange
      ? { lo: commentRange.startLine, hi: commentRange.endLine, side: commentRange.side }
      : null

  const rangePosition = (lineNum: number | undefined, side: Side): RangePosition => {
    if (!picked || lineNum == null || picked.side !== side) return 'none'
    const { lo, hi } = picked
    if (lineNum < lo || lineNum > hi) return 'none'
    if (lo === hi) return 'only'
    return lineNum === lo ? 'first' : lineNum === hi ? 'last' : 'middle'
  }

  const cancelComment = useCallback(() => setCommentRange(null), [])

  const submitComment = useCallback(
    async (body: string) => {
      if (!commentRange || !onAddComment) return
      await onAddComment(commentRange.startLine, commentRange.endLine, commentRange.side, body)
      // Lines picked while this was sending have a form of their own.
      setCommentRange((current) => (current === commentRange ? null : current))
    },
    [commentRange, onAddComment]
  )

  return { commentRange, startDrag, extendDrag, rangePosition, cancelComment, submitComment }
}

export interface LineNotes {
  threads: PRReviewThread[]
  /** Comments that belong to no loaded thread. */
  orphans: PRComment[]
}

const lineKey = (line: number, side: Side) => `${line}:${side}`

/** Review threads and loose comments, by the line they hang from. */
export function useLineNotes(comments: PRComment[], threads: PRReviewThread[], filePath: string) {
  const byLine = useMemo(() => {
    const map = new Map<string, LineNotes>()
    const at = (line: number, side: Side) => {
      const key = lineKey(line, side)
      let notes = map.get(key)
      if (!notes) map.set(key, (notes = { threads: [], orphans: [] }))
      return notes
    }
    const claimed = new Set<number>()
    for (const t of threads) {
      if (t.path !== filePath || t.line == null) continue
      at(t.line, t.side ?? 'RIGHT').threads.push(t)
      for (const c of t.comments) claimed.add(c.id)
    }
    for (const c of comments) {
      if (c.path !== filePath || c.line == null || claimed.has(c.id)) continue
      at(c.line, c.side || 'RIGHT').orphans.push(c)
    }
    return map
  }, [comments, threads, filePath])

  return (line: number | undefined, side: Side): LineNotes | undefined =>
    line == null ? undefined : byLine.get(lineKey(line, side))
}
