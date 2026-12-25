// The Visual Agent: Claude Code as a conversation rather than a terminal.
//
// Layout, top to bottom: the session bar, the conversation log (with the
// sub-agent sheet sliding in over it from the right), then what Claude is doing
// now, the sub-agent tray and the composer. A /btw aside opens in its own
// full-height panel beside all of this (AsideSplit, wrapped around the panel
// by its host). Files dropped anywhere on the panel join the composer's
// attachments.
//
// A cloud-backed agent (startOptions.cloud, see shared/cloud-native) shows the
// same view with only what a cloud session can do: no model or effort picker,
// asides, restart, end or clear (those drive a local process), and images
// only as attachments. Its session bar is the cloud tab's (CloudBar).

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { VisualAgentAttachment, VisualAgentEvent, VisualAgentSnapshot, VisualAgentStartOptions } from '../../../shared/visual-agent'
import { isInlineImage, modelsOf, subagentRelayText } from '../../../shared/visual-agent'
import { cn } from '../../lib/cn'
import { useDictationStore } from '../../stores/dictationStore'
import { useSessionStore } from '../../stores/sessionStore'
import { EMPTY_VISUAL_AGENT_UI, emptySnapshot, isAskPending, useVisualAgentStore } from '../../stores/visualAgentStore'
import { Banner, Button, EmptyState, IconButton, Spinner } from '../ui'
import { ArrowDownIcon, CloseIcon } from '../ui/icons'
import { readAttachments } from './attachments'
import { sessionCommands, type SlashCommand } from './commands'
import { Composer } from './Composer'
import { useComposerFocus } from './composerFocus'
import { Rows, StreamingText, type RowsContext } from './parts'
import { SessionBar } from './SessionBar'
import { hasEnded, isLive } from './status'
import { SubagentSheet, SubagentTray, useChips } from './SubagentTray'
import { AgentCwd } from './ToolCard'
import { asideOf, buildTranscript, type Thread } from './transcript'
import { TurnStatus } from './TurnStatus'
import { useFileDrop } from './useFileDrop'
import { useStickToBottom } from './useStickToBottom'

export interface VisualAgentPanelProps {
  agentId: string
  startOptions: VisualAgentStartOptions
  visible: boolean
  /**
   * Events from outside the agent, shown in the transcript at their time (a
   * cloud session's voice turns). Never stored with the agent's own.
   */
  extraEvents?: readonly VisualAgentEvent[]
}

/** The agent's events with `extra` slotted in by time (stable: ties keep the agent's first). */
export function withExtraEvents(events: VisualAgentEvent[], extra: readonly VisualAgentEvent[] | undefined): VisualAgentEvent[] {
  if (!extra || extra.length === 0) return events
  const out: VisualAgentEvent[] = []
  const pending = [...extra].sort((a, b) => Date.parse(a.at) - Date.parse(b.at))
  let i = 0
  for (const event of events) {
    const at = Date.parse(event.at)
    while (i < pending.length && Date.parse(pending[i].at) < at) out.push(pending[i++])
    out.push(event)
  }
  while (i < pending.length) out.push(pending[i++])
  return out
}

/** Panel commands that drive a local process (asides, clear, model, effort): not for a cloud session. */
const LOCAL_ONLY_COMMANDS = new Set(['/btw', '/clear', '/model', '/effort'])
const cloudCommands = (commands: readonly SlashCommand[]): SlashCommand[] =>
  commands.filter((command) => !LOCAL_ONLY_COMMANDS.has(command.name))

/** The reading column: the conversation and everything under it line up on it. */
const COLUMN = 'mx-auto w-full max-w-[52rem] px-4'

export function VisualAgentPanel({ agentId, startOptions, visible, extraEvents }: VisualAgentPanelProps) {
  const stored = useVisualAgentStore((s) => s.agents[agentId])
  const ui = useVisualAgentStore((s) => s.ui[agentId]) ?? EMPTY_VISUAL_AGENT_UI
  const error = useVisualAgentStore((s) => s.errors[agentId] ?? null)
  const dictation = useDictationStore((s) => s.enabled)
  const setDictation = useDictationStore((s) => s.setEnabled)
  const smartDictation = useDictationStore((s) => s.smart)
  const actions = useVisualAgentStore.getState()
  const snap = useMemo(
    () => stored ?? emptySnapshot(agentId, startOptions.model),
    [stored, agentId, startOptions.model],
  )

  useEffect(() => {
    void useVisualAgentStore.getState().ensureStarted(startOptions)
    // Start options are read once per agent; later changes don't restart it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [agentId])

  const cloud = !!startOptions.cloud
  const transcript = useMemo(() => buildTranscript(withExtraEvents(snap.events, extraEvents)), [snap.events, extraEvents])
  const asides = useMemo(() => snap.forks.map(asideOf), [snap.forks])
  const commands = useMemo(() => {
    const all = sessionCommands(snap.commands)
    return cloud ? cloudCommands(all) : all
  }, [snap.commands, cloud])
  const models = useMemo(() => modelsOf({ models: snap.models }), [snap.models])
  const subagentLabels = useMemo(
    () => ({ models: new Map(models.map((m) => [m.id, m.label])), sessionEffort: snap.effort ?? null }),
    [models, snap.effort],
  )
  const pendingAsks = useMemo(() => {
    const ids = new Set<string>()
    for (const e of snap.events) if (e.kind === 'ask' && isAskPending(snap, e.id)) ids.add(e.id)
    return ids
  }, [snap])

  const setUi = useCallback((patch: Parameters<typeof actions.setUi>[1]) => actions.setUi(agentId, patch), [actions, agentId])

  const { register, focus: focusChip } = useChips()
  const root = useRef<HTMLDivElement>(null)
  const composer = useRef<HTMLTextAreaElement>(null)

  const sheetOpen = ui.subagentPath.length > 0

  const focus = useComposerFocus({
    composer,
    root,
    onCharacter: (c) => {
      setUi({ draft: (useVisualAgentStore.getState().ui[agentId]?.draft ?? '') + c })
    },
    enabled: visible && !sheetOpen,
  })

  const partialText = snap.partial?.threadId === 'main' ? snap.partial.text : null
  const { log, content, behind, follow, jumpToLatest, logProps } = useStickToBottom(visible, [
    snap.events.length,
    extraEvents?.length,
    partialText,
    asides.length,
  ])

  const running = isLive(snap.state)
  const ended = hasEnded(snap.state)
  const interrupt = (): void => void actions.interrupt(agentId)

  const ctx: RowsContext = {
    threads: transcript.threads,
    onFocusChip: focusChip,
    running,
    asides,
    onOpenAside: (id) => setUi({ openForkId: id }),
    pendingAsks,
    answering: ui.answering,
    onDecide: (id, decision, answers) => void actions.answer(agentId, id, decision, answers),
  }

  const send = (text: string, attachments: VisualAgentAttachment[] = []): void => {
    follow()
    setAttachNotice(null)
    if (attachments.length > 0) setUi({ attachments: [] })
    void actions.send(agentId, text, attachments)
    // A no-worktree agent still called agent-N takes its name from this message.
    void useSessionStore.getState().nameFromFirstMessage(startOptions.sessionId, text)
  }

  // Goes through the main agent: `claude -p` has no way to write into a sub-agent.
  const messageSubagent = (thread: Thread, text: string): void => {
    if (!thread.agentId) return
    void actions.send(agentId, subagentRelayText({ toolUseId: thread.id, agentId: thread.agentId, name: thread.brief || thread.tool }, text))
  }

  const [attachNotice, setAttachNotice] = useState<string | null>(null)
  const addFiles = useCallback(
    async (files: File[]): Promise<void> => {
      const waiting = useVisualAgentStore.getState().ui[agentId]?.attachments ?? []
      const read = await readAttachments(files, waiting.length)
      // A cloud session takes images only (sent inline); other files have nowhere to go.
      const attachments = cloud ? read.attachments.filter((a) => isInlineImage(a)) : read.attachments
      const problems = cloud && attachments.length < read.attachments.length ? ['Cloud sessions take images only', ...read.problems] : read.problems
      setAttachNotice(problems[0] ?? null)
      if (attachments.length === 0) return
      const now = useVisualAgentStore.getState().ui[agentId]?.attachments ?? []
      setUi({ attachments: [...now, ...attachments] })
      composer.current?.focus()
    },
    [agentId, setUi, cloud],
  )
  const removeAttachment = (index: number): void => {
    setAttachNotice(null)
    setUi({ attachments: ui.attachments.filter((_, i) => i !== index) })
  }

  const ready = !ended && snap.state !== 'starting'
  const { dropping, handlers: dropHandlers } = useFileDrop({ enabled: ready, onFiles: (files) => void addFiles(files) })

  const mainRows = transcript.main.rows
  const empty = mainRows.length === 0 && asides.length === 0 && !partialText
  const spoken = useMemo(() => snap.events.some((e) => e.kind === 'text' && e.role === 'user'), [snap.events])

  return (
    <div
      ref={root}
      className={cn('relative flex min-h-0 flex-1 flex-col overflow-hidden bg-bg text-text', !visible && 'hidden')}
      onMouseDown={focus.onMouseDown}
      onClick={focus.onClick}
      {...dropHandlers}
    >
      {dropping ? (
        <div
          aria-hidden="true"
          data-testid="attachment-drop-zone"
          className="pointer-events-none absolute inset-2 z-sticky grid place-items-center rounded-lg border-2 border-dashed border-accent bg-bg text-base opacity-95 font-medium text-text"
        >
          {!ready ? 'Start the session to attach files' : cloud ? 'Drop images to attach' : 'Drop images or files to attach'}
        </div>
      ) : null}
      {cloud ? null : (
        <SessionBar snap={snap} onEnd={() => void actions.stop(agentId)} onRestart={() => void actions.restart(agentId)} />
      )}

      {error ? (
        <Banner
          tone="danger"
          edge
          role="alert"
          actions={
            <IconButton label="Dismiss error" onClick={() => actions.clearError(agentId)}>
              <CloseIcon />
            </IconButton>
          }
        >
          <span className="break-words">{error}</span>
        </Banner>
      ) : null}

      <AgentCwd.Provider value={startOptions.cwd}>
        <div className="relative flex min-h-0 flex-1 flex-col">
          <div
            ref={log}
            role="log"
            aria-label="Conversation"
            aria-busy={running}
            {...logProps}
            className="min-h-0 flex-1 overflow-y-auto"
          >
            <div ref={content} className={cn(COLUMN, 'flex min-h-full flex-col py-4')}>
              {empty ? (
                <Welcome snap={snap} cwd={startOptions.cwd} cloud={cloud} />
              ) : (
                <Rows
                  rows={mainRows}
                  ctx={ctx}
                  tail={partialText ? <StreamingText text={partialText} /> : null}
                />
              )}
            </div>
          </div>

          {behind ? (
            <Button
              variant="secondary"
              size="sm"
              icon={ArrowDownIcon}
              onClick={jumpToLatest}
              className="absolute bottom-3 left-1/2 z-sticky -translate-x-1/2 animate-pop bg-bg-secondary shadow-popover enabled:hover:bg-bg-tertiary"
            >
              Jump to latest
            </Button>
          ) : null}

          <SubagentSheet
            open={sheetOpen}
            path={ui.subagentPath}
            threads={transcript.threads}
            ctx={{ pendingAsks, answering: ui.answering, onDecide: ctx.onDecide }}
            onPath={(next) => setUi({ subagentPath: next })}
            onMessage={messageSubagent}
            canMessage={ready}
            labels={subagentLabels}
            onClose={() => {
              const top = ui.subagentPath[0]
              setUi({ subagentPath: [] })
              if (top) requestAnimationFrame(() => focusChip(top))
            }}
          />
        </div>
      </AgentCwd.Provider>

      <div className={cn(COLUMN, 'shrink-0 pb-3')}>
        <TurnStatus snap={snap} main={transcript.main} onStop={interrupt} />
        <SubagentTray
          ids={transcript.main.children}
          threads={transcript.threads}
          openId={ui.subagentPath[0] ?? null}
          onOpen={(id) => setUi({ subagentPath: ui.subagentPath[0] === id ? [] : [id] })}
          register={register}
          labels={subagentLabels}
        />
        <Composer
          ref={composer}
          draft={ui.draft}
          onDraft={(draft) => setUi({ draft })}
          showKeys={!spoken}
          running={running}
          disabled={!ready}
          placeholder={
            ended
              ? cloud
                ? 'This cloud session has ended'
                : 'This session has ended. Restart it to carry on'
              : snap.state === 'starting'
                ? cloud
                  ? 'Connecting to claude.ai…'
                  : 'Starting Claude…'
                : undefined
          }
          model={snap.model}
          models={models}
          onModel={cloud ? undefined : (model) => void actions.setModel(agentId, model)}
          effort={snap.effort ?? null}
          onEffort={cloud ? undefined : (effort) => void actions.setEffort(agentId, effort)}
          onSend={send}
          attachments={ui.attachments}
          onAddFiles={(files) => void addFiles(files)}
          imagesOnly={cloud}
          onRemoveAttachment={removeAttachment}
          notice={attachNotice}
          onFork={cloud ? undefined : (question) => void actions.fork(agentId, question)}
          onInterrupt={interrupt}
          onClear={cloud ? undefined : () => void actions.restart(agentId, true)}
          commands={commands}
          dictation={dictation}
          onDictation={setDictation}
          smartDictation={smartDictation}
        />
      </div>
    </div>
  )
}

/** Before the first message: what goes here. */
function Welcome({ snap, cwd, cloud }: { snap: VisualAgentSnapshot; cwd: string; cloud: boolean }) {
  if (snap.state === 'starting') {
    return (
      <p className="m-auto flex items-center gap-2 text-sm text-text-muted">
        <Spinner className="text-accent" /> {cloud ? 'Loading the cloud session…' : 'Starting Claude…'}
      </p>
    )
  }
  if (cloud) {
    return <EmptyState title="Nothing here yet" description="This session runs on claude.ai. What Claude says and does there shows up here." />
  }
  return (
    <EmptyState
      title="What should Claude work on?"
      description={
        <>
          It works in{' '}
          <code className="font-mono text-text" title={cwd}>
            {cwd.split(/[\\/]/).filter(Boolean).pop() ?? cwd}
          </code>
          , with its tool calls and diffs shown here.
        </>
      }
    />
  )
}
