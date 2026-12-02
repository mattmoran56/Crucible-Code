/**
 * Visual Agent registry: one long-lived `claude -p --input-format stream-json`
 * process per agent, driven over stdin/stdout instead of a PTY.
 *
 * Port of meet-jef's `packages/server/src/agent-sessions.ts`, adapted from
 * `docker exec` to a local `child_process.spawn`.
 *
 * PERMISSIONS (CLAUDE.md, non-negotiable): no `--dangerously-skip-permissions`
 * and no `--permission-mode` of any kind — `AUTO_PERMISSION_MODE_ARGS` (empty)
 * only, so the CLI inherits the user's configured default (auto). The worktree
 * is prepped exactly like a terminal spawn (hook settings), and permission questions the CLI escalates arrive as
 * `control_request` `can_use_tool` on the stream and are answered by a person
 * in the UI.
 */
import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { app, type BrowserWindow } from 'electron'
import { IPC } from '../../../shared/constants'
import {
  DEFAULT_VISUAL_AGENT_MODEL,
  type VisualAgentAskDecision,
  type VisualAgentCommand,
  type VisualAgentEvent,
  type VisualAgentFork,
  type VisualAgentFrame,
  type VisualAgentModel,
  type VisualAgentRunState,
  type VisualAgentSnapshot,
  type VisualAgentStartOptions,
  withAttachmentLines,
} from '../../../shared/visual-agent'
import { isClaudeEffort, type ClaudeEffort, type HookType } from '../../../shared/types'
import { emitToRenderer } from '../event-bus'
import { handleHookEvent, VISUAL_AGENT_HOOK_TAB } from '../notification-server'
import { killChildTree } from '../claude-headless.service'
import { writeClaudeHookSettings } from '../hook.service'
import { scrubInheritedClaudeSession } from '../claude-env'
import { crucibleMcpArgs } from '../session-dispatch.service'
import {
  QUESTION_TOOL,
  agentArgv,
  forkArgv,
  forkFollowUpArgv,
  initializeFrame,
  interruptFrame,
  isValidModel,
  permissionResponseFrame,
  questionAnswerFrame,
  resolveModel,
  setModelFrame,
  sideQuestionPreamble,
  userMessageFrame,
} from './launch'
import { attachmentsDir, checkAttachments, saveAttachments } from './attachments'
import {
  assistantMessageIdIn,
  commandsIn,
  controlResponseIn,
  conversationIdIn,
  initCommandNamesIn,
  initModelIn,
  lineReader,
  modelsIn,
  normalise,
  partialDeltaIn,
  permissionRequestIn,
  rateLimitsIn,
  resultSpendIn,
  usageIn,
  usageTotal,
  type NormaliseContext,
  type PermissionRequest,
} from './normalise'
import { TranscriptWriter, readTranscript } from './transcript-store'
import { readClaudeTranscript } from './claude-transcript'
import { reportAgentSpend, reportRateLimits, type AgentSpend } from '../usage.service'

export const MAX_LIVE_FORKS = 3
const MAX_NOISE_LINES = 20
const INTERRUPT_FALLBACK_MS = 3000
const SET_MODEL_FALLBACK_MS = 10000
const RESTART_EXIT_WAIT_MS = 3000
const INITIALIZE_WAIT_MS = 30000
/**
 * How many events an agent keeps in memory (live and replayed). Older ones
 * are dropped from the snapshot; the full conversation stays on disk.
 */
export const MAX_HELD_EVENTS = 5000
/** A tool result longer than this (file contents, command output) is cut down in memory. */
export const MAX_TOOL_RESULT_CHARS = 32 * 1024

type Child = ChildProcessWithoutNullStreams

interface PendingControl {
  kind: 'interrupt' | 'set_model' | 'initialize'
  model?: string
  timer: ReturnType<typeof setTimeout>
}

interface LiveFork {
  info: VisualAgentFork
  child: Child | null
  /** One normaliser context across the fork's runs, so seq keeps counting up. */
  ctx: NormaliseContext
}

interface LiveAgent {
  agentId: string
  opts: VisualAgentStartOptions
  model: string
  /** `--effort` for the process; null: the account default. */
  effort: ClaudeEffort | null
  claudeSessionId: string | null
  state: VisualAgentRunState
  events: VisualAgentEvent[]
  partials: Map<string, { messageId: string; threadId: string; text: string }>
  lastPartialId: string | null
  usage: { input: number; output: number; total: number } | null
  /**
   * Spend for the usage panel. The CLI's totals restart with each process, so
   * `earlier` holds what finished processes spent and `current` the live one.
   */
  spend: { earlier: AgentSpend; current: AgentSpend }
  turnStartedAt: string | null
  /** The slash commands the CLI offers, or null until it has said. */
  commands: VisualAgentCommand[] | null
  /** The models the CLI says this account can use, or null until it has said. */
  models: VisualAgentModel[] | null
  forks: LiveFork[]
  child: Child | null
  ctx: NormaliseContext
  asks: Map<string, PermissionRequest>
  pendingControl: Map<string, PendingControl>
  writer: TranscriptWriter
  noise: string[]
  sawJson: boolean
  stopping: boolean
  ready: Promise<void>
}

let mainWindow: BrowserWindow | null = null
const agents = new Map<string, LiveAgent>()
let controlCounter = 0

export function setVisualAgentWindow(window: BrowserWindow | null): void {
  mainWindow = window
}

export function transcriptDir(): string {
  return join(app.getPath('userData'), 'visual-agents')
}

const nowIso = (): string => new Date().toISOString()
const noSpend = (): AgentSpend => ({ costUsd: 0, durationMs: 0, apiDurationMs: 0 })
const nextRequestId = (kind: string): string => `crucible-${kind}-${Date.now()}-${++controlCounter}`

function emit(held: LiveAgent, frame: VisualAgentFrame): void {
  emitToRenderer(mainWindow, IPC.VISUAL_AGENT_FRAME, held.agentId, frame)
}

/**
 * Which tab-status event a run-state transition means, in the same vocabulary
 * as the Claude Code hooks terminals use (prompt → working, notification →
 * needs attention, stop → done). Visual agents report from their run state
 * instead of hooks: permission and AskUserQuestion prompts go over stdio
 * (`--permission-prompt-tool stdio`), so the Notification hook never fires.
 */
export function hookTypeForTransition(
  prev: VisualAgentRunState,
  next: VisualAgentRunState
): HookType | null {
  if (prev === next) return null
  // Includes needs-input → running: answering the last ask resumes the turn
  // and clears the attention dot.
  if (next === 'running') return 'prompt'
  if (next === 'needs-input') return 'notification'
  if (next === 'idle' && (prev === 'running' || prev === 'needs-input')) return 'stop'
  return null
}

/** The workspace tab an agent lives in: agentId is `${sessionId}:${tabKey}`. */
export function workspaceTabId(opts: Pick<VisualAgentStartOptions, 'agentId' | 'sessionId'>): string {
  const prefix = `${opts.sessionId}:`
  return opts.agentId.startsWith(prefix) ? opts.agentId.slice(prefix.length) : opts.agentId
}

function reportStatus(held: LiveAgent, prev: VisualAgentRunState, next: VisualAgentRunState): void {
  const hookType = hookTypeForTransition(prev, next)
  if (hookType) handleHookEvent(held.opts.sessionId, workspaceTabId(held.opts), hookType)
}

function setState(held: LiveAgent, state: VisualAgentRunState): void {
  if (held.state === state) return
  const prev = held.state
  held.state = state
  console.log(`[visual-agent] ${held.agentId}: ${prev} -> ${state}`)
  emit(held, { t: 'state', state, turnStartedAt: held.turnStartedAt })
  reportStatus(held, prev, state)
}

/** A tool result's text cut to MAX_TOOL_RESULT_CHARS, saying how much was left out. */
export function boundedEvent(event: VisualAgentEvent): VisualAgentEvent {
  if (event.kind !== 'tool-result' || event.text.length <= MAX_TOOL_RESULT_CHARS) return event
  const omitted = event.text.length - MAX_TOOL_RESULT_CHARS
  const kb = Math.max(1, Math.round(omitted / 1024))
  return { ...event, text: `${event.text.slice(0, MAX_TOOL_RESULT_CHARS)}\n… (${kb} KB more not shown)` }
}

/** Keep the newest MAX_HELD_EVENTS events. */
function trimEvents(held: LiveAgent): void {
  const over = held.events.length - MAX_HELD_EVENTS
  if (over > 0) held.events.splice(0, over)
}

function pushEvents(held: LiveAgent, events: VisualAgentEvent[]): void {
  for (const raw of events) {
    const event = boundedEvent(raw)
    held.events.push(event)
    emit(held, { t: 'event', event })
  }
  trimEvents(held)
}

function errorEvent(held: LiveAgent, message: string): void {
  pushEvents(held, [
    { uuid: randomUUID(), seq: held.ctx.seq++, threadId: 'main', at: nowIso(), kind: 'error', message },
  ])
}

function forkSnapshot(fork: LiveFork): VisualAgentFork {
  return { ...fork.info, events: [...fork.info.events] }
}

function snapshotOf(held: LiveAgent): VisualAgentSnapshot {
  const partial = held.lastPartialId ? held.partials.get(held.lastPartialId) ?? null : null
  return {
    agentId: held.agentId,
    claudeSessionId: held.claudeSessionId,
    model: held.model,
    state: held.state,
    events: [...held.events],
    partial: partial ? { ...partial } : null,
    usage: held.usage ? { ...held.usage } : null,
    forks: held.forks.map(forkSnapshot),
    turnStartedAt: held.turnStartedAt,
    ...(held.commands ? { commands: [...held.commands] } : {}),
    ...(held.models ? { models: [...held.models] } : {}),
    effort: held.effort,
  }
}

function emitForks(held: LiveAgent): void {
  emit(held, { t: 'forks', forks: held.forks.map(forkSnapshot) })
}

function isAlive(child: Child | null): child is Child {
  return !!child && child.exitCode === null && child.signalCode == null && !child.killed
}

/** Same CLAUDE_CONFIG_DIR rules as claude-headless.service / terminal.service. */
export function buildEnv(opts: VisualAgentStartOptions): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = scrubInheritedClaudeSession({ ...process.env })
  if (opts.claudeConfigDir) {
    env.CLAUDE_CONFIG_DIR = opts.claudeConfigDir.startsWith('~/')
      ? join(homedir(), opts.claudeConfigDir.slice(2))
      : opts.claudeConfigDir
  } else {
    delete env.CLAUDE_CONFIG_DIR
  }
  // The worktree's hooks still run inside this process. Tab status comes from
  // the run state (see reportStatus), so tag hook calls with a sentinel tab
  // the notification server drops rather than double-reporting.
  env.CRUCIBLE_CONTEXT_ID = opts.sessionId
  env.CRUCIBLE_TAB_ID = VISUAL_AGENT_HOOK_TAB
  return env
}

function spawnClaude(argv: string[], opts: VisualAgentStartOptions): Child {
  return spawn('claude', argv, {
    cwd: opts.cwd,
    env: buildEnv(opts),
    detached: process.platform !== 'win32',
    stdio: ['pipe', 'pipe', 'pipe'],
  }) as Child
}

/* --- writing to the process ---------------------------------------------- */

/**
 * Write a frame to stdin, record it in the transcript, and run it through the
 * normaliser so our own lines (user messages, permission answers) become
 * events exactly the way a replay of the transcript will rebuild them.
 */
function writeOut(held: LiveAgent, frame: string): void {
  const child = held.child
  if (!isAlive(child)) throw new Error('Visual agent is not running')
  child.stdin.write(frame)
  const text = frame.trimEnd()
  const at = nowIso()
  held.writer.append('out', text, at)
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    return
  }
  pushEvents(held, normalise({ ...(parsed as object), timestamp: at }, held.ctx))
}

/* --- reading from the process -------------------------------------------- */

function clearPartial(held: LiveAgent, messageId: string): void {
  const partial = held.partials.get(messageId)
  if (!partial) return
  held.partials.delete(messageId)
  if (held.lastPartialId === messageId) held.lastPartialId = null
  // Empty text = "this partial is finished"; the full message event follows.
  emit(held, { t: 'partial', messageId, threadId: partial.threadId, text: '' })
}

function clearAllPartials(held: LiveAgent): void {
  for (const id of [...held.partials.keys()]) clearPartial(held, id)
}

function handleControlResponse(held: LiveAgent, requestId: string, ok: boolean, error: string | null): void {
  const pending = held.pendingControl.get(requestId)
  if (!pending) {
    if (!ok && error) emit(held, { t: 'error', message: `The session refused that: ${error}` })
    return
  }
  clearTimeout(pending.timer)
  held.pendingControl.delete(requestId)
  // An older CLI that refuses the handshake just keeps the built-in menu.
  if (pending.kind === 'initialize') return
  if (pending.kind === 'interrupt') {
    if (!ok) interruptBySignal(held)
    return
  }
  if (pending.kind === 'set_model' && pending.model) {
    if (ok) {
      held.model = pending.model
      emit(held, { t: 'session', claudeSessionId: held.claudeSessionId ?? '', model: held.model })
    } else {
      void restartWithModel(held, pending.model)
    }
  }
}

function setCommands(held: LiveAgent, commands: VisualAgentCommand[]): void {
  held.commands = commands
  emit(held, { t: 'commands', commands })
}

/** Feed plan limits and spend into the usage panel (print mode has no statusLine). */
function noteUsage(held: LiveAgent, parsed: unknown): void {
  const limits = rateLimitsIn(parsed)
  if (limits) reportRateLimits(held.opts.sessionId, limits)

  const spent = resultSpendIn(parsed)
  if (!spent) return
  const { earlier, current } = held.spend
  current.costUsd = spent.totalCostUsd
  current.apiDurationMs = spent.totalApiDurationMs
  current.durationMs += spent.turnDurationMs
  reportAgentSpend(held.opts.sessionId, held.agentId, {
    costUsd: earlier.costUsd + current.costUsd,
    durationMs: earlier.durationMs + current.durationMs,
    apiDurationMs: earlier.apiDurationMs + current.apiDurationMs,
  })
}

function handleLine(held: LiveAgent, parsed: unknown, raw: string): void {
  held.sawJson = true

  const control = controlResponseIn(parsed)
  const commands = commandsIn(parsed)
  const models = modelsIn(parsed)
  if (commands || models) {
    // The `initialize` reply: not part of the conversation, kept out of the transcript.
    if (control) handleControlResponse(held, control.requestId, control.ok, control.error)
    if (commands) setCommands(held, commands)
    if (models) {
      held.models = models
      emit(held, { t: 'models', models })
    }
    return
  }

  held.writer.append('in', raw)
  if (control) handleControlResponse(held, control.requestId, control.ok, control.error)

  const named = initCommandNamesIn(parsed)
  if (named && !held.commands?.length) {
    setCommands(
      held,
      named.map((name) => ({ name, description: '', argumentHint: '', builtin: false }))
    )
  }

  const conversation = conversationIdIn(parsed)
  if (conversation && conversation !== held.claudeSessionId) {
    held.claudeSessionId = conversation
    held.writer.setSessionId(conversation)
    emit(held, { t: 'session', claudeSessionId: conversation, model: held.model })
  }

  const announced = initModelIn(parsed)
  if (announced && announced !== held.model) {
    held.model = announced
    emit(held, { t: 'session', claudeSessionId: held.claudeSessionId ?? '', model: announced })
  }

  const asked = permissionRequestIn(parsed)
  if (asked) {
    held.asks.set(asked.id, asked)
  }

  const usage = usageIn(parsed)
  if (usage) {
    held.usage = { input: usage.input, output: usage.output, total: usageTotal(usage) }
    emit(held, { t: 'usage', usage: held.usage })
  }

  noteUsage(held, parsed)

  const delta = partialDeltaIn(parsed)
  if (delta) {
    const current = held.partials.get(delta.messageId)
    const next = {
      messageId: delta.messageId,
      threadId: delta.threadId,
      text: (current?.text ?? '') + delta.text,
    }
    held.partials.set(delta.messageId, next)
    held.lastPartialId = delta.messageId
    emit(held, { t: 'partial', ...next })
    return
  }

  const finishedMessage = assistantMessageIdIn(parsed)
  if (finishedMessage) clearPartial(held, finishedMessage)

  const events = normalise(parsed, held.ctx)
  pushEvents(held, events)

  if (asked) setState(held, 'needs-input')

  for (const event of events) {
    if (event.kind === 'result' && event.threadId === 'main') {
      held.asks.clear()
      clearAllPartials(held)
      held.turnStartedAt = null
      // Always emit: turnStartedAt changed even if state did not.
      const prev = held.state
      held.state = 'idle'
      console.log(`[visual-agent] ${held.agentId}: turn finished (${prev} -> idle)`)
      emit(held, { t: 'state', state: 'idle', turnStartedAt: null })
      reportStatus(held, prev, 'idle')
    }
  }
}

/* --- process lifecycle ---------------------------------------------------- */

function spawnMain(held: LiveAgent): void {
  const dir = attachmentsDir(held.opts.agentId)
  try {
    mkdirSync(dir, { recursive: true })
  } catch (err) {
    console.warn('[visual-agent] attachments folder failed:', (err as Error)?.message ?? err)
  }
  const argv = agentArgv({
    model: held.model,
    effort: held.effort,
    resume: held.claudeSessionId,
    addDirs: [dir],
    orchestratorBranch: held.opts.orchestratorBranch,
    // The `crucible` MCP server, so this agent can dispatch other sessions.
    mcpArgs: crucibleMcpArgs(held.opts.sessionId),
  })
  held.noise = []
  held.sawJson = false
  held.stopping = false
  // A new process starts its cost totals from zero again.
  const { earlier, current } = held.spend
  held.spend = {
    earlier: {
      costUsd: earlier.costUsd + current.costUsd,
      durationMs: earlier.durationMs + current.durationMs,
      apiDurationMs: earlier.apiDurationMs + current.apiDurationMs,
    },
    current: noSpend(),
  }
  const child = spawnClaude(argv, held.opts)
  held.child = child
  held.turnStartedAt = null
  setState(held, 'starting')

  const reader = lineReader(
    (parsed, raw) => {
      if (held.child === child) handleLine(held, parsed, raw)
    },
    (raw) => {
      if (held.noise.length < MAX_NOISE_LINES) held.noise.push(raw)
    }
  )

  // Ready to type as soon as the process exists: with --input-format
  // stream-json the CLI says nothing (no init) until the first message. A
  // successful spawn has its pid synchronously, so the snapshot `start`
  // returns is already idle; the 'spawn' event covers anything slower. A
  // failed spawn (e.g. ENOENT) has no pid and lands in 'failed' via 'error'.
  if (typeof child.pid === 'number') setState(held, 'idle')
  child.on('spawn', () => {
    if (held.child === child && held.state === 'starting') setState(held, 'idle')
  })
  child.stdout.on('data', (chunk: Buffer) => reader.push(chunk.toString('utf-8')))
  child.stderr.on('data', (chunk: Buffer) => {
    for (const line of chunk.toString('utf-8').split('\n')) {
      const trimmed = line.trim()
      if (trimmed && held.noise.length < MAX_NOISE_LINES) held.noise.push(trimmed)
    }
  })
  child.stdin.on?.('error', () => {
    // EPIPE after the process died; the exit handler reports it.
  })
  child.on('error', (err: Error) => {
    if (held.child !== child) return
    errorEvent(held, `Could not start Claude Code: ${err.message}`)
    held.child = null
    setState(held, 'failed')
  })
  requestCommands(held, child)
  child.on('exit', (code: number | null, signal: NodeJS.Signals | null) => {
    reader.flush()
    if (held.child !== child) return // replaced by a restart
    held.child = null
    for (const pending of held.pendingControl.values()) clearTimeout(pending.timer)
    held.pendingControl.clear()
    held.asks.clear()
    clearAllPartials(held)
    held.turnStartedAt = null
    const clean = held.stopping || code === 0
    if (!clean) {
      const detail = held.noise.length > 0 ? `: ${held.noise.join('\n').slice(0, 2000)}` : ''
      const how = signal ? `was killed by ${signal}` : `exited with code ${code}`
      errorEvent(
        held,
        held.sawJson
          ? `Claude Code ${how}${detail}`
          : `Claude Code ${how} without starting a session${detail || ', and printed nothing.'}`
      )
    }
    setState(held, clean ? 'done' : 'failed')
  })
}

/**
 * Ask the CLI what slash commands it offers. Written straight to stdin rather
 * than through writeOut: it is plumbing, not part of the conversation.
 */
function requestCommands(held: LiveAgent, child: Child): void {
  if (!isAlive(child)) return
  const requestId = nextRequestId('initialize')
  const timer = setTimeout(() => held.pendingControl.delete(requestId), INITIALIZE_WAIT_MS)
  held.pendingControl.set(requestId, { kind: 'initialize', timer })
  try {
    child.stdin.write(initializeFrame(requestId))
  } catch {
    clearTimeout(timer)
    held.pendingControl.delete(requestId)
  }
}

function waitForExit(child: Child, ms: number): Promise<void> {
  return new Promise((resolve) => {
    if (!isAlive(child)) return resolve()
    const timer = setTimeout(() => {
      killChildTree(child, 'SIGKILL')
      resolve()
    }, ms)
    child.on('exit', () => {
      clearTimeout(timer)
      resolve()
    })
  })
}

/** Restart the process on a new model, resuming the conversation. */
async function restartWithModel(held: LiveAgent, model: string): Promise<void> {
  held.model = model
  await restartProcess(held)
  emit(held, { t: 'session', claudeSessionId: held.claudeSessionId ?? '', model })
}

/** Kill and respawn the main process with the held model and effort, resuming the conversation. */
async function restartProcess(held: LiveAgent): Promise<void> {
  const old = held.child
  held.child = null
  if (old) {
    killChildTree(old)
    await waitForExit(old, RESTART_EXIT_WAIT_MS)
  }
  spawnMain(held)
}

function interruptBySignal(held: LiveAgent): void {
  const child = held.child
  if (!isAlive(child)) return
  try {
    child.kill('SIGINT')
  } catch {
    // Already gone.
  }
}

/* --- replay --------------------------------------------------------------- */

async function replayInto(held: LiveAgent, claudeSessionId: string): Promise<void> {
  let entries = await readTranscript(transcriptDir(), claudeSessionId)
  if (entries.length === 0) {
    // A conversation we never ran (teleported down from the cloud, or started
    // in a terminal): rebuild its history from Claude Code's own transcript,
    // and seed our store with it so later resumes keep the whole history.
    entries = await readClaudeTranscript(claudeSessionId, held.opts.cwd, held.opts.claudeConfigDir)
    for (const entry of entries) held.writer.append(entry.dir, entry.line, entry.at || undefined)
  }
  if (entries.length === 0) return
  const ctx: NormaliseContext = {
    seq: held.ctx.seq,
    fallbackId: randomUUID,
    now: nowIso,
    replayed: true,
    lastSession: null,
  }
  for (const entry of entries) {
    let parsed: unknown
    try {
      parsed = JSON.parse(entry.line)
    } catch {
      continue
    }
    const at = entry.at || nowIso()
    ctx.now = () => at
    const usage = usageIn(parsed)
    if (usage) held.usage = { input: usage.input, output: usage.output, total: usageTotal(usage) }
    const model = initModelIn(parsed)
    if (model) held.model = model
    const stamped =
      entry.dir === 'out' && parsed && typeof parsed === 'object'
        ? { ...(parsed as object), timestamp: at }
        : parsed
    for (const event of normalise(stamped, ctx)) held.events.push(boundedEvent(event))
    if (held.events.length > MAX_HELD_EVENTS * 2) trimEvents(held)
  }
  trimEvents(held)
  held.ctx.seq = ctx.seq
  held.ctx.lastSession = ctx.lastSession
}

/* --- public API ----------------------------------------------------------- */

export async function startVisualAgent(opts: VisualAgentStartOptions): Promise<VisualAgentSnapshot> {
  if (!opts || typeof opts.agentId !== 'string' || !opts.agentId) throw new Error('agentId is required')
  if (typeof opts.cwd !== 'string' || !opts.cwd) throw new Error('cwd is required')

  const existing = agents.get(opts.agentId)
  if (existing) {
    await existing.ready
    // A stop is in flight (e.g. Restart): let the old process go before respawning.
    if (existing.stopping && existing.child && isAlive(existing.child)) await waitForExit(existing.child, 3000)
    if (isAlive(existing.child) || (existing.state === 'starting' && existing.child)) return snapshotOf(existing)
    if (opts.fresh) {
      // "Clear": a new Claude conversation on the same agent id.
      existing.claudeSessionId = null
      existing.events = []
      existing.partials.clear()
      existing.lastPartialId = null
      existing.usage = null
      existing.forks = []
      existing.asks.clear()
      existing.ctx.lastSession = null
      existing.writer = new TranscriptWriter(transcriptDir())
    }
    // The process ended (stopped, crashed, or app restarted it away): bring it
    // back on the same conversation without replaying what we already hold.
    existing.opts = { ...existing.opts, ...opts, fresh: undefined, initialPrompt: null }
    if (opts.model && isValidModel(opts.model)) existing.model = opts.model
    if (opts.effort !== undefined) existing.effort = isClaudeEffort(opts.effort) ? opts.effort : null
    prepWorktree(existing.opts)
    spawnMain(existing)
    return snapshotOf(existing)
  }

  const resumeId = opts.resumeClaudeSessionId || null
  const held: LiveAgent = {
    agentId: opts.agentId,
    opts,
    model: resolveModel(opts.model ?? DEFAULT_VISUAL_AGENT_MODEL),
    effort: isClaudeEffort(opts.effort) ? opts.effort : null,
    claudeSessionId: resumeId,
    state: 'starting',
    events: [],
    partials: new Map(),
    lastPartialId: null,
    usage: null,
    spend: { earlier: noSpend(), current: noSpend() },
    turnStartedAt: null,
    commands: null,
    models: null,
    forks: [],
    child: null,
    ctx: { seq: 0, fallbackId: randomUUID, now: nowIso, lastSession: null },
    asks: new Map(),
    pendingControl: new Map(),
    writer: new TranscriptWriter(transcriptDir()),
    noise: [],
    sawJson: false,
    stopping: false,
    ready: Promise.resolve(),
  }
  agents.set(opts.agentId, held)

  let release!: () => void
  held.ready = new Promise<void>((resolve) => (release = resolve))
  try {
    if (resumeId) {
      try {
        await replayInto(held, resumeId)
      } catch (err) {
        console.warn('[visual-agent] transcript replay failed:', (err as Error)?.message ?? err)
      }
      held.writer.setSessionId(resumeId)
    }
    // Disposed (its session was deleted) while the transcript was read: spawn nothing.
    if (agents.get(opts.agentId) !== held) return snapshotOf(held)
    // An explicitly requested model wins over the one the transcript last ran.
    if (opts.model && isValidModel(opts.model)) held.model = opts.model
    prepWorktree(opts)
    spawnMain(held)
    if (opts.initialPrompt && opts.initialPrompt.trim()) {
      sendVisualAgentMessage(opts.agentId, opts.initialPrompt)
    }
  } finally {
    release()
  }
  return snapshotOf(held)
}

function prepWorktree(opts: VisualAgentStartOptions): void {
  try {
    writeClaudeHookSettings(opts.cwd, 'dark', opts.sessionId)
  } catch (err) {
    console.warn('[visual-agent] hook settings failed:', (err as Error)?.message ?? err)
  }
}

function requireAgent(agentId: string): LiveAgent {
  const held = agents.get(agentId)
  if (!held) throw new Error(`No visual agent ${agentId}`)
  return held
}

export function sendVisualAgentMessage(agentId: string, text: string, attachments?: unknown): void {
  const held = requireAgent(agentId)
  if (typeof text !== 'string') return
  const files = checkAttachments(attachments)
  if (!text.trim() && files.length === 0) return
  const saved = saveAttachments(attachmentsDir(agentId), files)
  if (!isAlive(held.child)) {
    // Bring a finished/failed session back on the same conversation.
    prepWorktree(held.opts)
    spawnMain(held)
  }
  writeOut(held, userMessageFrame(withAttachmentLines(text, saved.paths), saved.images))
  held.turnStartedAt = nowIso()
  const prev = held.state
  held.state = 'running'
  emit(held, { t: 'state', state: 'running', turnStartedAt: held.turnStartedAt })
  reportStatus(held, prev, 'running')
}

export function interruptVisualAgent(agentId: string): void {
  const held = requireAgent(agentId)
  if (!isAlive(held.child)) return
  const requestId = nextRequestId('interrupt')
  const timer = setTimeout(() => {
    held.pendingControl.delete(requestId)
    interruptBySignal(held)
  }, INTERRUPT_FALLBACK_MS)
  held.pendingControl.set(requestId, { kind: 'interrupt', timer })
  try {
    writeOut(held, interruptFrame(requestId))
  } catch {
    clearTimeout(timer)
    held.pendingControl.delete(requestId)
    interruptBySignal(held)
  }
}

export function stopVisualAgent(agentId: string): void {
  const held = agents.get(agentId)
  if (!held) return
  for (const fork of held.forks) stopFork(held, fork)
  const child = held.child
  if (isAlive(child)) {
    held.stopping = true
    killChildTree(child)
  } else if (held.state !== 'failed') {
    setState(held, 'done')
  }
}

export function answerVisualAgent(
  agentId: string,
  requestId: string,
  decision: VisualAgentAskDecision,
  answers?: Record<string, string>
): void {
  const held = requireAgent(agentId)
  const request = held.asks.get(requestId)
  if (!request) throw new Error('That question is no longer waiting for an answer')
  if (decision !== 'allow' && decision !== 'always' && decision !== 'deny') {
    throw new Error(`Unknown decision ${String(decision)}`)
  }
  const frame =
    request.tool === QUESTION_TOOL && decision !== 'deny' && answers && Object.keys(answers).length > 0
      ? questionAnswerFrame(request, answers)
      : permissionResponseFrame(request, decision)
  writeOut(held, frame)
  held.asks.delete(requestId)
  if (held.asks.size === 0 && held.state === 'needs-input') setState(held, 'running')
}

export async function setVisualAgentModel(agentId: string, model: string): Promise<void> {
  const held = requireAgent(agentId)
  if (!isValidModel(model)) throw new Error(`Invalid model id: ${String(model)}`)
  if (model === held.model) return
  if (!isAlive(held.child)) {
    held.model = model
    emit(held, { t: 'session', claudeSessionId: held.claudeSessionId ?? '', model })
    return
  }
  const requestId = nextRequestId('model')
  const timer = setTimeout(() => {
    held.pendingControl.delete(requestId)
    void restartWithModel(held, model)
  }, SET_MODEL_FALLBACK_MS)
  held.pendingControl.set(requestId, { kind: 'set_model', model, timer })
  try {
    writeOut(held, setModelFrame(requestId, model))
  } catch {
    clearTimeout(timer)
    held.pendingControl.delete(requestId)
    await restartWithModel(held, model)
  }
}

/**
 * Change the model effort. The CLI takes `--effort` at launch (and its live
 * settings path has no "max" or "account default"), so a running process is
 * restarted on the new effort, resuming the same conversation. The composer
 * only offers this between turns.
 */
export async function setVisualAgentEffort(agentId: string, effort: ClaudeEffort | null): Promise<void> {
  const held = requireAgent(agentId)
  if (effort !== null && !isClaudeEffort(effort)) throw new Error(`Invalid effort level: ${String(effort)}`)
  if (effort === held.effort) return
  const alive = isAlive(held.child)
  if (alive && (held.state === 'running' || held.state === 'needs-input')) {
    throw new Error('The effort can be changed between turns')
  }
  held.effort = effort
  emit(held, { t: 'effort', effort })
  if (alive) await restartProcess(held)
}

export function forkVisualAgent(agentId: string, question: string): { forkId: string } {
  const held = requireAgent(agentId)
  const asked = typeof question === 'string' ? question.trim() : ''
  if (!asked) throw new Error('/btw needs a question after it')
  if (!held.claudeSessionId) {
    throw new Error('Nothing to fork yet — send a message first so the conversation exists')
  }
  checkForkRoom(held)

  const forkId = randomUUID()
  const fork: LiveFork = {
    info: { id: forkId, question: asked, startedAt: nowIso(), afterSeq: held.ctx.seq, state: 'running', events: [] },
    child: null,
    ctx: { seq: 0, fallbackId: randomUUID, now: nowIso, lastSession: null },
  }
  held.forks.push(fork)
  runFork(
    held,
    fork,
    forkArgv({ parentSessionId: held.claudeSessionId, forkSessionId: forkId, model: held.model }),
    sideQuestionPreamble(asked)
  )
  emitForks(held)
  return { forkId }
}

/**
 * A follow-up in an aside: resume the fork's own session (never the parent's)
 * with the same no-tools flags, ask once more, and stop again.
 */
export function sendVisualAgentFork(agentId: string, forkId: string, text: string): void {
  const held = requireAgent(agentId)
  const fork = held.forks.find((f) => f.info.id === forkId)
  if (!fork) throw new Error('That side question is gone')
  const said = typeof text === 'string' ? text.trim() : ''
  if (!said) return
  if (fork.info.state === 'running' || fork.info.state === 'starting') {
    throw new Error('The side question is still answering')
  }
  checkForkRoom(held)

  fork.info.state = 'running'
  const event: VisualAgentEvent = {
    uuid: randomUUID(),
    seq: fork.ctx.seq++,
    threadId: 'main',
    at: nowIso(),
    kind: 'text',
    role: 'user',
    text: said,
  }
  fork.info.events.push(event)
  emit(held, { t: 'fork-event', forkId, event })
  runFork(held, fork, forkFollowUpArgv({ forkSessionId: forkId, model: held.model }), said)
  emitForks(held)
}

function checkForkRoom(held: LiveAgent): void {
  const live = held.forks.filter((f) => f.info.state === 'running' || f.info.state === 'starting')
  if (live.length >= MAX_LIVE_FORKS) {
    throw new Error(`At most ${MAX_LIVE_FORKS} side questions can run at once`)
  }
}

/** Spawn one run of a fork, stream its events into the fork, and stop it on its result. */
function runFork(held: LiveAgent, fork: LiveFork, argv: string[], message: string): void {
  const forkId = fork.info.id
  const child = spawnClaude(argv, held.opts)
  fork.child = child
  const ctx = fork.ctx
  const noise: string[] = []

  const pushForkEvent = (event: VisualAgentEvent): void => {
    fork.info.events.push(event)
    emit(held, { t: 'fork-event', forkId, event })
  }
  const settle = (state: VisualAgentRunState): void => {
    if (fork.child !== child) return
    if (fork.info.state !== 'running' && fork.info.state !== 'starting') return
    fork.info.state = state
    emitForks(held)
  }

  const reader = lineReader(
    (parsed) => {
      if (fork.child !== child) return
      for (const event of normalise(parsed, ctx)) {
        if (event.kind === 'session') continue
        pushForkEvent(event)
        if (event.kind === 'result') {
          settle(event.ok ? 'done' : 'failed')
          killChildTree(child)
        }
      }
    },
    (raw) => {
      if (noise.length < MAX_NOISE_LINES) noise.push(raw)
    }
  )
  child.stdout.on('data', (chunk: Buffer) => reader.push(chunk.toString('utf-8')))
  child.stderr.on('data', (chunk: Buffer) => {
    for (const line of chunk.toString('utf-8').split('\n')) {
      if (line.trim() && noise.length < MAX_NOISE_LINES) noise.push(line.trim())
    }
  })
  child.stdin.on?.('error', () => undefined)
  const fail = (message: string): void => {
    if (fork.child !== child) return
    if (fork.info.state !== 'running' && fork.info.state !== 'starting') return
    pushForkEvent({ uuid: randomUUID(), seq: ctx.seq++, threadId: 'main', at: nowIso(), kind: 'error', message })
    settle('failed')
  }
  child.on('error', (err: Error) => fail(`Could not start the side question: ${err.message}`))
  child.on('exit', (code: number | null) => {
    reader.flush()
    if (code === 0) settle('done')
    else fail(`The side question ended early${noise.length ? `: ${noise.join('\n').slice(0, 2000)}` : '.'}`)
    if (fork.child === child) fork.child = null
  })

  child.stdin.write(userMessageFrame(message))
}

function stopFork(held: LiveAgent, fork: LiveFork): void {
  if (fork.info.state === 'running' || fork.info.state === 'starting') {
    fork.info.state = 'done'
    emitForks(held)
  }
  if (fork.child && isAlive(fork.child)) killChildTree(fork.child)
}

export function stopVisualAgentFork(agentId: string, forkId: string): void {
  const held = requireAgent(agentId)
  const fork = held.forks.find((f) => f.info.id === forkId)
  if (fork) stopFork(held, fork)
}

export function getVisualAgentState(agentId: string): VisualAgentSnapshot | null {
  const held = agents.get(agentId)
  return held ? snapshotOf(held) : null
}

/** App quit: kill every visual-agent process and fork. */
export function killAllVisualAgents(): void {
  for (const held of agents.values()) {
    for (const fork of held.forks) {
      if (fork.child) killChildTree(fork.child)
    }
    if (held.child) {
      held.stopping = true
      killChildTree(held.child)
    }
  }
}

/**
 * Drop an agent for good (its session was deleted): kill its process and
 * forks, clear its timers and forget everything it holds. Its conversation
 * stays on disk, so starting the agent id again resumes it from there.
 */
export function disposeVisualAgent(agentId: string): void {
  const held = agents.get(agentId)
  if (!held) return
  agents.delete(agentId)
  for (const fork of held.forks) {
    const child = fork.child
    // Detach first so its exit handler reports nothing.
    fork.child = null
    if (child && isAlive(child)) killChildTree(child)
  }
  held.forks = []
  const child = held.child
  held.child = null
  held.stopping = true
  if (child && isAlive(child)) killChildTree(child)
  for (const pending of held.pendingControl.values()) clearTimeout(pending.timer)
  held.pendingControl.clear()
  held.asks.clear()
  held.partials.clear()
  held.events = []
}

/** Dispose every agent of a deleted session. Returns how many there were. */
export function disposeVisualAgentsForSession(sessionId: string): number {
  const ids = [...agents.values()].filter((held) => held.opts.sessionId === sessionId).map((held) => held.agentId)
  for (const id of ids) disposeVisualAgent(id)
  return ids.length
}

/** Test-only: how many agents are held. */
export function __heldVisualAgentCountForTest(): number {
  return agents.size
}

/** Test-only: forget every agent without killing anything. */
export function __resetVisualAgentsForTest(): void {
  agents.clear()
}
