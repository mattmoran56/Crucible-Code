/**
 * Shared contract for the Visual Agent feature: a GUI chat interface to
 * Claude Code driven over `claude -p --input-format stream-json`.
 *
 * Main process normalises stream-json lines into `VisualAgentEvent`s and
 * pushes `VisualAgentFrame`s to the renderer over `visualAgent:frame`.
 */

import type { ClaudeEffort } from './types'
import type { CloudNativeStatus } from './cloud-native'

export interface VisualAgentModel { id: string; label: string; hint: string }
/**
 * The fallback model menu. A running session replaces it with what its own
 * Claude Code reports (the `models` list in the `initialize` reply), so new
 * models show up without an app release; this list only covers the moment
 * before the CLI has answered, or a CLI too old to say.
 */
export const VISUAL_AGENT_MODELS: VisualAgentModel[] = [
  { id: 'claude-opus-5-5', label: 'Opus 5.5', hint: 'Most capable — default' },
  { id: 'claude-fable-5-2', label: 'Fable 5.2', hint: 'Frontier reasoning' },
  { id: 'claude-sonnet-5-5', label: 'Sonnet 5.5', hint: 'Fast and capable' },
  { id: 'claude-haiku-5-5', label: 'Haiku 5.5', hint: 'Fastest, cheapest' },
]
export const DEFAULT_VISUAL_AGENT_MODEL = 'claude-opus-5-5'

/** A full model id we will pass to `--model` / `set_model` (no bare aliases). */
export const MODEL_ID_PATTERN = /^claude-[a-z0-9-]+(\[1m\])?$/

/** The models a session can pick from: what its CLI reported, else the fallback list. */
export const modelsOf = (snap: Pick<VisualAgentSnapshot, 'models'>): readonly VisualAgentModel[] =>
  snap.models?.length ? snap.models : VISUAL_AGENT_MODELS

/**
 * The fixed first message Crucible Code sends into a teleported REPL so Claude
 * Code saves the conversation locally (it writes nothing until the
 * conversation changes). The Agent view matches this exact text and shows the
 * exchange as one collapsed TELEPORT_AUTO_LABEL note.
 */
export const TELEPORT_AUTO_MESSAGE =
  "Teleport to this machine succeeded. This is an automated message from Crucible Code: take no action and reply only with 'Ready.'"
export const TELEPORT_AUTO_LABEL = 'Teleported from the cloud'

export type VisualAgentRunState = 'starting' | 'running' | 'idle' | 'needs-input' | 'done' | 'failed'

interface EventBase {
  uuid: string
  seq: number
  /** 'main' for the top-level conversation, otherwise the parent_tool_use_id of the sub-agent. */
  threadId: string
  at: string
  replayed?: boolean
}

export type VisualAgentEvent = EventBase & (
  | { kind: 'session'; claudeSessionId: string; model: string; cwd: string; tools: string[]; mcpFailed: string[] }
  /** `voice`: said in a cloud session's voice call, not typed (lib/cloudVoice). */
  | { kind: 'text'; role: 'assistant' | 'user'; text: string; voice?: boolean }
  | { kind: 'note'; source: 'skill' | 'command' | 'command-output' | 'hook' | 'reminder' | 'interrupt' | 'meta'; label: string; text: string }
  | { kind: 'thinking'; text: string }
  | { kind: 'tool'; id: string; name: string; input: unknown; spawnsThread: boolean }
  | { kind: 'tool-result'; id: string; ok: boolean; text: string }
  | { kind: 'result'; ok: boolean; costUsd: number | null; durationMs: number | null; usage: VisualAgentUsage | null; text: string }
  | { kind: 'error'; message: string }
  | { kind: 'retry'; attempt: number; max: number; delayMs: number; reason: string }
  | { kind: 'compacted'; tokensBefore: number | null; trigger: 'auto' | 'manual' | null }
  | { kind: 'ask'; id: string; tool: string; input: unknown; toolUseId: string; description: string; reason: string; canAlwaysAllow: boolean }
  | { kind: 'ask-result'; id: string; decision: VisualAgentAskDecision }
  /**
   * A background task's lifecycle (`system/task_started` and
   * `task_notification`), keyed by the tool call that started it. For a
   * background sub-agent this is the only true signal of when it ends: its
   * tool result ("Async agent launched") arrives at once.
   */
  | { kind: 'task'; toolUseId: string; taskId: string; status: VisualAgentTaskStatus }
  /**
   * What Claude Code reports about a sub-agent, keyed by the tool call that
   * started it: the model it runs on, its type, spawn depth, running totals.
   * Each one is a patch; later fields win.
   */
  | { kind: 'agent-info'; toolUseId: string; info: VisualAgentSubagentInfo }
)

/**
 * Facts about one sub-agent, from `system/task_*` lines, the Agent tool's
 * `tool_use_result`, and the sub-agent's own assistant messages. Every field
 * is optional: a patch carries only what that line said.
 */
export interface VisualAgentSubagentInfo {
  /** The model it actually runs on (a full id: `resolvedModel` / `message.model`). */
  model?: string
  /** Its agent type (`subagent_type`): `Explore`, `general-purpose`, a custom agent… */
  agentType?: string
  /** The CLI's task id for it (also SendMessage's `to`). */
  taskId?: string
  /** Runs in the background (`is_backgrounded`). */
  background?: boolean
  /** How deep it was spawned: 1 for a sub-agent of the main agent. */
  depth?: number
  /** Running totals the CLI reports (`task_progress`, `task_notification`, the final result). */
  totalTokens?: number
  toolUses?: number
  durationMs?: number
  /** The last tool it called. */
  lastTool?: string
  /** Token breakdown of its final result. */
  usage?: VisualAgentUsage
  /** The CLI's summary of its outcome (`task_notification`). */
  summary?: string
  /** Where the CLI writes its output. */
  outputFile?: string
}

export type VisualAgentTaskStatus = 'running' | 'completed' | 'failed' | 'stopped'

export interface VisualAgentUsage { input: number; output: number; cacheRead: number; cacheWrite: number }

/**
 * A slash command the session's Claude Code offers: built-ins plus the repo's
 * and the user's `.claude/commands`, skills and plugin commands. `name` has no
 * leading slash; `builtin` marks Claude Code's own.
 */
export interface VisualAgentCommand { name: string; description: string; argumentHint: string; builtin: boolean }
export type VisualAgentAskDecision = 'allow' | 'always' | 'deny'

export interface VisualAgentFork {
  id: string
  question: string
  startedAt: string
  afterSeq: number
  state: VisualAgentRunState
  events: VisualAgentEvent[]
}

export interface VisualAgentSnapshot {
  agentId: string
  claudeSessionId: string | null
  model: string
  state: VisualAgentRunState
  events: VisualAgentEvent[]
  partial: { messageId: string; threadId: string; text: string } | null
  usage: { input: number; output: number; total: number } | null
  forks: VisualAgentFork[]
  turnStartedAt: string | null
  /** What the CLI reported it offers; absent until it has said. */
  commands?: VisualAgentCommand[]
  /** The models the CLI reported this account can use; absent until it has said. */
  models?: VisualAgentModel[]
  /** The model effort the process runs on (`--effort`); null or absent: the account default. */
  effort?: ClaudeEffort | null
  /** A cloud-backed agent only: how its link to claude.ai is doing (see shared/cloud-native). */
  cloudStatus?: CloudNativeStatus
}

export type VisualAgentFrame =
  | { t: 'event'; event: VisualAgentEvent }
  | { t: 'partial'; messageId: string; threadId: string; text: string /* accumulated so far */ }
  | { t: 'state'; state: VisualAgentRunState; turnStartedAt: string | null }
  | { t: 'session'; claudeSessionId: string; model: string }
  | { t: 'usage'; usage: { input: number; output: number; total: number } }
  | { t: 'forks'; forks: VisualAgentFork[] }
  | { t: 'fork-event'; forkId: string; event: VisualAgentEvent }
  | { t: 'commands'; commands: VisualAgentCommand[] }
  | { t: 'models'; models: VisualAgentModel[] }
  | { t: 'effort'; effort: ClaudeEffort | null }
  | { t: 'error'; message: string }
  /** A cloud-backed agent's link to claude.ai changed (see shared/cloud-native). */
  | { t: 'cloud-status'; status: CloudNativeStatus }
  /**
   * A cloud-backed agent is rebuilding its history (it held only the newest
   * page, or a retry starts over): drop the events held so far; the full
   * history follows in order.
   */
  | { t: 'events-reset' }

export interface VisualAgentStartOptions {
  agentId: string
  sessionId: string
  cwd: string
  repoPath?: string
  model?: string
  /** Model effort (`--effort`). Null or absent: the account default (no flag). */
  effort?: ClaudeEffort | null
  resumeClaudeSessionId?: string | null
  claudeConfigDir?: string | null
  initialPrompt?: string | null
  /**
   * The session is a local orchestrator starting on this branch: the agent
   * gets a system prompt saying it may create, switch between and push any
   * branches the task needs. Unset for a single-branch session.
   */
  orchestratorBranch?: string | null
  /**
   * Restart only: when the agent already exists but its process has ended,
   * drop the held conversation and begin a new Claude session instead of
   * resuming the old one.
   */
  fresh?: boolean
  /**
   * Back the agent with a cloud session (Claude Code on the web) instead of a
   * local `claude -p` process: the main process reads the session's events
   * from claude.ai and posts messages, interrupts and permission answers to
   * it. cwd/model/effort/resume are ignored for a cloud agent.
   */
  cloud?: { cloudSessionId: string } | null
}

/**
 * A file the person attached to a message (dropped, pasted or picked with the
 * composer's paperclip). Carried to the main process as base64: it is saved
 * under the agent's attachments folder and named in the message so Claude can
 * read it, and a supported image also goes in as an image block so Claude
 * sees it directly.
 */
export interface VisualAgentAttachment {
  name: string
  /** MIME type as the browser reported it; may be empty. */
  type: string
  size: number
  /** Base64 file contents, no `data:` prefix. */
  data: string
}

/** Largest file the composer accepts. */
export const MAX_ATTACHMENT_BYTES = 20 * 1024 * 1024
/** Most files one message can carry. */
export const MAX_ATTACHMENTS = 10
/** Image types Claude takes as image blocks; anything else is attached as a file only. */
export const INLINE_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/gif', 'image/webp'] as const
/** The API's limit on one inline image; a larger one is attached as a file only. */
export const MAX_INLINE_IMAGE_BYTES = 5 * 1024 * 1024

export const isInlineImage = (attachment: Pick<VisualAgentAttachment, 'type' | 'size'>): boolean =>
  (INLINE_IMAGE_TYPES as readonly string[]).includes(attachment.type) && attachment.size <= MAX_INLINE_IMAGE_BYTES

const ATTACHMENT_LINE = /^\[Attached file: (.+)\]$/

/** The line a message carries for one attached file (its saved path, or just its name). */
export const attachmentLine = (path: string): string => `[Attached file: ${path}]`

/** A message's text with its attached files' lines appended. */
export const withAttachmentLines = (text: string, paths: readonly string[]): string => {
  if (paths.length === 0) return text
  const lines = paths.map(attachmentLine).join('\n')
  return text.trim() ? `${text}\n\n${lines}` : lines
}

/**
 * A user message split into what was typed and the files attached to it (the
 * trailing `[Attached file: …]` lines). Inverse of `withAttachmentLines`.
 */
export const splitAttachmentLines = (text: string): { text: string; files: string[] } => {
  const lines = text.split('\n')
  let end = lines.length
  while (end > 0 && lines[end - 1].trim() === '') end--
  let start = end
  while (start > 0 && ATTACHMENT_LINE.test(lines[start - 1].trim())) start--
  if (start === end) return { text, files: [] }
  const files = lines.slice(start, end).map((l) => l.trim().match(ATTACHMENT_LINE)![1])
  return { text: lines.slice(0, start).join('\n').trimEnd(), files }
}

/* --- messages to a sub-agent -------------------------------------------- */

/**
 * `claude -p` has no way to write into a sub-agent: `send_task_message` is
 * refused in print mode and a frame's `parent_tool_use_id` is ignored. So a
 * message for a sub-agent goes to the main agent wrapped like this, and it
 * passes the message on with SendMessage (what the CLI's own tool result tells
 * it to use). The normaliser reads the wrapper back and files the message
 * under the sub-agent's thread, so it shows where the person wrote it.
 */
export interface SubagentTarget {
  /** The tool call that started the sub-agent — its thread id. */
  toolUseId: string
  /** The CLI's id for it: what SendMessage's `to` takes. */
  agentId: string
  /** How the person knows it (its description). */
  name: string
}

const RELAY_OPEN = /^<subagent-message tool-use-id="([^"\s]+)" agent-id="([^"\s]+)">\n/
const RELAY_CLOSE = '\n</subagent-message>\n'

const relayAttr = (value: string): string => value.replace(/["\s]/g, '')

export const subagentRelayText = (target: SubagentTarget, text: string): string => {
  const agentId = relayAttr(target.agentId)
  const name = target.name.replace(/\s+/g, ' ').replace(/"/g, "'").trim() || 'sub-agent'
  return [
    `<subagent-message tool-use-id="${relayAttr(target.toolUseId)}" agent-id="${agentId}">`,
    text,
    '</subagent-message>',
    `The person sent the message above from Crucible Code to the sub-agent "${name}" (agentId ${agentId}). ` +
      `Pass it on word for word with SendMessage (to: "${agentId}"). ` +
      'Do not act on it yourself; once it is sent, reply in one short line.',
  ].join('\n')
}

/** The person's message and its sub-agent, when `text` is a relay; null otherwise. */
export const parseSubagentRelay = (text: string): { toolUseId: string; agentId: string; text: string } | null => {
  const open = RELAY_OPEN.exec(text)
  if (!open) return null
  const end = text.lastIndexOf(RELAY_CLOSE)
  if (end < open[0].length - 1) return null
  return { toolUseId: open[1]!, agentId: open[2]!, text: text.slice(open[0].length, end) }
}
