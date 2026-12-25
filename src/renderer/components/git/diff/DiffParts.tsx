import React, { useState } from 'react'
import type { ThemedToken } from 'shiki'
import { Banner, Button, Kbd, Pressable, TextArea } from '../../ui'
import { ChevronRightIcon } from '../../ui/icons'
import { InlineThread, OrphanComment } from '../../pullrequests/InlineThread'
import type { DiffLine } from './parsePatch'
import type { CommentRange, LineNotes, RangePosition, Side } from './useLineComments'

/*
 * These render once per visible line: plain elements and constant class names,
 * no components with state, no class merging.
 */

export const LINE_TINT: Record<DiffLine['type'], string> = {
  add: 'bg-success-subtle',
  delete: 'bg-danger-subtle',
  context: '',
  header: '',
  hunk: '',
  expander: '',
}

const SIGN: Partial<Record<DiffLine['type'], React.ReactNode>> = {
  add: <span className="w-5 shrink-0 select-none text-center text-success">+</span>,
  delete: <span className="w-5 shrink-0 select-none text-center text-danger">−</span>,
}
const NO_SIGN = <span className="w-5 shrink-0" />

export const lineSign = (line: DiffLine | null) => (line && SIGN[line.type]) ?? NO_SIGN

export function LineNumber({ value }: { value: number | undefined }) {
  return (
    <span className="w-10 shrink-0 select-none pr-2 text-right tabular-nums text-text-muted">{value ?? ''}</span>
  )
}

export function Code({ tokens, content }: { tokens?: ThemedToken[]; content: string }) {
  return (
    <pre className="min-w-0 flex-1 whitespace-pre-wrap break-all px-2">
      {tokens && tokens.length > 0
        ? tokens.map((token, i) => (
            <span key={i} style={{ color: token.color }}>
              {token.content}
            </span>
          ))
        : content}
    </pre>
  )
}

/** The + beside a line: press to comment on it, drag to take in more lines. */
export function CommentHandle({
  lineNum,
  side,
  position,
  onStart,
}: {
  lineNum: number
  side: Side
  position: RangePosition
  onStart: (lineNum: number, side: Side) => void
}) {
  const inRange = position !== 'none'
  return (
    <span
      className={`relative flex w-5 shrink-0 select-none items-center justify-center text-base font-semibold text-accent ${
        inRange ? '' : 'opacity-0 group-hover:opacity-100'
      }`}
      onMouseDown={(e) => {
        e.preventDefault()
        onStart(lineNum, side)
      }}
      title="Add comment (drag to select lines)"
    >
      {inRange && position !== 'only' ? (
        <span
          className={`absolute w-0.5 bg-accent ${
            position === 'first' ? 'bottom-0 top-1/2' : position === 'last' ? 'bottom-1/2 top-0' : 'inset-y-0'
          }`}
        />
      ) : null}
      {inRange ? <span className="relative size-2.5 rounded-full bg-accent" /> : '+'}
    </span>
  )
}

export function HunkRow({
  content,
  collapsed,
  onToggle,
}: {
  content: string
  collapsed: boolean
  onToggle: () => void
}) {
  return (
    <Pressable
      aria-expanded={!collapsed}
      title={collapsed ? 'Expand hunk' : 'Collapse hunk'}
      onClick={onToggle}
      className="flex min-h-6 w-full items-center gap-2 rounded-none bg-bg-secondary px-1 text-xs text-text-muted hover:text-text"
    >
      <ChevronRightIcon size={12} className={`transition-transform ${collapsed ? '' : 'rotate-90'}`} />
      <span className="truncate">{content}</span>
    </Pressable>
  )
}

function CommentForm({
  range,
  onSubmit,
  onCancel,
}: {
  range: CommentRange
  /** Rejects when the comment wasn't accepted. */
  onSubmit: (body: string) => Promise<void>
  onCancel: () => void
}) {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()
  const { startLine, endLine } = range
  const label = startLine === endLine ? `Line ${startLine}` : `Lines ${startLine}–${endLine}`
  const submit = async () => {
    if (busy || !text.trim()) return
    setBusy(true)
    setError(undefined)
    try {
      await onSubmit(text.trim())
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="flex flex-col gap-2 border-y border-border bg-bg-secondary p-3 font-sans">
      <TextArea
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Add a comment..."
        aria-label={`Comment on ${label.toLowerCase()}`}
        rows={3}
        autoFocus
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
            e.preventDefault()
            void submit()
          }
          if (e.key === 'Escape') {
            e.stopPropagation()
            onCancel()
          }
        }}
      />
      {error ? (
        <Banner tone="danger" role="alert">
          {error}
        </Banner>
      ) : null}
      <div className="flex items-center gap-2">
        <span className="mr-auto text-xs text-text-muted">{label}</span>
        <Kbd>⌘↵</Kbd>
        <Button variant="ghost" size="sm" onClick={onCancel}>
          Cancel
        </Button>
        <Button size="sm" loading={busy} disabled={!text.trim()} onClick={() => void submit()}>
          Comment
        </Button>
      </div>
    </div>
  )
}

export interface NoteHandlers {
  onReplyThread?: (rootCommentId: number, body: string) => void | Promise<void>
  onResolveThread?: (threadId: string) => void | Promise<void>
  onUnresolveThread?: (threadId: string) => void | Promise<void>
  onApplySuggestion?: (startLine: number, endLine: number, newText: string, author: string) => void | Promise<void>
}

/** What hangs below a line: its threads, loose comments, and the form for a new one. */
export function Notes({
  notes,
  form,
  onSubmit,
  onCancel,
  handlers,
}: {
  notes: LineNotes | undefined
  /** The range being commented on, when its form belongs here. */
  form: CommentRange | null
  onSubmit: (body: string) => Promise<void>
  onCancel: () => void
  handlers: NoteHandlers
}) {
  return (
    <>
      {notes?.threads.map((thread) => (
        <InlineThread
          key={thread.id}
          thread={thread}
          onReply={handlers.onReplyThread}
          onResolve={handlers.onResolveThread}
          onUnresolve={handlers.onUnresolveThread}
          onApplySuggestion={handlers.onApplySuggestion}
        />
      ))}
      {notes?.orphans.map((c) => <OrphanComment key={c.id} comment={c} />)}
      {form ? <CommentForm range={form} onSubmit={onSubmit} onCancel={onCancel} /> : null}
    </>
  )
}
