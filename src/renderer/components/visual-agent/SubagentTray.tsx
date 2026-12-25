// Sub-agents live in a tray under the conversation and open in a sheet that
// slides in from the right, never spliced into the thread that started them.
// Nested sub-agents are reached through the sheet's own tray, with a
// breadcrumb back up. The sheet ends in a message box: what is typed there
// goes to the main agent, which passes it on with SendMessage.

import React, { useCallback, useEffect, useRef, useState } from 'react'
import { cn } from '../../lib/cn'
import { Button, EmptyState, IconButton, PanelHeader, Pressable, SectionLabel, Spinner, StatusDot } from '../ui'
import { ArrowLeftIcon, ChevronRightIcon, CloseIcon } from '../ui/icons'
import { MessageBox } from './MessageBox'
import { Rows, type RowsContext } from './parts'
import { THREAD_STATUS, ThreadStatusLabel } from './status'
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

/** Registry of tray buttons, so a sub-agent's line in the thread can move focus to its own. */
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
  // Only what the call asked for or the CLI reported: no guesses here.
  const model = modelText(thread, labels)
  const effort = thread.info.effort ? effortName(thread.info.effort) : null
  const tag = [model, effort].filter(Boolean).join(' · ')
  return (
    <Pressable
      ref={(element) => register(thread.id, element)}
      onClick={onOpen}
      aria-pressed={open}
      title={subagentSummary(thread, labels)}
      aria-label={`${name}${thread.brief ? `: ${thread.brief}` : ''} (${status.word}, ${steps}${model ? `, model ${model}` : ''}${effort ? `, effort ${effort}` : ''})`}
      className={cn(
        'inline-flex h-6 shrink-0 items-center gap-1.5 rounded-md border px-2 text-xs text-text',
        open ? 'border-accent-border bg-accent-subtle' : 'border-border hover:bg-hover'
      )}
    >
      {thread.status === 'running' ? <Spinner size={10} className="text-accent" /> : <StatusDot tone={status.tone} />}
      <span aria-hidden="true" className="max-w-56 truncate">
        {thread.brief || name}
      </span>
      {tag ? (
        <span aria-hidden="true" className="shrink-0 text-text-muted">
          {tag}
        </span>
      ) : null}
    </Pressable>
  )
}

export function SubagentTray({
  ids,
  threads,
  openId,
  onOpen,
  register,
  labels,
  className,
}: {
  ids: string[]
  threads: Map<string, Thread>
  openId: string | null
  onOpen: (id: string) => void
  register: (id: string, element: HTMLButtonElement | null) => void
  /** Model names and the session's effort. */
  labels?: SubagentLabels
  className?: string
}) {
  if (!ids.length) return null
  return (
    <div
      role="group"
      aria-label="Subagents"
      className={cn('flex shrink-0 items-center gap-1.5 overflow-x-auto py-1.5 [scrollbar-width:none]', className)}
    >
      <SectionLabel className="shrink-0 pr-1">Sub-agents</SectionLabel>
      {/* `ids` is in start order. Newest first keeps the ones still working in view. */}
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
        'absolute inset-y-0 right-0 z-sticky flex w-full max-w-xl flex-col border-l border-border bg-bg shadow-dialog outline-none',
        'transition-[transform,opacity] duration-200 ease-out',
        open ? 'translate-x-0 opacity-100' : 'pointer-events-none translate-x-full opacity-0',
      )}
      inert={!open}
    >
      {thread && shown ? (
        <>
          <PanelHeader
            className="bg-bg-secondary"
            leading={
              shown.length > 1 ? (
                <IconButton label="Back to the sub-agent that started this one" onClick={() => onPath(shown.slice(0, -1))}>
                  <ArrowLeftIcon />
                </IconButton>
              ) : null
            }
            title={thread.brief || thread.tool || 'Sub-agent'}
            meta={<ThreadStatusLabel status={thread.status} />}
            actions={
              <IconButton label="Close this sub-agent" onClick={onClose}>
                <CloseIcon />
              </IconButton>
            }
          />
          <div className="shrink-0 border-b border-border px-3 py-2">
            {shown.length > 1 ? (
              <nav aria-label="Breadcrumb" className="mb-1 -ml-2 flex min-w-0 items-center text-xs text-text-muted">
                {shown.slice(0, -1).map((id, index) => (
                  <React.Fragment key={id}>
                    <Button variant="ghost" size="sm" className="min-w-0 shrink font-normal" onClick={() => onPath(shown.slice(0, index + 1))}>
                      <span className="truncate">{threads.get(id)?.brief || threads.get(id)?.tool || 'Sub-agent'}</span>
                    </Button>
                    <ChevronRightIcon size={12} />
                  </React.Fragment>
                ))}
                <span aria-current="page" className="min-w-0 truncate px-2 text-text">
                  {thread.brief || thread.tool}
                </span>
              </nav>
            ) : null}
            <SubagentDetails
              key={thread.id}
              thread={thread}
              threads={threads}
              labels={labels}
              onOpenDescendant={(below) => onPath([...shown, ...below])}
            />
          </div>

          <div role="log" aria-label={`${thread.tool || 'subagent'} transcript`} className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
            {thread.rows.length ? (
              <Rows
                rows={thread.rows}
                ctx={{ ...ctx, threads, onFocusChip: focus, running: thread.status === 'running' }}
              />
            ) : (
              <EmptyState
                title={thread.status === 'running' ? 'Getting started' : 'Nothing to show'}
                description={thread.status === 'running' ? 'What it says and does shows up here.' : 'This sub-agent ended without saying anything.'}
              />
            )}
          </div>
          <SubagentTray
            ids={thread.children}
            threads={threads}
            openId={null}
            onOpen={(id) => onPath([...shown, id])}
            register={register}
            labels={labels}
            className="border-t border-border px-3"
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
    <MessageBox
      label={`Message ${name}`}
      sendLabel={`Send to ${name}`}
      title="Claude passes this on to the sub-agent"
      value={draft}
      onChange={setDraft}
      onSend={send}
      disabled={disabled}
      blocked={blocked}
      placeholder={
        disabled
          ? 'The session is not running'
          : waiting
            ? 'Waiting for this sub-agent to start…'
            : thread.status === 'running'
              ? 'Message this sub-agent…'
              : 'Message this sub-agent to pick up where it left off…'
      }
    />
  )
}
