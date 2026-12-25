import React, { useMemo, useState } from 'react'
import type { PRComment, PRReviewThread } from '../../../shared/types'
import { cn } from '../../lib/cn'
import { Banner, Button, Card, TextArea } from '../ui'
import { CheckIcon, SuccessIcon } from '../ui/icons'
import { CommentHeader } from './CommentHeader'
import { PRMarkdown } from './PRMarkdown'
import { SuggestionBlock } from './SuggestionBlock'

type ApplySuggestion = (startLine: number, endLine: number, newText: string, author: string) => void | Promise<void>

type Segment = { kind: 'markdown' | 'suggestion'; text: string }

/** Splits a comment around its ```suggestion blocks. */
function segmentBody(body: string): Segment[] {
  const segments: Segment[] = []
  let at = 0
  for (const match of body.matchAll(/```suggestion\r?\n([\s\S]*?)\r?\n?```/g)) {
    segments.push({ kind: 'markdown', text: body.slice(at, match.index) }, { kind: 'suggestion', text: match[1] })
    at = match.index + match[0].length
  }
  segments.push({ kind: 'markdown', text: body.slice(at) })
  return segments.filter((s) => s.kind === 'suggestion' || s.text.trim())
}

function Comment({
  comment,
  lines,
  onApplySuggestion,
}: {
  comment: PRComment
  /** The lines the thread is about, which its suggestions replace. */
  lines: { start: number; end: number }
  onApplySuggestion?: ApplySuggestion
}) {
  const segments = useMemo(() => segmentBody(comment.body), [comment.body])
  return (
    <div className="flex flex-col gap-1 px-3 py-2">
      <CommentHeader author={comment.author} createdAt={comment.createdAt} />
      {segments.map((segment, i) =>
        segment.kind === 'markdown' ? (
          <PRMarkdown key={i} body={segment.text} />
        ) : (
          <SuggestionBlock
            key={i}
            text={segment.text}
            author={comment.author}
            startLine={lines.start}
            endLine={lines.end}
            onApply={onApplySuggestion}
          />
        )
      )}
    </div>
  )
}

// In a diff this sits between lines of code, so it sets its own margin and font.
const FRAME = 'mx-3 my-2 max-w-3xl overflow-hidden whitespace-normal font-sans'

const countComments = (n: number) => `${n} ${n === 1 ? 'comment' : 'comments'}`

export function lineLabel({ line, startLine }: Pick<PRReviewThread, 'line' | 'startLine'>): string {
  if (line == null) return 'File comment'
  return startLine != null && startLine !== line ? `Lines ${startLine}–${line}` : `Line ${line}`
}

/** A review thread, in the diff or the conversation. Resolved ones start folded to a line. */
export function InlineThread({
  thread,
  title,
  className,
  onReply,
  onResolve,
  onUnresolve,
  onApplySuggestion,
}: {
  thread: PRReviewThread
  /** Where it is, when the surroundings don't say. */
  title?: React.ReactNode
  className?: string
  /** Reject to keep the reply box open with its text. */
  onReply?: (rootCommentId: number, body: string) => void | Promise<void>
  onResolve?: (threadId: string) => void | Promise<void>
  onUnresolve?: (threadId: string) => void | Promise<void>
  onApplySuggestion?: ApplySuggestion
}) {
  const [expanded, setExpanded] = useState(!thread.isResolved)
  const [replying, setReplying] = useState(false)
  const [text, setText] = useState('')
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)

  const root = thread.comments[0]
  const end = thread.line ?? root?.line ?? 0
  const lines = { start: thread.startLine ?? root?.startLine ?? end, end }

  const reply = async () => {
    const body = text.trim()
    if (!root || !onReply || !body) return
    setBusy(true)
    setError(undefined)
    try {
      await onReply(root.id, body)
      setText('')
      setReplying(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }

  const toggleResolved = async () => {
    setBusy(true)
    try {
      await (thread.isResolved ? onUnresolve : onResolve)?.(thread.id)
    } finally {
      setBusy(false)
    }
  }

  const open = expanded || !thread.isResolved

  return (
    <Card className={cn(FRAME, className)}>
      {title || thread.isResolved ? (
        <div className={cn('flex h-7 items-center gap-2 pl-3 pr-1 text-xs text-text-muted', open && 'border-b border-border')}>
          {title}
          {thread.isResolved ? (
            <>
              <span className="flex items-center gap-1">
                <SuccessIcon size={12} className="text-success" />
                Resolved
              </span>
              {open ? null : <span>{countComments(thread.comments.length)}</span>}
              <Button variant="ghost" size="sm" className="ml-auto" onClick={() => setExpanded(!open)}>
                {open ? 'Hide' : 'Expand'}
              </Button>
            </>
          ) : null}
        </div>
      ) : null}

      {open ? (
        <>
          <div className="divide-y divide-border">
            {thread.comments.map((c) => (
              <Comment key={c.id} comment={c} lines={lines} onApplySuggestion={onApplySuggestion} />
            ))}
          </div>
          {replying ? (
            <div className="flex flex-col gap-2 border-t border-border px-3 py-2">
              <TextArea
                aria-label="Reply"
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="Reply to this thread"
                rows={3}
                autoFocus
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                    e.preventDefault()
                    void reply()
                  } else if (e.key === 'Escape') {
                    e.stopPropagation()
                    setReplying(false)
                  }
                }}
              />
              {error ? (
                <Banner tone="danger" role="alert">
                  {error}
                </Banner>
              ) : null}
              <div className="flex justify-end gap-2">
                <Button variant="ghost" size="sm" onClick={() => setReplying(false)}>
                  Cancel
                </Button>
                <Button size="sm" loading={busy} disabled={!text.trim()} onClick={() => void reply()}>
                  Reply
                </Button>
              </div>
            </div>
          ) : (onReply && root) || onResolve || onUnresolve ? (
            <div className="flex items-center gap-1 border-t border-border px-1.5 py-1">
              {onReply && root ? (
                <Button variant="ghost" size="sm" onClick={() => setReplying(true)}>
                  Reply
                </Button>
              ) : null}
              {thread.id && (thread.isResolved ? onUnresolve : onResolve) ? (
                <Button
                  variant="ghost"
                  size="sm"
                  icon={thread.isResolved ? undefined : CheckIcon}
                  loading={busy}
                  onClick={() => void toggleResolved()}
                >
                  {thread.isResolved ? 'Unresolve' : 'Resolve'}
                </Button>
              ) : null}
            </div>
          ) : null}
        </>
      ) : null}
    </Card>
  )
}

/** A comment that belongs to no thread, such as one posted before threads loaded. */
export function OrphanComment({
  comment,
  onApplySuggestion,
}: {
  comment: PRComment
  onApplySuggestion?: ApplySuggestion
}) {
  const end = comment.line ?? 0
  return (
    <Card className={FRAME}>
      <Comment comment={comment} lines={{ start: comment.startLine ?? end, end }} onApplySuggestion={onApplySuggestion} />
    </Card>
  )
}
