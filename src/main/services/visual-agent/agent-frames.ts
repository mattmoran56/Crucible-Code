/**
 * What every kind of visual agent shares: how it reaches the renderer (frames
 * on `visualAgent:frame`), how a run-state change becomes a tab-status event,
 * how events are held in memory, and the snapshot shape. A local `claude -p`
 * agent (visual-agent.service) and a cloud-backed one (cloud-agent) both go
 * through here, so the renderer sees identical frames from either.
 */
import type { BrowserWindow } from 'electron'
import { IPC } from '../../../shared/constants'
import type {
  VisualAgentEvent,
  VisualAgentFrame,
  VisualAgentRunState,
  VisualAgentSnapshot,
  VisualAgentStartOptions,
} from '../../../shared/visual-agent'
import type { HookType } from '../../../shared/types'
import { emitToRenderer } from '../event-bus'
import { handleHookEvent } from '../notification-server'

/**
 * How many events an agent keeps in memory (live and replayed). Older ones
 * are dropped from the snapshot; the full conversation stays on disk.
 */
export const MAX_HELD_EVENTS = 5000
/** A tool result longer than this (file contents, command output) is cut down in memory. */
export const MAX_TOOL_RESULT_CHARS = 32 * 1024

let mainWindow: BrowserWindow | null = null

export function setAgentFramesWindow(window: BrowserWindow | null): void {
  mainWindow = window
}

export function emitAgentFrame(agentId: string, frame: VisualAgentFrame): void {
  emitToRenderer(mainWindow, IPC.VISUAL_AGENT_FRAME, agentId, frame)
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

/**
 * Report a run-state transition as a tab-status event on `tabId` of
 * `sessionId`. `silent`: the tab status only, no OS notification.
 */
export function reportTransition(
  sessionId: string,
  tabId: string,
  prev: VisualAgentRunState,
  next: VisualAgentRunState,
  opts?: { silent?: boolean }
): void {
  const hookType = hookTypeForTransition(prev, next)
  if (hookType) {
    if (opts) handleHookEvent(sessionId, tabId, hookType, opts)
    else handleHookEvent(sessionId, tabId, hookType)
  }
}

/** A tool result's text cut to MAX_TOOL_RESULT_CHARS, saying how much was left out. */
export function boundedEvent(event: VisualAgentEvent): VisualAgentEvent {
  if (event.kind !== 'tool-result' || event.text.length <= MAX_TOOL_RESULT_CHARS) return event
  const omitted = event.text.length - MAX_TOOL_RESULT_CHARS
  const kb = Math.max(1, Math.round(omitted / 1024))
  return { ...event, text: `${event.text.slice(0, MAX_TOOL_RESULT_CHARS)}\n… (${kb} KB more not shown)` }
}

/** Keep the newest MAX_HELD_EVENTS events. */
export function trimHeldEvents(events: VisualAgentEvent[]): void {
  const over = events.length - MAX_HELD_EVENTS
  if (over > 0) events.splice(0, over)
}

/** Hold each event (bounded) and send it to the renderer. */
export function pushHeldEvents(agentId: string, held: VisualAgentEvent[], events: readonly VisualAgentEvent[]): void {
  for (const raw of events) {
    const event = boundedEvent(raw)
    held.push(event)
    emitAgentFrame(agentId, { t: 'event', event })
  }
  trimHeldEvents(held)
}

/** A snapshot with its arrays copied, so the caller's later changes do not leak into it. */
export function buildSnapshot(snap: VisualAgentSnapshot): VisualAgentSnapshot {
  return {
    ...snap,
    events: [...snap.events],
    partial: snap.partial ? { ...snap.partial } : null,
    usage: snap.usage ? { ...snap.usage } : null,
    ...(snap.commands ? { commands: [...snap.commands] } : {}),
    ...(snap.models ? { models: [...snap.models] } : {}),
  }
}
