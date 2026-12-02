// Sub-agents live in a tray under the conversation, one pill each, and open in
// a sheet that slides in from the right — never spliced into the thread that
// started them. Nested sub-agents are reached through the sheet's own tray,
// with a breadcrumb back up. The sheet ends in a message box: what is typed
// there goes to the main agent, which passes it on with SendMessage.

import React, { useCallback, useEffect, useRef, useState } from 'react'
import { cn } from '../../lib/cn'
import { ChevronLeft, Close, SendArrow, Spinner } from './icons'
import { Rows, StatusDot, THREAD_STATUS, type RowsContext } from './parts'
import { SubagentDetails, modelText, subagentSummary, type SubagentLabels } from './SubagentDetails'
import { effortName, type Thread } from './transcript'

/** Keeps the last non-null value around while a sheet animates closed. */
export function useLatched<T>(value: T | null, ms = 200): T | null {
  const [held, setHeld] = useState<T | null>(value)
  useEffect(() => {
    if (value !== null) {
      setHeld(value)
      return
    }
    const timer = setTimeout(() => setHeld(null), ms)
    return () => clearTimeout(timer)
  }, [value, ms])
  return value ?? held
}

/** Registry of tray pills, so a SubagentRef in the thread can move focus to its pill. */
export function useChips() {
  const chips = useRef(new Map<string, HTMLButtonElement>())
  const register = useCallback((id: string, element: HTMLButtonElement | null): void => {
    if (element) chips.current.set(id, element)
    else chips.current.delete(id)
  }, [])
  const focus = useCallback((id: string): void => {
    const chip = chips.current.get(id)
    if (!chip) return
    chip.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    chip.focus()
  }, [])
  return { register, focus }
}

function Chip({
  thread,
  open,
  onOpen,
  register,
  labels,
}: {
  thread: Thread
  open: boolean
  onOpen: () => void
  register: (id: string, element: HTMLButtonElement | null) => void
  labels?: SubagentLabels
}) {
  const status = THREAD_STATUS[thread.status]
  const name = thread.tool || 'subagent'
  const steps = `${thread.steps} ${thread.steps === 1 ? 'step' : 'steps'}`
  // Only what the call asked for or the CLI reported: no guesses on a pill.
  const model = modelText(thread, labels)
  const effort = thread.info.effort ? effortName(thread.info.effort) : null
  const tag = [model, effort].filter(Boolean).join(' · ')
  return (
    <button
      type="button"
      ref={(element) => register(thread.id, element)}
      onClick={onOpen}
      aria-pressed={open}
      title={subagentSummary(thread, labels)}
      aria-label={`${name}${thread.brief ? ` — ${thread.brief}` : ''} (${status.word}, ${steps}${model ? `, model ${model}` : ''}${effort ? `, effort ${effort}` : ''})`}
      className={cn(
        'inline-flex shrink-0 items-center gap-1.5 rounded-full border bg-bg px-2.5! py-[3px]! text-[11px] transition-colors',
        'focus:outline-none focus-visible:ring-2 focus-visible:ring-accent',
        thread.status === 'failed' ? 'border-danger/50' : thread.status === 'running' ? 'border-accent/50' : 'border-border',
        open ? 'bg-accent/15 text-text' : 'text-text-muted hover:text-text',
      )}
    >
      {thread.status === 'running' ? <Spinner className="size-2.5 text-accent" /> : <StatusDot status={thread.status} />}
      <span aria-hidden="true" className="max-w-[26ch] truncate">
        <span className="font-mono text-text">{name}</span>
        {thread.brief ? ` · ${thread.brief}` : ''}
      </span>
      {tag ? (
        <span aria-hidden="true" className="shrink-0 rounded bg-bg-secondary px-1! font-mono text-[10px] text-text-muted">
          {tag}
        </span>
      ) : null}
      <span aria-hidden="true" className="tabular-nums opacity-70">
        {thread.steps}
      </span>
    </button>
  )
}

export function SubagentTray({
  ids,
  threads,
  openId,
  onOpen,
  register,
  labels,
}: {
  ids: string[]
  threads: Map<string, Thread>
  openId: string | null
  onOpen: (id: string) => void
  register: (id: string, element: HTMLButtonElement | null) => void
  /** Model names and the session's effort, for the pills. */
  labels?: SubagentLabels
}) {
  if (!ids.length) return null
  return (
    <div
      role="group"
      aria-label="Subagents"
      className="flex shrink-0 items-center gap-2 overflow-x-auto border-t border-dashed border-border bg-bg-secondary/50 px-3! py-1.5!"
    >
      <span className="shrink-0 text-[10px] font-semibold uppercase tracking-[0.08em] text-text-muted">Subagents</span>
      {/* Newest first: `ids` is in start order, so the agents still working sit at
          the front of the tray rather than off the end of a long scroll. */}
      {[...ids].reverse().map((id) => {
        const thread = threads.get(id)
        return thread ? (
          <Chip key={id} thread={thread} open={openId === id} onOpen={() => onOpen(id)} register={register} labels={labels} />
        ) : null
      })}
    </div>
  )
}

/** The right-hand sheet showing one sub-agent's own conversation. */
export function SubagentSheet({
  open,
  path,
  threads,
  ctx,
  onPath,
  onClose,
  onMessage,
  canMessage = true,
  labels,
}: {
  open: boolean
  path: string[]
  threads: Map<string, Thread>
  /** Row context from the panel (asks, answering…) — onFocusChip is replaced here. */
  ctx: Omit<RowsContext, 'threads' | 'onFocusChip'>
  onPath: (next: string[]) => void
  onClose: () => void
  /** Sends a message to the open sub-agent. No message box without it. */
  onMessage?: (thread: Thread, text: string) => void
  /** The session can take a message now (not starting, not ended). */
  canMessage?: boolean
  /** Model names and the session's effort, for the details. */
  labels?: SubagentLabels
}) {
  const frame = useRef<HTMLDivElement>(null)
  const shown = useLatched(open && path.length ? path : null)
  const tipId = shown?.[shown.length - 1]
  const thread = tipId ? threads.get(tipId) : undefined
  const { register, focus } = useChips()

  useEffect(() => {
    if (open) frame.current?.focus()
  }, [open, tipId])

  return (
    <div
      ref={frame}
      tabIndex={-1}
      role="dialog"
      aria-hidden={!open}
      aria-label={thread ? `${thread.tool || 'subagent'} transcript` : 'Subagent transcript'}
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return
        event.stopPropagation()
        onClose()
      }}
      className={cn(
        'absolute inset-y-0 right-0 z-20 flex w-full max-w-[560px] flex-col border-l border-border bg-bg shadow-2xl outline-none',
        'transition-[transform,opacity] duration-200 ease-out motion-reduce:transition-none',
        open ? 'translate-x-0 opacity-100' : 'pointer-events-none translate-x-full opacity-0',
      )}
      inert={!open}
    >
      {thread && shown ? (
        <>
          <header className="shrink-0 border-b border-border bg-bg-secondary px-3! py-2!">
            <div className="flex items-center gap-2">
              {shown.length > 1 ? (
                <button
                  type="button"
                  aria-label="Back to the sub-agent that started this one"
                  onClick={() => onPath(shown.slice(0, -1))}
                  className="grid size-6 place-items-center rounded text-text-muted hover:text-text focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  <ChevronLeft />
                </button>
              ) : null}
              <span className="min-w-0 truncate font-mono text-[12px] font-medium text-text">{thread.tool || 'subagent'}</span>
              <span className={cn('flex shrink-0 items-center gap-1 text-[11px]', THREAD_STATUS[thread.status].text)}>
                <StatusDot status={thread.status} />
                {THREAD_STATUS[thread.status].word}
              </span>
              <span className="shrink-0 text-[11px] text-text-muted">
                {thread.steps} {thread.steps === 1 ? 'step' : 'steps'}
              </span>
              <button
                type="button"
                aria-label="Close this sub-agent"
                onClick={onClose}
                className="ml-auto! grid size-6 shrink-0 place-items-center rounded text-text-muted hover:text-text focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                <Close />
              </button>
            </div>
            <nav aria-label="Breadcrumb" className="mt-1! flex flex-wrap items-center gap-1 text-[11px] text-text-muted">
              <button
                type="button"
                onClick={onClose}
                className="rounded px-1! hover:text-text focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                Conversation
              </button>
              {shown.map((id, index) => (
                <span key={id} className="flex min-w-0 items-center gap-1">
                  <span aria-hidden="true">/</span>
                  {index < shown.length - 1 ? (
                    <button
                      type="button"
                      onClick={() => onPath(shown.slice(0, index + 1))}
                      className="rounded px-1! font-mono hover:text-text focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                    >
                      {threads.get(id)?.tool || 'subagent'}
                    </button>
                  ) : (
                    <span aria-current="page" className="min-w-0 truncate px-1! text-text">
                      {thread.brief || thread.tool}
                    </span>
                  )}
                </span>
              ))}
            </nav>
            <SubagentDetails
              key={thread.id}
              thread={thread}
              threads={threads}
              labels={labels}
              onOpenDescendant={(below) => onPath([...shown, ...below])}
            />
          </header>

          <div role="log" aria-label={`${thread.tool || 'subagent'} transcript`} className="min-h-0 flex-1 overflow-y-auto px-4! py-3!">
            {thread.rows.length ? (
              <Rows
                rows={thread.rows}
                ctx={{ ...ctx, threads, onFocusChip: focus, running: thread.status === 'running' }}
              />
            ) : (
              <p className="flex items-center gap-2 text-[12px] text-text-muted">
                {thread.status === 'running' ? <Spinner /> : null}
                This sub-agent has not said anything yet.
              </p>
            )}
          </div>
          <SubagentTray
            ids={thread.children}
            threads={threads}
            openId={null}
            onOpen={(id) => onPath([...shown, id])}
            register={register}
            labels={labels}
          />
          {onMessage ? (
            <SubagentMessageBox
              key={thread.id}
              thread={thread}
              disabled={!canMessage}
              onSend={(text) => onMessage(thread, text)}
            />
          ) : null}
        </>
      ) : null}
    </div>
  )
}

/** The sheet's message box. Remounted per sub-agent, so a draft stays with the one it was written to. */
function SubagentMessageBox({
  thread,
  disabled,
  onSend,
}: {
  thread: Thread
  disabled: boolean
  onSend: (text: string) => void
}) {
  const [draft, setDraft] = useState('')
  const name = thread.brief || thread.tool || 'sub-agent'
  // SendMessage needs the CLI's id for it, which comes with its start.
  const waiting = !thread.agentId
  const blocked = disabled || waiting
  const send = (): void => {
    const text = draft.trim()
    if (blocked || !text) return
    onSend(text)
    setDraft('')
  }
  return (
    <div className="shrink-0 border-t border-border p-2!">
      <div className="flex items-end gap-2 rounded-lg border border-border bg-bg px-2.5! py-1.5! focus-within:border-accent/60">
        <textarea
          rows={1}
          value={draft}
          disabled={disabled}
          aria-label={`Message ${name}`}
          placeholder={
            disabled
              ? 'The session is not running'
              : waiting
                ? 'Waiting for this sub-agent to start…'
                : thread.status === 'running'
                  ? `Message ${name}…`
                  : `Message ${name} — it picks up where it left off…`
          }
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault()
              send()
            }
          }}
          className="max-h-40 min-h-[22px] flex-1 resize-none bg-transparent text-[12.5px] leading-relaxed text-text outline-none placeholder:text-text-muted disabled:opacity-60"
        />
        <button
          type="button"
          onClick={send}
          disabled={blocked || !draft.trim()}
          aria-label={`Send to ${name}`}
          className="grid size-6 shrink-0 place-items-center rounded-md bg-accent text-bg transition-colors hover:bg-accent-hover disabled:opacity-40 disabled:hover:bg-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <SendArrow size={11} />
        </button>
      </div>
      <p className="mt-1! px-1! text-[10.5px] text-text-muted">
        Claude passes this on to the sub-agent · Enter to send · Shift+Enter for a new line
      </p>
    </div>
  )
}
