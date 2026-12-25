// The pieces one row of a conversation can be. A row draws what happened and
// never what it means for the run: connection state, model and which sheet
// is open are the panel's business.

import React, { useState } from 'react'
import { splitAttachmentLines } from '../../../shared/visual-agent'
import { cn } from '../../lib/cn'
import { Badge, Banner, Pressable, Spinner } from '../ui'
import { ChevronRightIcon, CommentIcon, FileIcon, FoldIcon, ImageIcon, SparkleIcon, VoiceIcon, type IconComponent } from '../ui/icons'
import { AskCard, type AskDecide } from './AskCard'
import { Markdown } from './Markdown'
import { THREAD_STATUS, ThreadStatusLabel } from './status'
import { ToolCard, ToolGroup, quietRow } from './ToolCard'
import {
  costOf,
  effortName,
  modelName,
  oneLine,
  piecesOf,
  spanOf,
  subagentModel,
  tokensOf,
  visibleRows,
  withAsides,
  type Aside,
  type EventOf,
  type Piece,
  type Row,
  type Thread,
} from './transcript'

const IMAGE_FILE = /\.(png|jpe?g|gif|webp|bmp|svg|heic|tiff?)$/i

/** A saved attachment's display name: its file name without the `<stamp>-<n>-` the app prefixed. */
const attachmentName = (path: string): string => {
  if (!/[\\/]/.test(path)) return path
  const name = path.split(/[\\/]/).pop() ?? path
  return name.replace(/^[a-z0-9]{6,}-\d+-/, '')
}

/** Prose from either side. Only the assistant's is markdown; the person's is what they typed. */
function TextBubble({ event }: { event: EventOf<'text'> }) {
  if (event.voice) return <VoiceBubble event={event} />
  if (event.role !== 'user') return <Markdown text={event.text} />
  const { text, files } = splitAttachmentLines(event.text)
  return (
    <div className="ml-auto flex w-fit max-w-[85%] flex-col items-end gap-1">
      {files.length > 0 ? (
        <ul aria-label="Attached files" className="flex flex-wrap justify-end gap-1">
          {files.map((file, i) => {
            const Icon = IMAGE_FILE.test(file) ? ImageIcon : FileIcon
            return (
              <li
                key={`${i}-${file}`}
                title={file}
                className="flex max-w-60 items-center gap-1.5 rounded-md border border-border px-2 py-1 text-sm text-text"
              >
                <Icon size={12} className="text-text-muted" />
                <span className="min-w-0 truncate">{attachmentName(file)}</span>
              </li>
            )
          })}
        </ul>
      ) : null}
      {text.trim() ? (
        <div className="border border-border whitespace-pre-wrap break-words rounded-lg bg-bg-tertiary px-3 py-2 text-base text-text">{text}</div>
      ) : null}
    </div>
  )
}

/** A turn said in a cloud session's voice call: the words as heard or spoken, marked as voice. */
function VoiceBubble({ event }: { event: EventOf<'text'> }) {
  const mine = event.role === 'user'
  return (
    <div
      className={cn(
        'flex w-fit max-w-[85%] items-start gap-2 text-base text-text',
        mine && 'ml-auto rounded-lg border border-border bg-bg-tertiary px-3 py-2',
      )}
      data-testid="voice-turn"
      data-role={event.role}
    >
      <VoiceIcon size={14} className="mt-0.5 text-accent" aria-label={mine ? 'You said' : 'Claude said'} />
      <span className="whitespace-pre-wrap break-words">{event.text}</span>
    </div>
  )
}

/** The assistant's message as it streams. The caret rides at the end of the last block. */
export function StreamingText({ text }: { text: string }) {
  return (
    <div aria-busy="true">
      <Markdown text={`${text}\u2009▍`} />
    </div>
  )
}

/** A line that opens to show the text behind it. Without any text it is just the line. */
function FoldedNote({ icon: Icon, label, text, code = false }: { icon: IconComponent; label: React.ReactNode; text: string; code?: boolean }) {
  const [open, setOpen] = useState(false)
  const has = text.trim() !== ''
  return (
    <div className="text-sm text-text-muted">
      <Pressable aria-expanded={has ? open : undefined} disabled={!has} onClick={() => setOpen((was) => !was)} className={cn(quietRow, 'disabled:opacity-100')}>
        <Icon size={12} />
        <span className="min-w-0 truncate">{label}</span>
        {has ? <ChevronRightIcon size={12} className={cn('ml-auto transition-transform', open && 'rotate-90')} /> : null}
      </Pressable>
      {open ? (
        <div className={cn('mt-1 max-h-80 overflow-auto whitespace-pre-wrap break-words border-l border-border pl-3', code && 'font-mono text-xs')}>
          {text}
        </div>
      ) : null}
    </div>
  )
}

/** What added a note, where its label doesn't already say. */
const NOTE_SOURCE: Partial<Record<EventOf<'note'>['source'], string>> = {
  skill: 'Skill',
  command: 'Command',
  'command-output': 'Command output',
  hook: 'Hook',
  reminder: 'Reminder',
}

/** Something Claude Code added under the person's role, folded to one line. */
function NoteMark({ event }: { event: EventOf<'note'> }) {
  return (
    <FoldedNote
      icon={FoldIcon}
      code
      text={event.text}
      label={
        <>
          <span className="font-medium text-text">{NOTE_SOURCE[event.source]}</span> {event.label}
        </>
      }
    />
  )
}

/** A sub-agent's model and effort, when the call set them or the CLI reported them. */
const subagentTag = (thread: Thread): string => {
  const model = subagentModel(thread.info)
  return [model ? modelName(model) : null, thread.info.effort ? effortName(thread.info.effort) : null].filter(Boolean).join(' · ')
}

/** Where a sub-agent was started. Clicking moves focus to its button in the tray. */
function SubagentRef({ thread, onFocusChip }: { thread: Thread; onFocusChip: () => void }) {
  const tag = subagentTag(thread)
  return (
    <Pressable onClick={onFocusChip} title="Show this sub-agent in the tray below" className={quietRow}>
      <SparkleIcon size={12} className="text-accent" />
      <span className="shrink-0 font-medium text-text">{thread.tool || 'Sub-agent'}</span>
      <span className="min-w-0 truncate">{thread.brief}</span>
      {tag ? <span className="hidden shrink-0 text-xs @md:inline">{tag}</span> : null}
      <span className="ml-auto" />
      <ThreadStatusLabel status={thread.status} />
    </Pressable>
  )
}

/** Where a /btw aside was asked. Clicking reopens it in the aside panel. */
function AsideRef({ aside, onOpen }: { aside: Aside; onOpen: () => void }) {
  return (
    <Pressable
      onClick={onOpen}
      aria-label={`Side question asked here: ${aside.question} (${THREAD_STATUS[aside.status].word})`}
      className={quietRow}
    >
      <CommentIcon size={12} className="text-accent" />
      <span className="shrink-0 font-medium text-text">Aside</span>
      <span className="min-w-0 truncate">{oneLine(aside.question, 120)}</span>
      <span className="ml-auto" />
      {aside.status === 'done' ? null : <ThreadStatusLabel status={aside.status} />}
      <ChevronRightIcon size={12} />
    </Pressable>
  )
}

function LooseResult({ event }: { event: EventOf<'tool-result'> }) {
  return (
    <FoldedNote
      icon={FoldIcon}
      code
      text={event.text}
      label={
        <>
          Result of an earlier tool call {event.ok ? null : <Badge tone="danger">Failed</Badge>}
        </>
      }
    />
  )
}

function SessionNote({ event }: { event: EventOf<'session'> }) {
  if (!event.mcpFailed.length) return null
  const one = event.mcpFailed.length === 1
  return (
    <Banner tone="warning">
      {one ? 'An MCP server' : 'Some MCP servers'} failed to start, so {one ? 'its' : 'their'} tools are missing from this session:{' '}
      <span className="font-medium">{event.mcpFailed.join(', ')}</span>
    </Banner>
  )
}

function ResultFoot({ event }: { event: EventOf<'result'> }) {
  if (event.ok) return null
  const facts = [spanOf(event.durationMs), costOf(event.costUsd)].filter(Boolean).join(' · ')
  return (
    <Banner tone="danger">
      <span className="font-medium">The turn did not finish</span>
      {facts ? <span className="ml-2 text-xs text-text-muted">{facts}</span> : null}
      {event.text ? <p className="mt-0.5 whitespace-pre-wrap break-words">{event.text}</p> : null}
    </Banner>
  )
}

function CompactionMark({ event }: { event: EventOf<'compacted'> }) {
  const why = event.trigger === 'manual' ? 'You asked for it. ' : event.trigger === 'auto' ? 'The context had filled up. ' : ''
  return (
    <div
      className="flex items-center gap-3 py-1 text-xs text-text-muted"
      title={`${why}Claude keeps a summary of everything above this line, not the words themselves.`}
    >
      <span aria-hidden="true" className="h-px flex-1 bg-border" />
      <span>
        Earlier messages were summarised
        {typeof event.tokensBefore === 'number' ? ` (${tokensOf(event.tokensBefore)} tokens)` : ''}
      </span>
      <span aria-hidden="true" className="h-px flex-1 bg-border" />
    </div>
  )
}

function RetryNote({ event }: { event: EventOf<'retry'> }) {
  return (
    <p className="flex min-h-7 items-center gap-2 text-sm text-text-muted">
      <Spinner />
      Trying again in {spanOf(event.delayMs) || 'a moment'} ({event.attempt} of {event.max}): {event.reason}
    </p>
  )
}

export interface RowsContext {
  threads: Map<string, Thread>
  onFocusChip: (threadId: string) => void
  /** Whether this thread's turn is still going (makes the last thinking row live). */
  running?: boolean
  asides?: readonly Aside[]
  onOpenAside?: (id: string) => void
  /** Ask ids still answerable. */
  pendingAsks?: ReadonlySet<string>
  answering?: string | null
  onDecide?: AskDecide
}

const EMPTY_SET: ReadonlySet<string> = new Set()

function RowView({ row, live, ctx }: { row: Row; live: boolean; ctx: RowsContext }) {
  const event = row.event
  switch (event.kind) {
    case 'text':
      return <TextBubble event={event} />
    case 'note':
      return <NoteMark event={event} />
    case 'thinking':
      return <FoldedNote icon={SparkleIcon} label={live ? 'Thinking…' : 'Thought about it'} text={event.text} />
    case 'tool': {
      const spawned = row.spawned ? ctx.threads.get(row.spawned) : undefined
      return spawned ? (
        <SubagentRef thread={spawned} onFocusChip={() => ctx.onFocusChip(spawned.id)} />
      ) : (
        <ToolCard call={event} result={row.result} live={!!ctx.running} />
      )
    }
    case 'tool-result':
      return <LooseResult event={event} />
    case 'ask':
      return (
        <AskCard
          event={event}
          decided={row.decided}
          pending={!row.decided && (ctx.pendingAsks ?? EMPTY_SET).has(event.id)}
          busy={ctx.answering === event.id}
          onDecide={ctx.onDecide}
        />
      )
    case 'ask-result':
      return (
        <p className="text-sm text-text-muted">A permission request was {event.decision === 'deny' ? 'denied' : 'allowed'} earlier</p>
      )
    case 'session':
      return <SessionNote event={event} />
    case 'result':
      return <ResultFoot event={event} />
    case 'compacted':
      return <CompactionMark event={event} />
    case 'error':
      return (
        <Banner tone="danger" role="alert">
          <span className="whitespace-pre-wrap break-words">{event.message}</span>
        </Banner>
      )
    case 'retry':
      return <RetryNote event={event} />
  }
}

/** One-line records of what happened, which sit close together. */
const isQuiet = (piece: Piece, pendingAsks: ReadonlySet<string>): boolean =>
  piece.kind === 'tools' ||
  piece.kind === 'aside' ||
  piece.row.event.kind === 'tool' ||
  piece.row.event.kind === 'tool-result' ||
  piece.row.event.kind === 'retry' ||
  piece.row.event.kind === 'note' ||
  piece.row.event.kind === 'thinking' ||
  (piece.row.event.kind === 'ask' && !pendingAsks.has(piece.row.event.id))

const keyOf = (piece: Piece, index: number): string => {
  if (piece.kind === 'aside') return `a${piece.aside.id}`
  if (piece.kind === 'tools') return `t${piece.rows[0]?.key ?? index}`
  return piece.row.key
}

/** One conversation's rows, folded and spaced: air around prose, the machinery closes up. */
export function Rows({ rows, ctx, tail }: { rows: Row[]; ctx: RowsContext; tail?: React.ReactNode }) {
  const pieces = withAsides(piecesOf(visibleRows(rows)), ctx.asides ?? [])
  const quiet = (piece: Piece): boolean => isQuiet(piece, ctx.pendingAsks ?? EMPTY_SET)
  return (
    <div className="flex flex-col @container">
      {pieces.map((piece, index) => {
        const previous = pieces[index - 1]
        const close = previous !== undefined && quiet(piece) && quiet(previous)
        return (
          <div
            key={keyOf(piece, index)}
            className={cn('min-w-0', index > 0 && (close ? 'mt-0.5' : 'mt-4'))}
          >
            {piece.kind === 'aside' ? (
              <AsideRef aside={piece.aside} onOpen={() => ctx.onOpenAside?.(piece.aside.id)} />
            ) : piece.kind === 'tools' ? (
              <ToolGroup rows={piece.rows} live={!!ctx.running} />
            ) : (
              <RowView row={piece.row} live={!!ctx.running && index === pieces.length - 1} ctx={ctx} />
            )}
          </div>
        )
      })}
      {tail ? <div className={cn(pieces.length > 0 && 'mt-4')}>{tail}</div> : null}
    </div>
  )
}
