import { create } from 'zustand'
import type {
  VisualAgentAskDecision,
  VisualAgentAttachment,
  VisualAgentEvent,
  VisualAgentFork,
  VisualAgentFrame,
  VisualAgentSnapshot,
  VisualAgentStartOptions,
} from '../../shared/visual-agent'
import type { ClaudeEffort } from '../../shared/types'
import { DEFAULT_VISUAL_AGENT_MODEL, splitAttachmentLines, withAttachmentLines } from '../../shared/visual-agent'

/**
 * The preload surface this store drives. Declared locally (and read through a
 * guard) so the renderer compiles and degrades gracefully when the bridge is
 * absent — e.g. a Storybook story that seeds the store directly.
 */
export interface VisualAgentApi {
  start(opts: VisualAgentStartOptions): Promise<VisualAgentSnapshot>
  send(agentId: string, text: string, attachments?: VisualAgentAttachment[]): Promise<unknown> | void
  interrupt(agentId: string): Promise<unknown> | void
  stop(agentId: string): Promise<unknown> | void
  answer(
    agentId: string,
    requestId: string,
    decision: VisualAgentAskDecision,
    answers?: Record<string, string>,
  ): Promise<unknown> | void
  setModel(agentId: string, model: string): Promise<unknown> | void
  setEffort(agentId: string, effort: ClaudeEffort | null): Promise<unknown> | void
  fork(agentId: string, question: string): Promise<{ forkId: string }>
  forkSend(agentId: string, forkId: string, text: string): Promise<unknown> | void
  forkStop(agentId: string, forkId: string): Promise<unknown> | void
  getState(agentId: string): Promise<VisualAgentSnapshot | null>
  onFrame(cb: (agentId: string, frame: VisualAgentFrame) => void): () => void
  /** A cloud-backed agent: re-check its link to claude.ai now. */
  cloudRetry?(agentId: string): Promise<unknown> | void
  /** A cloud-backed agent: whether its view is on screen (the main process polls it faster). */
  cloudFocus?(agentId: string, visible: boolean): Promise<unknown> | void
}

const api = (): VisualAgentApi | null => {
  if (typeof window === 'undefined') return null
  const held = (window as unknown as { api?: { visualAgent?: VisualAgentApi } }).api
  return held?.visualAgent ?? null
}

/* --- pure reducers --------------------------------------------------------- */

export const LOCAL_UUID = 'local:'

export const emptySnapshot = (agentId: string, model = DEFAULT_VISUAL_AGENT_MODEL): VisualAgentSnapshot => ({
  agentId,
  claudeSessionId: null,
  model,
  state: 'starting',
  events: [],
  partial: null,
  usage: null,
  forks: [],
  turnStartedAt: null,
})

/** The person's own message, drawn the moment it is sent. */
export const localMessage = (text: string, n: number, at = new Date().toISOString()): VisualAgentEvent => ({
  kind: 'text',
  role: 'user',
  text,
  uuid: `${LOCAL_UUID}${n}`,
  seq: -1,
  threadId: 'main',
  at,
})

/**
 * Whether an echoed user message is the one drawn locally. The local bubble
 * names its attachments by file name while the echo carries their saved
 * paths, so those lines compare by count. A cloud session's echo carries its
 * images as image blocks (not shown as lines): `textOnly` compares the typed
 * text alone.
 */
const sameMessage = (local: string, echo: string, textOnly = false): boolean => {
  const a = splitAttachmentLines(local)
  const b = splitAttachmentLines(echo)
  return a.text.trim() === b.text.trim() && (textOnly || a.files.length === b.files.length)
}

/**
 * One event appended to a list: duplicates (same uuid) are dropped, and the
 * echo of a message drawn optimistically replaces the local bubble rather than
 * drawing a second one.
 */
export const withEvent = (
  events: VisualAgentEvent[],
  event: VisualAgentEvent,
  opts: { textOnly?: boolean } = {},
): VisualAgentEvent[] => {
  if (events.some((held) => held.uuid === event.uuid)) return events
  if (event.kind === 'text' && event.role === 'user') {
    const at = events.findIndex(
      (held) =>
        held.kind === 'text' &&
        held.role === 'user' &&
        held.uuid.startsWith(LOCAL_UUID) &&
        sameMessage(held.text, event.text, opts.textOnly),
    )
    if (at >= 0) {
      const next = events.slice()
      next[at] = event
      return next
    }
  }
  return [...events, event]
}

/** Two lists unioned by uuid, keeping the first list's order then the second's extras. */
export const mergeEvents = (first: VisualAgentEvent[], second: VisualAgentEvent[]): VisualAgentEvent[] => {
  let out = first
  for (const event of second) out = withEvent(out, event)
  return out
}

const mergeForks = (held: VisualAgentFork[], incoming: VisualAgentFork[]): VisualAgentFork[] =>
  incoming.map((fork) => {
    const was = held.find((f) => f.id === fork.id)
    return was ? { ...fork, events: mergeEvents(fork.events ?? [], was.events) } : { ...fork, events: fork.events ?? [] }
  })

const ENDED = new Set(['idle', 'done', 'failed'])

/** A message drawn optimistically that no history has echoed in this long never will be. */
export const LOCAL_ECHO_MAX_MS = 60_000

/** One frame folded into a snapshot. Pure (given `now`); never mutates its input. */
export const reduceFrame = (snap: VisualAgentSnapshot, frame: VisualAgentFrame, now = Date.now()): VisualAgentSnapshot => {
  switch (frame.t) {
    case 'event': {
      // Only a cloud-backed agent carries a cloud status.
      const events = withEvent(snap.events, frame.event, { textOnly: snap.cloudStatus !== undefined })
      const event = frame.event
      // The final assistant text supersedes the streaming partial on its thread.
      const clears =
        snap.partial !== null &&
        event.kind === 'text' &&
        event.role === 'assistant' &&
        event.threadId === snap.partial.threadId
      if (events === snap.events && !clears) return snap
      return { ...snap, events, partial: clears ? null : snap.partial }
    }
    case 'partial':
      // An empty accumulation is the stream saying "nothing in flight".
      if (!frame.text) return snap.partial === null ? snap : { ...snap, partial: null }
      return { ...snap, partial: { messageId: frame.messageId, threadId: frame.threadId, text: frame.text } }
    case 'state':
      return {
        ...snap,
        state: frame.state,
        turnStartedAt: frame.turnStartedAt,
        partial: ENDED.has(frame.state) ? null : snap.partial,
      }
    case 'session':
      // A model change before any conversation carries an empty id; keep the one we know.
      return { ...snap, claudeSessionId: frame.claudeSessionId || snap.claudeSessionId, model: frame.model || snap.model }
    case 'usage':
      return { ...snap, usage: frame.usage }
    case 'commands':
      return { ...snap, commands: frame.commands }
    case 'models':
      return { ...snap, models: frame.models }
    case 'effort':
      return { ...snap, effort: frame.effort }
    case 'forks':
      return { ...snap, forks: mergeForks(snap.forks, frame.forks) }
    case 'fork-event': {
      const at = snap.forks.findIndex((f) => f.id === frame.forkId)
      if (at < 0) return snap
      const fork = snap.forks[at]
      const events = withEvent(fork.events, frame.event)
      if (events === fork.events) return snap
      const forks = snap.forks.slice()
      forks[at] = { ...fork, events }
      return { ...snap, forks }
    }
    case 'cloud-status':
      return { ...snap, cloudStatus: frame.status }
    case 'events-reset': {
      // Keep only messages drawn optimistically that the history has not echoed
      // yet, and only recent ones: an older one was sent long before this history.
      const pending = snap.events.filter((e) => e.uuid.startsWith(LOCAL_UUID) && now - Date.parse(e.at) < LOCAL_ECHO_MAX_MS)
      return { ...snap, events: pending, partial: null }
    }
    case 'error':
      return snap
  }
}

/** A snapshot from `start`/`getState` merged over what frames already delivered. */
export const mergeSnapshot = (held: VisualAgentSnapshot | undefined, incoming: VisualAgentSnapshot): VisualAgentSnapshot => {
  if (!held) return incoming
  // A state frame can overtake the start reply (the process reports idle
  // before `start` resolves with its earlier 'starting' snapshot). 'starting'
  // is the least-informed state, so never let it overwrite a later one.
  const keepHeldState = incoming.state === 'starting' && held.state !== 'starting'
  return {
    ...incoming,
    ...(keepHeldState ? { state: held.state, turnStartedAt: held.turnStartedAt } : {}),
    events: mergeEvents(incoming.events, held.events),
    forks: mergeForks(held.forks, incoming.forks),
    // A commands frame can likewise beat the snapshot that would carry it.
    ...(incoming.commands || held.commands ? { commands: incoming.commands ?? held.commands } : {}),
    ...(incoming.models || held.models ? { models: incoming.models ?? held.models } : {}),
  }
}

/** Whether an ask can still be answered: undecided, live (not replayed), on a run that is waiting. */
export const isAskPending = (snap: VisualAgentSnapshot, askId: string): boolean => {
  if (snap.state !== 'needs-input' && snap.state !== 'running') return false
  // A replayed ask belongs to a process that is gone: it can never be answered.
  if (snap.events.some((e) => e.kind === 'ask' && e.id === askId && e.replayed)) return false
  return !snap.events.some((e) => e.kind === 'ask-result' && e.id === askId)
}

/* --- the store ------------------------------------------------------------- */

interface VisualAgentUi {
  draft: string
  /** Files waiting in the composer to go with the next message. */
  attachments: VisualAgentAttachment[]
  /** The fork whose aside panel is open, or null. */
  openForkId: string | null
  /** What is typed in each aside's chat bar, by fork id. */
  asideDrafts: Record<string, string>
  /** Breadcrumb of sub-agent thread ids open in the right-hand sheet. */
  subagentPath: string[]
  /** An ask whose answer is in flight. */
  answering: string | null
}

const EMPTY_UI: VisualAgentUi = { draft: '', attachments: [], openForkId: null, asideDrafts: {}, subagentPath: [], answering: null }

interface VisualAgentStoreState {
  agents: Record<string, VisualAgentSnapshot>
  errors: Record<string, string | null>
  ui: Record<string, VisualAgentUi>
  options: Record<string, VisualAgentStartOptions>

  ensureStarted: (opts: VisualAgentStartOptions) => Promise<void>
  /**
   * Make sure the agent runs and gets `opts.initialPrompt` as a turn: as its
   * first message when this starts it, or sent once a running (or starting)
   * agent is ready — so a prompt is never dropped because the tab's panel
   * happened to start the agent first.
   */
  startWithPrompt: (opts: VisualAgentStartOptions) => Promise<void>
  /** Fold one frame into the matching agent. Exposed for tests and stories. */
  applyFrame: (agentId: string, frame: VisualAgentFrame) => void
  /** Replace an agent's snapshot outright (stories, tests). */
  seed: (snapshot: VisualAgentSnapshot, ui?: Partial<VisualAgentUi>) => void

  send: (agentId: string, text: string, attachments?: VisualAgentAttachment[]) => Promise<void>
  interrupt: (agentId: string) => Promise<void>
  stop: (agentId: string) => Promise<void>
  /** Stop and start again, resuming the same Claude conversation unless `fresh`. */
  restart: (agentId: string, fresh?: boolean) => Promise<void>
  /**
   * Stop an agent and forget this renderer's hold on it, so a later
   * `ensureStarted` (tab reopened, view switched back) respawns it.
   */
  release: (agentId: string) => Promise<void>
  /** Release every agent started for a session (session deleted). */
  releaseSession: (sessionId: string) => Promise<void>
  answer: (
    agentId: string,
    requestId: string,
    decision: VisualAgentAskDecision,
    answers?: Record<string, string>,
  ) => Promise<void>
  setModel: (agentId: string, model: string) => Promise<void>
  /** Change the model effort (null: the account default); restarts the process between turns. */
  setEffort: (agentId: string, effort: ClaudeEffort | null) => Promise<void>
  fork: (agentId: string, question: string) => Promise<string | null>
  /** A follow-up in an open aside: carries that side conversation on, never the main one. */
  forkSend: (agentId: string, forkId: string, text: string) => Promise<void>
  forkStop: (agentId: string, forkId: string) => Promise<void>

  /** A cloud-backed agent: re-check its link to claude.ai now (after a sign-in or browser check). */
  cloudRetry: (agentId: string) => Promise<void>
  /** A cloud-backed agent: tell the main process whether its view is on screen. */
  cloudFocus: (agentId: string, visible: boolean) => void

  setUi: (agentId: string, patch: Partial<VisualAgentUi>) => void
  clearError: (agentId: string) => void
}

let localCount = 0

let unsubscribe: (() => void) | null = null
const inFlight = new Map<string, Promise<void>>()
/** Agents this renderer has fetched a snapshot for (frames alone don't count). */
const started = new Set<string>()
/** Agents stopped by `release`, to be respawned (not just re-read) when started again. */
const released = new Set<string>()
/** Bumped by every `release`: a start still in flight from before it is dropped. */
const releases = new Map<string, number>()

const errorText = (error: unknown): string => (error instanceof Error ? error.message : String(error))

export const useVisualAgentStore = create<VisualAgentStoreState>((set, get) => {
  const subscribe = (): void => {
    if (unsubscribe) return
    const bridge = api()
    if (!bridge) return
    unsubscribe = bridge.onFrame((agentId, frame) => get().applyFrame(agentId, frame))
  }

  const patchSnap = (agentId: string, fn: (snap: VisualAgentSnapshot) => VisualAgentSnapshot): void =>
    set((s) => {
      const held = s.agents[agentId] ?? emptySnapshot(agentId)
      const next = fn(held)
      return next === held ? s : { agents: { ...s.agents, [agentId]: next } }
    })

  const fail = (agentId: string, error: unknown): void =>
    set((s) => ({ errors: { ...s.errors, [agentId]: errorText(error) } }))

  const startFresh = async (opts: VisualAgentStartOptions): Promise<void> => {
    const bridge = api()
    if (!bridge) {
      fail(opts.agentId, 'The Visual Agent bridge is not available')
      return
    }
    subscribe()
    const epoch = releases.get(opts.agentId) ?? 0
    const releasedMeanwhile = (): boolean => (releases.get(opts.agentId) ?? 0) !== epoch
    try {
      // A cloud agent may be a background poller with no history yet: `start`
      // upgrades it (and is a no-op for one already started).
      const existing = opts.cloud ? null : await bridge.getState(opts.agentId)
      // An agent this renderer released (tab closed, view switched) comes back
      // on its conversation rather than as an ended transcript.
      const revive = existing !== null && released.has(opts.agentId) && (existing.state === 'done' || existing.state === 'failed')
      released.delete(opts.agentId)
      const snap =
        existing && !revive
          ? existing
          : // A revived agent keeps the effort it was last switched to.
            await bridge.start(existing ? { ...opts, effort: existing.effort ?? null } : opts)
      if (releasedMeanwhile()) {
        // A cloud agent this start raced with a release of (a teleport): its
        // stop may have gone first, so stop it again unless it was asked for since.
        if (opts.cloud && !inFlight.has(opts.agentId) && !started.has(opts.agentId)) void Promise.resolve(bridge.stop(opts.agentId)).catch(() => {})
        return
      }
      started.add(opts.agentId)
      set((s) => ({ agents: { ...s.agents, [opts.agentId]: mergeSnapshot(s.agents[opts.agentId], snap) } }))
    } catch (error) {
      if (releasedMeanwhile()) return
      fail(opts.agentId, error)
      patchSnap(opts.agentId, (snap) => ({ ...snap, state: 'failed' }))
    }
  }

  return {
    agents: {},
    errors: {},
    ui: {},
    options: {},

    ensureStarted: async (opts) => {
      set((s) => ({ options: { ...s.options, [opts.agentId]: opts } }))
      subscribe()
      if (started.has(opts.agentId)) return
      const pending = inFlight.get(opts.agentId)
      if (pending) return pending
      const run: Promise<void> = startFresh(opts).finally(() => {
        // Not one started since a release dropped this one.
        if (inFlight.get(opts.agentId) === run) inFlight.delete(opts.agentId)
      })
      inFlight.set(opts.agentId, run)
      return run
    },

    startWithPrompt: async (opts) => {
      const id = opts.agentId
      const snap = get().agents[id]
      const ended = snap?.state === 'done' || snap?.state === 'failed'
      if (started.has(id) && ended) {
        // Ended agent: respawn it on its conversation, prompt first.
        started.delete(id)
        released.add(id)
      }
      const live = inFlight.has(id) || started.has(id)
      if (!live) return get().ensureStarted(opts)
      await get().ensureStarted({ ...opts, initialPrompt: null })
      if (opts.initialPrompt) await get().send(id, opts.initialPrompt)
    },

    applyFrame: (agentId, frame) => {
      if (frame.t === 'error') {
        set((s) => ({ errors: { ...s.errors, [agentId]: frame.message } }))
        return
      }
      patchSnap(agentId, (snap) => reduceFrame(snap, frame))
      // An answer is settled once its ask-result arrives.
      if (frame.t === 'event' && frame.event.kind === 'ask-result') {
        const ui = get().ui[agentId]
        if (ui?.answering === frame.event.id) get().setUi(agentId, { answering: null })
      }
    },

    seed: (snapshot, ui) => {
      started.add(snapshot.agentId)
      set((s) => ({
        agents: { ...s.agents, [snapshot.agentId]: snapshot },
        ui: { ...s.ui, [snapshot.agentId]: { ...EMPTY_UI, ...s.ui[snapshot.agentId], ...ui } },
      }))
    },

    send: async (agentId, text, attachments = []) => {
      if (!text.trim() && attachments.length === 0) return
      const shown = withAttachmentLines(text, attachments.map((a) => a.name))
      const local = localMessage(shown, ++localCount)
      patchSnap(agentId, (snap) => ({ ...snap, events: [...snap.events, local] }))
      try {
        await (attachments.length > 0 ? api()?.send(agentId, text, attachments) : api()?.send(agentId, text))
      } catch (error) {
        fail(agentId, error)
      }
    },

    interrupt: async (agentId) => {
      try {
        await api()?.interrupt(agentId)
      } catch (error) {
        fail(agentId, error)
      }
    },

    stop: async (agentId) => {
      try {
        await api()?.stop(agentId)
      } catch (error) {
        fail(agentId, error)
      }
    },

    restart: async (agentId, fresh = false) => {
      const opts = get().options[agentId]
      const snap = get().agents[agentId]
      if (!opts) return
      try {
        await api()?.stop(agentId)
      } catch {
        /* already gone */
      }
      started.delete(agentId)
      set((s) => {
        const agents = { ...s.agents }
        delete agents[agentId]
        return { agents, errors: { ...s.errors, [agentId]: null } }
      })
      const resume = fresh ? null : (snap?.claudeSessionId ?? opts.resumeClaudeSessionId ?? null)
      const bridge = api()
      if (!bridge) return
      subscribe()
      try {
        // Straight to start: the main process respawns an ended agent (and
        // drops its conversation when `fresh`), where getState would only
        // hand back the ended transcript.
        const next = await bridge.start({
          ...opts,
          model: snap?.model ?? opts.model,
          effort: snap ? (snap.effort ?? null) : opts.effort,
          resumeClaudeSessionId: resume,
          initialPrompt: null,
          fresh,
        })
        started.add(agentId)
        set((s) => ({ agents: { ...s.agents, [agentId]: mergeSnapshot(s.agents[agentId], next) } }))
      } catch (error) {
        fail(agentId, error)
        patchSnap(agentId, (held) => ({ ...held, state: 'failed' }))
      }
    },

    release: async (agentId) => {
      const wasHeld = started.has(agentId) || inFlight.has(agentId) || !!get().options[agentId]
      started.delete(agentId)
      if (!wasHeld) return
      released.add(agentId)
      releases.set(agentId, (releases.get(agentId) ?? 0) + 1)
      if (get().options[agentId]?.cloud) {
        // A cloud agent is let go entirely (teleporting, no longer a cloud
        // session): a later ensure starts it afresh, and nothing reads it as live.
        inFlight.delete(agentId)
        set((s) => {
          const { [agentId]: _, ...options } = s.options
          const snap = s.agents[agentId]
          return { options, ...(snap ? { agents: { ...s.agents, [agentId]: { ...snap, cloudStatus: undefined } } } : {}) }
        })
      }
      try {
        await api()?.stop(agentId)
      } catch {
        /* already gone */
      }
    },

    releaseSession: async (sessionId) => {
      const ids = Object.values(get().options)
        .filter((opts) => opts.sessionId === sessionId)
        .map((opts) => opts.agentId)
      await Promise.all(ids.map((id) => get().release(id)))
    },

    answer: async (agentId, requestId, decision, answers) => {
      get().setUi(agentId, { answering: requestId })
      try {
        await api()?.answer(agentId, requestId, decision, answers)
      } catch (error) {
        get().setUi(agentId, { answering: null })
        fail(agentId, error)
      }
    },

    setModel: async (agentId, model) => {
      patchSnap(agentId, (snap) => ({ ...snap, model }))
      try {
        await api()?.setModel(agentId, model)
      } catch (error) {
        fail(agentId, error)
      }
    },

    setEffort: async (agentId, effort) => {
      const before = get().agents[agentId]?.effort ?? null
      patchSnap(agentId, (snap) => ({ ...snap, effort }))
      try {
        await api()?.setEffort(agentId, effort)
      } catch (error) {
        patchSnap(agentId, (snap) => ({ ...snap, effort: before }))
        fail(agentId, error)
      }
    },

    fork: async (agentId, question) => {
      const bridge = api()
      if (!bridge || !question.trim()) return null
      try {
        const { forkId } = await bridge.fork(agentId, question.trim())
        get().setUi(agentId, { openForkId: forkId })
        return forkId
      } catch (error) {
        fail(agentId, error)
        return null
      }
    },

    forkSend: async (agentId, forkId, text) => {
      if (!text.trim()) return
      try {
        await api()?.forkSend(agentId, forkId, text.trim())
      } catch (error) {
        fail(agentId, error)
      }
    },

    forkStop: async (agentId, forkId) => {
      try {
        await api()?.forkStop(agentId, forkId)
      } catch (error) {
        fail(agentId, error)
      }
    },

    cloudRetry: async (agentId) => {
      try {
        await api()?.cloudRetry?.(agentId)
      } catch (error) {
        fail(agentId, error)
      }
    },

    cloudFocus: (agentId, visible) => {
      void Promise.resolve(api()?.cloudFocus?.(agentId, visible)).catch(() => {})
    },

    setUi: (agentId, patch) =>
      set((s) => ({ ui: { ...s.ui, [agentId]: { ...EMPTY_UI, ...s.ui[agentId], ...patch } } })),

    clearError: (agentId) => set((s) => ({ errors: { ...s.errors, [agentId]: null } })),
  }
})

export const visualAgentUi = (agentId: string): VisualAgentUi =>
  useVisualAgentStore.getState().ui[agentId] ?? EMPTY_UI

export { EMPTY_UI as EMPTY_VISUAL_AGENT_UI }
export type { VisualAgentUi }

/** Test-only: drop the frame subscription so a fresh `window.api` is picked up. */
export const __resetVisualAgentSubscription = (): void => {
  unsubscribe?.()
  unsubscribe = null
  inFlight.clear()
  started.clear()
  released.clear()
  releases.clear()
}
