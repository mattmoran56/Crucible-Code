// The native cloud session view: a cloud session (Claude Code on the web)
// shown in the same Agent view as a local session, fed from claude.ai's own
// session API rather than the embedded claude.ai page.
//
// The main process (services/visual-agent/cloud-agent) reads the session's
// events with the signed-in `persist:claude-web` partition's cookies. Each
// event's payload is a stream-json line, so it goes through the same
// normaliser a local `claude -p` session uses. Messages, interrupts and
// permission answers are posted back as events.
//
// claude.ai's API is not a public contract. Whenever it stops looking like
// what we expect, the agent reports `unsupported` and the renderer falls back
// to the embedded page, which always works.

/** How a cloud session's Agent tab shows the session (Settings → Cloud sessions). */
export type CloudViewMode = 'native' | 'web'

/** Native unless the user picked the embedded claude.ai page. */
export const DEFAULT_CLOUD_VIEW_MODE: CloudViewMode = 'native'

/** How a cloud-backed agent's link to claude.ai is doing. */
export type CloudNativeStatus =
  /** First load (or a retry) is in flight. */
  | { kind: 'connecting' }
  /** Reading and writing the session works. */
  | { kind: 'live' }
  /**
   * claude.ai's front door (Cloudflare) wants a browser check. The renderer
   * loads the session page, which often clears it without any input, and
   * asks the user only if it does not. Polling carries on and goes back to
   * `live` by itself once the check is passed (the clearance cookie is shared
   * through the partition).
   */
  | { kind: 'challenge'; since: string }
  /** No (or an expired) claude.ai sign-in on the partition: the page has to sign in. */
  | { kind: 'signed-out' }
  /**
   * The API answered with something we do not understand (an endpoint gone,
   * an envelope changed). Not retried on its own; the renderer shows the page.
   */
  | { kind: 'unsupported'; reason: string }
  /** A transient failure (network, 5xx); retried with backoff. */
  | { kind: 'error'; message: string; retryingAt: string | null }

/** Whether the native view can show the session (else the page should). */
export const cloudStatusUsable = (status: CloudNativeStatus | undefined): boolean =>
  !status || status.kind === 'live' || status.kind === 'connecting' || status.kind === 'error'

/** The claude.ai API id for an app-side cloud session id: `session_X` → `cse_X`. */
export const cloudApiSessionId = (cloudSessionId: string): string => cloudSessionId.replace(/^session_/, 'cse_')

/**
 * The agent id of a session's cloud-backed agent. Distinct from the local
 * `${sessionId}:agent` the session's Agent tab uses after a teleport; its
 * tab-status events are still reported on the `agent` tab.
 */
export const cloudAgentId = (sessionId: string): string => `${sessionId}:cloud`
