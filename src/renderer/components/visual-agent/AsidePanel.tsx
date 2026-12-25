// A /btw aside: a second conversation, forked from the main one as it stood,
// in a full-height panel that slides out from the right edge of the Agent
// tab. It has its own chat bar, so the aside can be carried on (each
// follow-up resumes the fork, never the main conversation) and then closed to
// go back to the main chat. Nothing it says goes back into the main one.
//
// AsideSplit lays the panel beside everything else in the tab. On the core
// Agent tab it wraps the link browser too, so an open browser sits between
// the main conversation and the aside.

import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { VisualAgentEvent, VisualAgentFork } from '../../../shared/visual-agent'
import { cn } from '../../lib/cn'
import { EMPTY_VISUAL_AGENT_UI, useVisualAgentStore } from '../../stores/visualAgentStore'
import { DragShield } from '../cloud/webviewLayer'
import { Button, IconButton, PanelHeader, Spinner, SplitDivider } from '../ui'
import { CloseIcon, StopIcon } from '../ui/icons'
import { MessageBox } from './MessageBox'
import { Rows } from './parts'
import { ThreadStatusLabel } from './status'
import { useLatched } from './SubagentTray'
import { asideOf, buildTranscript } from './transcript'

/** How long the panel takes to slide in or out. */
export const ASIDE_SLIDE_MS = 200
export const DEFAULT_ASIDE_WIDTH = 420
export const MIN_ASIDE_WIDTH = 300
/** The aside never takes more than this share of the tab. */
const MAX_ASIDE_SHARE = 0.6
const WIDTH_STEP = 24

const noop = (): void => undefined

export const clampAsideWidth = (width: number, total: number): number => {
  const max = Math.max(MIN_ASIDE_WIDTH, total * MAX_ASIDE_SHARE)
  if (!Number.isFinite(width)) return DEFAULT_ASIDE_WIDTH
  return Math.round(Math.min(max, Math.max(MIN_ASIDE_WIDTH, width)))
}

/** The aside's conversation: the question that opened it, then everything since. */
export const asideEvents = (fork: VisualAgentFork): VisualAgentEvent[] => [
  {
    uuid: `${fork.id}:question`,
    seq: -1,
    threadId: 'main',
    at: fork.startedAt,
    kind: 'text',
    role: 'user',
    text: fork.question,
  },
  ...fork.events,
]

export interface AsideSplitProps {
  /** The visual agent whose asides open here. */
  agentId: string
  visible: boolean
  children: ReactNode
  /** Clicks on web links inside the aside (the Agent tab sends them to its link browser). */
  onLinkClickCapture?: (event: React.MouseEvent) => void
}

export function AsideSplit({ agentId, visible, children, onLinkClickCapture }: AsideSplitProps) {
  const openForkId = useVisualAgentStore((s) => s.ui[agentId]?.openForkId ?? null)
  const fork = useVisualAgentStore((s) =>
    openForkId ? (s.agents[agentId]?.forks.find((f) => f.id === openForkId) ?? null) : null,
  )
  const shownFork = useLatched(fork, ASIDE_SLIDE_MS)
  const container = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(DEFAULT_ASIDE_WIDTH)
  const [dragging, setDragging] = useState(false)

  // Slide in after a first frame at zero width; out by going back to zero.
  const [shown, setShown] = useState(false)
  const isOpen = fork !== null
  useEffect(() => {
    if (!isOpen) {
      setShown(false)
      return
    }
    const raf = requestAnimationFrame(() => setShown(true))
    return () => cancelAnimationFrame(raf)
  }, [isOpen])

  const close = useCallback(() => {
    useVisualAgentStore.getState().setUi(agentId, { openForkId: null })
    // Back to the main chat's composer.
    requestAnimationFrame(() =>
      container.current?.querySelector<HTMLTextAreaElement>('textarea[aria-label="Message Claude"]')?.focus(),
    )
  }, [agentId])

  const total = container.current?.getBoundingClientRect().width ?? 0
  const open = isOpen && shown
  const asideWidth = open ? (total > 0 ? clampAsideWidth(width, total) : width) : 0

  return (
    <div ref={container} className={cn('relative flex min-h-0 min-w-0 flex-1', !visible && 'hidden')} data-testid="aside-split">
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">{children}</div>

      {shownFork ? (
        <>
          {open ? (
            <SplitDivider
              label="Resize the aside"
              title="Drag to resize, double-click to reset"
              testId="aside-divider"
              value={asideWidth}
              min={MIN_ASIDE_WIDTH}
              container={container}
              onResize={(next, of) => setWidth(clampAsideWidth(next, of))}
              onStep={(direction) => setWidth(clampAsideWidth(asideWidth + direction * WIDTH_STEP, total))}
              onReset={() => setWidth(DEFAULT_ASIDE_WIDTH)}
              onDragging={setDragging}
            />
          ) : null}
          <div
            className={cn(
              'relative flex min-h-0 shrink-0 flex-col overflow-hidden',
              !dragging && 'transition-[width] ease-out',
            )}
            style={{ width: asideWidth, transitionDuration: `${ASIDE_SLIDE_MS}ms` }}
            onClickCapture={onLinkClickCapture}
          >
            <AsidePanel
              agentId={agentId}
              fork={shownFork}
              open={isOpen}
              width={Math.max(asideWidth, MIN_ASIDE_WIDTH)}
              onClose={close}
            />
          </div>
        </>
      ) : null}

      {dragging ? <DragShield /> : null}
    </div>
  )
}

export function AsidePanel({
  agentId,
  fork,
  open,
  width,
  onClose,
}: {
  agentId: string
  fork: VisualAgentFork
  /** False while it slides away: it is drawn but takes no input. */
  open: boolean
  /** The width it lays out at, kept while the column slides so nothing reflows. */
  width: number
  onClose: () => void
}) {
  const actions = useVisualAgentStore.getState()
  const draft = useVisualAgentStore((s) => s.ui[agentId]?.asideDrafts?.[fork.id] ?? '')
  const events = useMemo(() => asideEvents(fork), [fork])
  const transcript = useMemo(() => buildTranscript(events), [events])
  const aside = asideOf(fork)
  const running = aside.status === 'running'
  const input = useRef<HTMLTextAreaElement>(null)
  const log = useRef<HTMLDivElement>(null)

  const setDraft = (text: string): void => {
    const drafts = useVisualAgentStore.getState().ui[agentId]?.asideDrafts ?? EMPTY_VISUAL_AGENT_UI.asideDrafts
    actions.setUi(agentId, { asideDrafts: { ...drafts, [fork.id]: text } })
  }

  useEffect(() => {
    if (open) input.current?.focus()
  }, [open, fork.id])

  // Follow the answer as it comes in.
  useLayoutEffect(() => {
    const el = log.current
    if (el) el.scrollTop = el.scrollHeight
  }, [events.length, fork.id])

  const send = (): void => {
    const text = draft.trim()
    if (!text || running) return
    setDraft('')
    void actions.forkSend(agentId, fork.id, text)
  }

  return (
    <section
      role="complementary"
      aria-label={`Aside: ${aside.question}`}
      aria-hidden={!open}
      inert={!open}
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || event.defaultPrevented) return
        event.stopPropagation()
        onClose()
      }}
      className="flex h-full min-h-0 flex-col border-l border-border bg-bg-secondary"
      style={{ width }}
      data-testid="aside-panel"
    >
      <PanelHeader
        title="Aside"
        meta={<ThreadStatusLabel status={aside.status} />}
        actions={
          <>
            {running ? (
              <Button variant="ghost" size="sm" icon={StopIcon} onClick={() => void actions.forkStop(agentId, fork.id)}>
                Stop
              </Button>
            ) : null}
            <IconButton label="Close the aside" onClick={onClose}>
              <CloseIcon />
            </IconButton>
          </>
        }
      />

      <div ref={log} role="log" aria-label={`Aside: ${aside.question}`} aria-busy={running} className="min-h-0 flex-1 overflow-y-auto p-3">
        <p className="mb-3 text-xs text-text-muted">Forked from the conversation as it stood. Nothing said here goes back into it.</p>
        <Rows rows={transcript.main.rows} ctx={{ threads: transcript.threads, onFocusChip: noop, running }} />
        {running ? (
          <p className="mt-3 flex items-center gap-2 text-sm text-text-muted">
            <Spinner className="text-accent" /> Answering…
          </p>
        ) : null}
      </div>

      <MessageBox
        ref={input}
        label="Follow up in the aside"
        sendLabel="Send in the aside"
        placeholder={running ? 'Waiting for the answer…' : 'Follow up in the aside…'}
        value={draft}
        onChange={setDraft}
        onSend={send}
        blocked={running}
      />
    </section>
  )
}
