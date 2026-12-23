import http from 'node:http'
import { EventEmitter } from 'node:events'
import { URL } from 'node:url'
import { app, BrowserWindow } from 'electron'
import { IPC } from '../../shared/constants'
import type { HookType, ContextKind } from '../../shared/types'
import { showNotification } from './notification.service'
import { emitToRenderer } from './event-bus'
import { MCP_PATH, handleMcpPost, setDispatchMcpPort } from './session-dispatch.service'

/**
 * Fired for every routed hook event (prompt | notification | stop) as soon as
 * it is handled, BEFORE any OS-notification filtering. Lets in-process
 * orchestrators (e.g. the foreground review loop) await a specific terminal's
 * Stop event by (contextId, tabId) instead of parsing headless output.
 */
export interface HookEvent {
  contextId: string
  tabId: string
  hookType: HookType
}

const hookEvents = new EventEmitter()
// Many phase terminals can be in flight at once; lift the default 10-listener
// cap so we don't print spurious leak warnings during a multi-round loop.
hookEvents.setMaxListeners(0)

/** Subscribe to routed hook events. Returns an unsubscribe function. */
export function onHookEvent(listener: (evt: HookEvent) => void): () => void {
  hookEvents.on('hook', listener)
  return () => hookEvents.off('hook', listener)
}

interface ContextMapping {
  contextId: string
  name: string
  kind: ContextKind
  projectId: string
  /** Path used as a fallback for hooks fired from older terminals without env-var routing */
  worktreePath: string
}

let server: http.Server | null = null
let serverPort: number | null = null
let mainWindow: BrowserWindow | null = null
const contextMappings = new Map<string, ContextMapping>()

export function getNotificationServerPort(): number | null {
  return serverPort
}

export function setBadgeCount(count: number) {
  if (process.platform === 'darwin') {
    app.dock.setBadge(count > 0 ? String(count) : '')
  } else {
    app.setBadgeCount(count)
  }
}

export function registerContextMapping(mapping: ContextMapping) {
  contextMappings.set(mapping.contextId, mapping)
}

export function removeContextMapping(contextId: string) {
  contextMappings.delete(contextId)
}

export function findContextById(contextId: string): ContextMapping | undefined {
  return contextMappings.get(contextId)
}

function findContextByWorktreePath(cwd: string): ContextMapping | undefined {
  const normalizedCwd = cwd.replace(/\/+$/, '')
  // Direct match first
  for (const mapping of contextMappings.values()) {
    const normalizedPath = mapping.worktreePath.replace(/\/+$/, '')
    if (normalizedPath === normalizedCwd) return mapping
  }
  // Subdirectory match — prefer the longest matching worktree path so a session
  // worktree wins over the repo-level Code context when both could match.
  let best: ContextMapping | undefined
  let bestLen = -1
  for (const mapping of contextMappings.values()) {
    const normalizedPath = mapping.worktreePath.replace(/\/+$/, '')
    if (normalizedCwd.startsWith(normalizedPath + '/') && normalizedPath.length > bestLen) {
      best = mapping
      bestLen = normalizedPath.length
    }
  }
  return best
}

/**
 * CRUCIBLE_TAB_ID for visual-agent processes. They report tab status from
 * their run state (visual-agent.service), so their hook calls are dropped.
 */
export const VISUAL_AGENT_HOOK_TAB = '__visual-agent__'

function tabDisplayLabel(tabId: string): string {
  if (tabId === 'agent') return 'Agent'
  if (tabId.startsWith('visual-agent:')) return `Agent ${tabId.slice(13)}`
  if (tabId === 'review') return 'Review'
  if (tabId.startsWith('agent:')) return `Agent ${tabId.slice(6)}`
  if (tabId.startsWith('terminal:')) return `Terminal ${tabId.slice(9)}`
  return tabId
}

function contextDisplayPrefix(mapping: ContextMapping): string {
  if (mapping.kind === 'session') return `Session "${mapping.name}"`
  if (mapping.kind === 'code') return `Code — ${mapping.name}`
  if (mapping.kind === 'pr') return mapping.name
  return mapping.name
}

/**
 * Route a hook event: in-process subscribers, the tab status in the renderer,
 * then an OS notification. `silent` keeps the tab status but skips the OS
 * notification (a cloud agent catching up on a state it missed).
 */
export function handleHookEvent(
  contextId: string,
  tabId: string,
  hookType: HookType,
  opts: { silent?: boolean } = {}
) {
  // Fan out to in-process subscribers first — this must fire even if the
  // main window is gone, so the review loop can still advance phases.
  hookEvents.emit('hook', { contextId, tabId, hookType })

  if (!mainWindow) return

  // Send typed status event to the renderer AND the event bus so the embedded
  // relay bridge can fan it out to a connected remote PWA (mobile sidebar).
  emitToRenderer(mainWindow, IPC.NOTIFICATION_SESSION_STATUS, contextId, tabId, hookType)

  const mapping = contextMappings.get(contextId)
  if (!mapping || opts.silent) return

  // OS notifications only for attention and completed — not for running
  if (hookType === 'notification') {
    showNotification(
      'Crucible Code',
      `${contextDisplayPrefix(mapping)} · ${tabDisplayLabel(tabId)} needs your attention`,
      { contextId, tabId }
    )
  } else if (hookType === 'stop') {
    showNotification(
      'Crucible Code',
      `${contextDisplayPrefix(mapping)} · ${tabDisplayLabel(tabId)} is done`,
      { contextId, tabId }
    )
  }
}

/**
 * Whether a native cloud poller (visual-agent/cloud-agent) already reports
 * the session a page notification is about. Set by that module; kept as a
 * hook so this file does not depend on it.
 */
let cloudRelaySuppressed: (contextId: string | null, cloudSessionId: string | null) => boolean = () => false

export function setCloudRelaySuppressor(
  fn: (contextId: string | null, cloudSessionId: string | null) => boolean
): void {
  cloudRelaySuppressed = fn
}

/**
 * Replay a notification a cloud session's claude.ai page raised (see
 * claude-web-notifications) as a Crucible one. With a known session it is
 * routed like a hook event on that session's Agent tab — the session card
 * shows attention / completed and a click on the OS notification opens the
 * session — but the OS notification carries claude.ai's own words. Without a
 * session (a cloud session the app doesn't track) it is shown as is.
 *
 * Dropped while the session's native poller is live: that poller reports the
 * same moment itself, whichever page raised this copy.
 */
export function handleCloudWebNotification(
  contextId: string | null,
  title: string,
  body: string,
  kind: 'attention' | 'completed' = 'attention',
  cloudSessionId: string | null = null
) {
  if (cloudRelaySuppressed(contextId, cloudSessionId)) return
  const heading = title || 'Claude Code on the web'
  const mapping = contextId ? contextMappings.get(contextId) : undefined
  if (!contextId || !mapping) {
    showNotification(heading, body)
    return
  }
  const hookType: HookType = kind === 'completed' ? 'stop' : 'notification'
  hookEvents.emit('hook', { contextId, tabId: 'agent', hookType })
  if (mainWindow) emitToRenderer(mainWindow, IPC.NOTIFICATION_SESSION_STATUS, contextId, 'agent', hookType)
  showNotification(`${contextDisplayPrefix(mapping)} · ${heading}`, body, { contextId, tabId: 'agent' })
}

export function startNotificationServer(window: BrowserWindow): Promise<number> {
  mainWindow = window

  return new Promise((resolve, reject) => {
    server = http.createServer((req, res) => {
      const path = (req.url ?? '').split('?')[0]
      // The built-in `crucible` MCP server (session dispatch). Stateless
      // Streamable HTTP: POST only, JSON responses, no SSE stream to GET.
      if (path === MCP_PATH) {
        if (req.method !== 'POST') {
          res.writeHead(405, { Allow: 'POST' })
          res.end()
          return
        }
        const chunks: Buffer[] = []
        req.on('data', (chunk: Buffer) => {
          chunks.push(chunk)
        })
        req.on('end', () => {
          const url = new URL(req.url!, 'http://127.0.0.1')
          const contextId = url.searchParams.get('context') || ''
          void handleMcpPost(req.headers.authorization, contextId, Buffer.concat(chunks).toString('utf8'))
            .then(({ status, body }) => {
              if (body === undefined) {
                res.writeHead(status)
                res.end()
                return
              }
              res.writeHead(status, { 'Content-Type': 'application/json' })
              res.end(JSON.stringify(body))
            })
            .catch((err) => {
              res.writeHead(500, { 'Content-Type': 'application/json' })
              res.end(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }))
            })
        })
        return
      }

      // Typed endpoint: POST /hook?type=prompt|notification|stop&context=...&tab=...
      if (req.method === 'POST' && req.url?.startsWith('/hook')) {
        // Collect raw Buffer chunks and decode once at the end. The previous
        // `body += chunk.toString()` was O(n²) for large payloads and also
        // risked splitting multi-byte UTF-8 sequences across chunks.
        const chunks: Buffer[] = []
        req.on('data', (chunk: Buffer) => {
          chunks.push(chunk)
        })
        req.on('end', () => {
          try {
            const body = Buffer.concat(chunks).toString('utf8')
            const data = JSON.parse(body)
            const cwd = data.cwd || ''
            const url = new URL(req.url!, `http://127.0.0.1`)
            const hookType = (url.searchParams.get('type') || 'notification') as HookType
            const contextParam = url.searchParams.get('context') || ''
            const tabParam = url.searchParams.get('tab') || 'agent'

            // Prefer explicit context param (env-var-routed); fall back to cwd lookup
            // for legacy terminals that started before the env vars were wired up.
            let mapping = contextParam ? contextMappings.get(contextParam) : undefined
            if (!mapping) {
              mapping = findContextByWorktreePath(cwd)
            }

            if (mapping && tabParam !== VISUAL_AGENT_HOOK_TAB) {
              handleHookEvent(mapping.contextId, tabParam, hookType)
            }

            res.writeHead(200, { 'Content-Type': 'application/json' })
            res.end(JSON.stringify({ ok: true }))
          } catch {
            res.writeHead(400, { 'Content-Type': 'application/json' })
            res.end(JSON.stringify({ error: 'invalid json' }))
          }
        })
      } else if (req.method === 'POST' && req.url === '/notification') {
        // Legacy endpoint — treat as notification type, route by cwd
        const chunks: Buffer[] = []
        req.on('data', (chunk: Buffer) => {
          chunks.push(chunk)
        })
        req.on('end', () => {
          try {
            const body = Buffer.concat(chunks).toString('utf8')
            const data = JSON.parse(body)
            const cwd = data.cwd || ''
            const mapping = findContextByWorktreePath(cwd)
            if (mapping) {
              handleHookEvent(mapping.contextId, 'agent', 'notification')
            }
            res.writeHead(200, { 'Content-Type': 'application/json' })
            res.end(JSON.stringify({ ok: true }))
          } catch {
            res.writeHead(400, { 'Content-Type': 'application/json' })
            res.end(JSON.stringify({ error: 'invalid json' }))
          }
        })
      } else {
        res.writeHead(404)
        res.end()
      }
    })

    // Listen on random available port
    server.listen(0, '127.0.0.1', () => {
      const addr = server!.address()
      if (addr && typeof addr === 'object') {
        serverPort = addr.port
        setDispatchMcpPort(serverPort)
        console.log(`Notification server listening on port ${serverPort}`)
        resolve(serverPort)
      } else {
        reject(new Error('Failed to get server address'))
      }
    })

    server.on('error', reject)
  })
}

export function stopNotificationServer() {
  if (server) {
    server.close()
    server = null
    serverPort = null
    setDispatchMcpPort(null)
  }
}
