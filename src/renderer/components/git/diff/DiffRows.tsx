import React, { useMemo } from 'react'
import { useVirtualizer } from '@tanstack/react-virtual'
import type { TokenMap } from '../../../hooks/useDiffHighlighting'
import type { PRComment, PRReviewThread } from '../../../../shared/types'
import { Code, CommentHandle, HunkRow, LINE_TINT, LineNumber, Notes, lineSign, type NoteHandlers } from './DiffParts'
import { ExpanderRow, type OnExpand } from './ExpanderRow'
import type { DiffMode } from './diffMode'
import { toSplitRows, type DiffLine, type SplitRow } from './parsePatch'
import { useCommentRange, useLineNotes, type AddComment, type Side } from './useLineComments'

export interface DiffRowsProps extends NoteHandlers {
  mode: DiffMode
  lines: DiffLine[]
  filePath: string
  tokenMap: TokenMap | null
  comments: PRComment[]
  threads: PRReviewThread[]
  onAddComment?: AddComment
  onExpand?: OnExpand
  expandEnabled: boolean
  collapsedHunks: Set<number>
  onToggleHunk: (id: number) => void
  scrollRef: React.RefObject<HTMLDivElement | null>
}

const canComment = (line: DiffLine) => line.type === 'add' || line.type === 'delete' || line.type === 'context'

/** The lines of a diff, virtualised, in one column or two. */
export function DiffRows({
  mode,
  lines,
  filePath,
  tokenMap,
  comments,
  threads,
  onAddComment,
  onExpand,
  expandEnabled,
  collapsedHunks,
  onToggleHunk,
  scrollRef,
  ...handlers
}: DiffRowsProps) {
  const split = mode === 'split'
  const rows = useMemo<SplitRow[]>(
    () => (split ? toSplitRows(lines) : lines.map((line) => ({ left: line, right: line }))),
    [lines, split]
  )
  const range = useCommentRange(onAddComment)
  const notesAt = useLineNotes(comments, threads, filePath)

  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => 20,
    overscan: 20,
    measureElement: (el) => el.getBoundingClientRect().height,
  })

  const handle = (line: DiffLine, lineNum: number | undefined, side: Side) =>
    onAddComment && lineNum != null && canComment(line) ? (
      <CommentHandle
        lineNum={lineNum}
        side={side}
        position={range.rangePosition(lineNum, side)}
        onStart={range.startDrag}
      />
    ) : (
      <span className="w-5 shrink-0" />
    )

  const code = (line: DiffLine) => <Code tokens={tokenMap?.get(line)} content={line.content} />

  const tint = (line: DiffLine, lineNum: number | undefined, side: Side) =>
    range.rangePosition(lineNum, side) === 'none' ? LINE_TINT[line.type] : 'bg-accent-subtle'

  const notes = (lineNum: number | undefined, side: Side) => {
    const found = notesAt(lineNum, side)
    const { commentRange } = range
    const form = commentRange && commentRange.side === side && commentRange.endLine === lineNum ? commentRange : null
    return found || form ? (
      <Notes
        notes={found}
        form={form}
        onSubmit={range.submitComment}
        onCancel={range.cancelComment}
        handlers={handlers}
      />
    ) : null
  }

  const unifiedRow = (line: DiffLine) => {
    const side: Side = line.type === 'delete' ? 'LEFT' : 'RIGHT'
    const lineNum = line.newLine ?? line.oldLine
    return (
      <>
        <div
          className={`group flex leading-5 ${tint(line, lineNum, side)}`}
          onMouseEnter={() => lineNum != null && range.extendDrag(lineNum, side)}
        >
          {handle(line, lineNum, side)}
          <LineNumber value={line.oldLine} />
          <LineNumber value={line.newLine} />
          {lineSign(line)}
          {code(line)}
        </div>
        {notes(lineNum, side)}
      </>
    )
  }

  const splitCell = (line: DiffLine | null, side: Side) => {
    const edge = side === 'LEFT' ? 'border-r border-border' : ''
    if (!line) return <div className={`w-1/2 bg-bg-secondary ${edge}`} />
    const lineNum = side === 'LEFT' ? line.oldLine : line.newLine
    return (
      <div
        className={`group flex w-1/2 ${edge} ${tint(line, lineNum, side)}`}
        onMouseEnter={() => lineNum != null && range.extendDrag(lineNum, side)}
      >
        {handle(line, lineNum, side)}
        <LineNumber value={lineNum} />
        {lineSign(line)}
        {code(line)}
      </div>
    )
  }

  const splitRow = ({ left, right }: SplitRow) => {
    const leftNotes = notes(left?.oldLine, 'LEFT')
    const rightNotes = notes(right?.newLine, 'RIGHT')
    return (
      <>
        <div className="flex leading-5">
          {splitCell(left, 'LEFT')}
          {splitCell(right, 'RIGHT')}
        </div>
        {leftNotes || rightNotes ? (
          <div className="flex">
            <div className="w-1/2 border-r border-border">{leftNotes}</div>
            <div className="w-1/2">{rightNotes}</div>
          </div>
        ) : null}
      </>
    )
  }

  const content = (row: SplitRow) => {
    const line = (row.right ?? row.left)!
    if (line.expander) {
      return onExpand ? <ExpanderRow meta={line.expander} onExpand={onExpand} enabled={expandEnabled} /> : null
    }
    if (line.type === 'hunk') {
      const id = line.hunkId!
      return <HunkRow content={line.content} collapsed={collapsedHunks.has(id)} onToggle={() => onToggleHunk(id)} />
    }
    return split ? splitRow(row) : unifiedRow(line)
  }

  return (
    <div className="relative" style={{ height: virtualizer.getTotalSize() }}>
      {virtualizer.getVirtualItems().map(({ index, start }) => {
        const row = rows[index]
        const line = (row.right ?? row.left)!
        return (
          <div
            key={index}
            ref={virtualizer.measureElement}
            data-index={index}
            data-line-type={line.expander ? undefined : line.type}
            data-old-line={row.left?.oldLine}
            data-new-line={row.right?.newLine}
            className="absolute left-0 top-0 w-full"
            style={{ transform: `translateY(${start}px)` }}
          >
            {content(row)}
          </div>
        )
      })}
    </div>
  )
}
