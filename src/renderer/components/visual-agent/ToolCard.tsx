// A tool call and its result, and the folded group a run of consecutive calls
// collapses into. Edit/MultiEdit/Write draw a diff, Bash draws a terminal,
// TodoWrite draws a checklist; everything else shows its input and output.

import React, { createContext, useContext, useMemo, useState } from 'react'
import { cn } from '../../lib/cn'
import { Badge, Pressable, Spinner, StatusDot } from '../ui'
import { CheckIcon, ChevronRightIcon, WrenchIcon } from '../ui/icons'
import { diffOf, record, str, type DiffLine } from './diff'
import { oneLine, pretty, toolDigest, type Row, type ToolEvent, type ToolResultEvent } from './transcript'

function DiffView({ lines, open }: { lines: DiffLine[]; open: boolean }) {
  return (
    <div className={cn('border-t border-border bg-bg font-mono text-xs', open ? 'max-h-112 overflow-auto' : 'max-h-40 overflow-hidden')}>
      {lines.map((line, i) => (
        <div
          key={i}
          className={cn(
            'flex whitespace-pre-wrap break-all',
            line.type === 'add' && 'bg-success-subtle text-text',
            line.type === 'del' && 'bg-danger-subtle text-text',
            line.type === 'ctx' && 'text-text-muted'
          )}
        >
          <span
            aria-hidden="true"
            className={cn('w-6 shrink-0 select-none text-center', line.type === 'add' && 'text-success', line.type === 'del' && 'text-danger')}
          >
            {line.type === 'add' ? '+' : line.type === 'del' ? '-' : ' '}
          </span>
          <span className="min-w-0 flex-1 pr-2">{line.text || ' '}</span>
        </div>
      ))}
    </div>
  )
}

function BashView({ command, result, open }: { command: string; result: ToolResultEvent | null; open: boolean }) {
  return (
    <div
      className={cn(
        'flex flex-col gap-1 border-t border-border bg-bg px-3 py-2 font-mono text-xs',
        open ? 'max-h-112 overflow-auto' : 'max-h-36 overflow-hidden'
      )}
    >
      <pre className="whitespace-pre-wrap break-words text-text">
        <span className="select-none text-text-muted">$ </span>
        {command}
      </pre>
      {result ? (
        <pre className={cn('whitespace-pre-wrap break-words', result.ok ? 'text-text-muted' : 'text-danger')}>
          {result.text || '(no output)'}
        </pre>
      ) : null}
    </div>
  )
}

interface Todo {
  content: string
  status: string
  activeForm?: string
}

export const todosOf = (input: unknown): Todo[] | null => {
  const todos = record(input).todos
  if (!Array.isArray(todos)) return null
  return todos.map((t) => {
    const held = record(t)
    return { content: str(held.content), status: str(held.status) || 'pending', activeForm: str(held.activeForm) }
  })
}

function TodoView({ todos }: { todos: Todo[] }) {
  return (
    <ul className="flex flex-col gap-1 border-t border-border px-3 py-2 text-sm" aria-label="Todo list">
      {todos.map((todo, i) => (
        <li key={i} className="flex items-start gap-2">
          <span aria-hidden="true" className="flex h-4.5 w-3 shrink-0 items-center justify-center">
            {todo.status === 'completed' ? (
              <CheckIcon size={12} className="text-success" />
            ) : (
              <StatusDot tone={todo.status === 'in_progress' ? 'accent' : 'neutral'} />
            )}
          </span>
          <span
            className={cn(
              'min-w-0',
              todo.status === 'completed' && 'text-text-muted line-through',
              todo.status === 'in_progress' && 'font-medium text-text'
            )}
          >
            {todo.status === 'in_progress' && todo.activeForm ? todo.activeForm : todo.content}
            <span className="sr-only"> ({todo.status.replace('_', ' ')})</span>
          </span>
        </li>
      ))}
    </ul>
  )
}

function TextView({ label, text, open, failed }: { label: string; text: string; open: boolean; failed?: boolean }) {
  return (
    <div className="border-t border-border bg-bg px-3 py-2">
      {open ? <p className="mb-1 text-xs font-medium text-text-muted">{label}</p> : null}
      <pre
        className={cn(
          'whitespace-pre-wrap break-words font-mono text-xs',
          open ? 'max-h-96 overflow-auto' : 'max-h-24 overflow-hidden',
          failed ? 'text-danger' : 'text-text-muted'
        )}
      >
        {text || '(nothing)'}
      </pre>
    </div>
  )
}

/** The one-line look shared by folded tools, sub-agents and asides in the conversation. */
export const quietRow =
  'group flex h-7 w-[calc(100%+1rem)] min-w-0 items-center gap-2 -mx-2 rounded-md px-2 text-sm text-text-muted enabled:hover:bg-hover'

const chevron = (open: boolean) => (
  <ChevronRightIcon size={12} className={cn('ml-auto text-text-muted transition-transform', open && 'rotate-90')} />
)

/** The folder the agent runs in: paths under it are shown from there. */
export const AgentCwd = createContext('')

/** A file's name, then the folder it is in; anything else as it came. */
function Digest({ call }: { call: ToolEvent }) {
  const cwd = useContext(AgentCwd)
  const todos = todosOf(call.input)
  if (todos) {
    return (
      <span className="min-w-0 truncate text-xs">
        {todos.filter((t) => t.status === 'completed').length} of {todos.length} done
      </span>
    )
  }
  const path = str(record(call.input).file_path)
  if (!path) return <code className="min-w-0 truncate font-mono text-xs">{oneLine(toolDigest(call.input), 160)}</code>
  const shown = cwd && path.startsWith(cwd) ? path.slice(cwd.length).replace(/^[\\/]/, '') : path
  const cut = shown.replace(/\\/g, '/').lastIndexOf('/')
  return (
    <span className="flex min-w-0 items-baseline gap-2 font-mono text-xs" title={path}>
      <code className="shrink-0 text-text">{shown.slice(cut + 1)}</code>
      {cut > 0 ? (
        // Cut from the start: the nearest folders say the most.
        <span dir="rtl" className="min-w-0 truncate text-left">
          <bdi>{shown.slice(0, cut)}</bdi>
        </span>
      ) : null}
    </span>
  )
}

export function ToolCard({
  call,
  result,
  live,
  quiet = false,
}: {
  call: ToolEvent
  result: ToolResultEvent | null
  /** The turn is still going, so a missing result is on its way. */
  live: boolean
  /** On its own in the conversation: a plain line until it is opened. */
  quiet?: boolean
}) {
  const [open, setOpen] = useState(false)
  const failed = result !== null && !result.ok
  const diff = useMemo(() => diffOf(call), [call])
  const added = diff?.filter((l) => l.type === 'add').length
  const removed = diff?.filter((l) => l.type === 'del').length
  const todos = call.name === 'TodoWrite' ? todosOf(call.input) : null
  const isBash = call.name === 'Bash'
  const command = str(record(call.input).command)
  const folded = quiet && !open

  return (
    <div className={cn('w-full', !folded && 'overflow-hidden rounded-md border border-border bg-bg-secondary')}>
      <Pressable
        aria-expanded={open}
        onClick={() => setOpen((was) => !was)}
        className={folded ? quietRow : 'flex h-8 w-full items-center gap-2 rounded-none px-3 text-sm text-text-muted hover:bg-hover'}
      >
        {result || !live ? <WrenchIcon size={12} /> : <Spinner className="text-accent" />}
        <span className="shrink-0 font-medium text-text">{call.name}</span>
        <Digest call={call} />
        {diff ? (
          <span className="flex shrink-0 gap-1.5 text-xs tabular-nums">
            {added ? <span className="text-success">+{added}</span> : null}
            {removed ? <span className="text-danger">-{removed}</span> : null}
          </span>
        ) : null}
        {failed ? <Badge tone="danger">Failed</Badge> : null}
        {chevron(open)}
      </Pressable>

      {folded ? null : (
        <>
          {diff ? <DiffView lines={diff} open={open} /> : null}
          {isBash && command ? <BashView command={command} result={result} open={open} /> : null}
          {todos ? <TodoView todos={todos} /> : null}
          {/* Diffs, commands and lists already say what went in. */}
          {open && !diff && !todos && !isBash ? <TextView label="Input" text={pretty(call.input)} open /> : null}
          {result && !isBash && (failed || (!diff && !todos)) ? (
            <TextView label={failed ? 'Error' : 'Output'} text={result.text} open={open} failed={failed} />
          ) : null}
        </>
      )}
    </div>
  )
}

export function ToolGroup({ rows, live }: { rows: Row[]; live: boolean }) {
  const [open, setOpen] = useState(false)
  if (rows.length === 1) return <ToolCard call={rows[0].event as ToolEvent} result={rows[0].result} live={live} quiet />

  const failed = rows.filter((row) => row.result && !row.result.ok).length
  const pending = live && rows.some((row) => !row.result)
  const names = [...new Set(rows.map((row) => (row.event as ToolEvent).name))].join(', ')
  return (
    <div>
      <Pressable aria-expanded={open} onClick={() => setOpen((was) => !was)} className={quietRow}>
        {pending ? <Spinner className="text-accent" /> : <WrenchIcon size={12} />}
        <span className="shrink-0 font-medium text-text">{rows.length} tools</span>
        <span className="min-w-0 truncate text-xs">{names}</span>
        {failed ? <Badge tone="danger">{failed} failed</Badge> : null}
        {chevron(open)}
      </Pressable>
      {open ? (
        <div className="mt-1 flex flex-col gap-1.5">
          {rows.map((row) => (
            <ToolCard key={row.key} call={row.event as ToolEvent} result={row.result} live={live} />
          ))}
        </div>
      ) : null}
    </div>
  )
}
