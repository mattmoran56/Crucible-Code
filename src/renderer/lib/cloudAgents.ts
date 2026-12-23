// Keeps a cloud agent (see lib/cloudView) running for every live cloud
// session of each project opened in this run, whether or not its Agent tab
// has been opened and whichever view it shows: the agent's state is what
// raises the session's notifications. Switching projects does not release
// the last project's agents, on purpose: their sessions keep notifying, as
// they did before. An agent is released once its session stops being a
// cloud session (teleported) — CloudAgentHost marks the session teleporting
// and releases it before a teleport starts, and this reconciles anything else.

import { useEffect, useSyncExternalStore } from 'react'
import type { VisualAgentStartOptions } from '../../shared/visual-agent'
import { useCloudSessionStore } from '../stores/cloudSessionStore'
import { useCloudWebPoolStore } from '../stores/cloudWebPoolStore'
import { useNotificationStore } from '../stores/notificationStore'
import { useProjectStore } from '../stores/projectStore'
import { useSessionStore } from '../stores/sessionStore'
import { useVisualAgentStore } from '../stores/visualAgentStore'
import { CLOUD_AGENT_SUFFIX, cloudAgentId, cloudAgentStartOptions, wantsCloudAgent } from './cloudView'

/** Sessions whose cloud agent this renderer started (and so must release). */
const held = new Set<string>()

interface CloudBridge {
  cloudEnsure?: (opts: VisualAgentStartOptions) => Promise<void>
  stop?: (agentId: string) => Promise<void>
}
const bridge = (): CloudBridge | null =>
  (typeof window === 'undefined' ? null : (window as unknown as { api?: { visualAgent?: CloudBridge } }).api?.visualAgent) ?? null

/** Start a session's cloud agent with its history, for its tab to show. */
export function ensureCloudAgent(opts: VisualAgentStartOptions): Promise<void> {
  held.add(opts.sessionId)
  return useVisualAgentStore.getState().ensureStarted(opts)
}

/**
 * Keep a session's cloud agent polling in the background (state and
 * notifications only; opening the tab starts it properly). Through `start`
 * where the bridge has no lighter call.
 */
function ensureBackgroundCloudAgent(opts: VisualAgentStartOptions): void {
  const ensure = bridge()?.cloudEnsure
  if (useVisualAgentStore.getState().options[opts.agentId] || !ensure) {
    void ensureCloudAgent(opts)
    return
  }
  held.add(opts.sessionId)
  void ensure(opts).catch((err) => console.warn('[cloud-agent]', err))
}

/** Stop a session's cloud agent (teleporting, or no longer a cloud session). */
export async function releaseCloudAgent(sessionId: string): Promise<void> {
  held.delete(sessionId)
  const id = cloudAgentId(sessionId)
  const store = useVisualAgentStore.getState()
  if (store.options[id]) return store.release(id)
  // Only ever ensured in the background: the store doesn't hold it. Its
  // frames may have left a status, which must not read as live any more.
  useVisualAgentStore.setState((s) => {
    const snap = s.agents[id]
    return snap?.cloudStatus ? { agents: { ...s.agents, [id]: { ...snap, cloudStatus: undefined } } } : s
  })
  try {
    await bridge()?.stop?.(id)
  } catch {
    /* already gone */
  }
}

/**
 * The browser check raised an attention dot on a session's Agent tab (main
 * process, cloud-agent). Once it is passed, put the tab back to what the
 * agent is doing: running, or nothing (still waiting on a person keeps it).
 */
function clearChallengeAttention(sessionId: string, state: string | undefined): void {
  const notes = useNotificationStore.getState()
  if (notes.contextStatuses.get(sessionId)?.get('agent') !== 'attention' || state === 'needs-input') return
  if (state === 'running') {
    notes.handleHookEvent(sessionId, 'agent', 'prompt')
    return
  }
  // A stop while attention is up waits for it to be cleared; clear it now.
  notes.handleHookEvent(sessionId, 'agent', 'stop')
  notes.clearTabStatus(sessionId, 'agent')
}

/** App-level: a cloud agent per live cloud session of the open project. */
export function useCloudAgentsBootstrap(): void {
  const sessions = useSessionStore((s) => s.sessions)
  const teleports = useCloudSessionStore((s) => s.teleports)
  const teleporting = useCloudSessionStore((s) => s.teleporting)
  const projects = useProjectStore((s) => s.projects)
  const accounts = useProjectStore((s) => s.claudeAccounts)
  useEffect(() => {
    for (const session of sessions) {
      if (wantsCloudAgent(session, session.id in teleports || session.id in teleporting)) {
        const project = projects.find((p) => p.id === session.projectId)
        const opts = cloudAgentStartOptions(session, project, accounts)
        if (opts) ensureBackgroundCloudAgent(opts)
      } else if (held.has(session.id)) {
        void releaseCloudAgent(session.id)
      }
    }
  }, [sessions, teleports, teleporting, projects, accounts])

  // A browser check ends for every tab once the session whose page cleared it
  // is live, and the attention dot it raised goes with it.
  useEffect(() => {
    const challenged = new Set<string>()
    return useVisualAgentStore.subscribe((state) => {
      const episode = challenge
      if (episode && state.agents[cloudAgentId(episode.sessionId)]?.cloudStatus?.kind === 'live') endCloudChallenge()
      for (const [id, snap] of Object.entries(state.agents)) {
        if (!id.endsWith(CLOUD_AGENT_SUFFIX)) continue
        const kind = snap.cloudStatus?.kind
        if (kind === 'challenge') challenged.add(id)
        else if (kind === 'live' && challenged.delete(id)) clearChallengeAttention(id.slice(0, -CLOUD_AGENT_SUFFIX.length), snap.state)
      }
    })
  }, [])
}

/**
 * claude.ai's browser check is for the whole site, so one episode is shared
 * by every cloud tab: the first one on screen loads its page in the
 * background, once, and the user is told once if that didn't clear it.
 */
export interface CloudChallengeEpisode {
  /** The session whose page was loaded to clear the check. */
  sessionId: string
  /** The pool pin was ours to take (not a pending kickoff's). */
  pinned: boolean
  /** When that page finished loading (or failed to); null while loading. */
  settledAt: number | null
  toasted: boolean
}
let challenge: CloudChallengeEpisode | null = null
let stopWatching: (() => void) | null = null
const listeners = new Set<() => void>()

const setChallenge = (next: CloudChallengeEpisode | null): void => {
  challenge = next
  for (const listener of listeners) listener()
}

export const cloudChallenge = (): CloudChallengeEpisode | null => challenge

/** The current browser-check episode, re-rendering as it moves on. */
export const useCloudChallenge = (): CloudChallengeEpisode | null =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => challenge,
  )

/**
 * Start an episode by loading `sessionId`'s page in the background, and check
 * again once it has loaded. False when one is already going: only one
 * automated load per episode, so a check that doesn't clear never turns into
 * a reload loop. Without a <webview> (tests, Storybook) there is no page, so
 * it counts as loaded straight away.
 */
export function startCloudChallenge(sessionId: string, url: string, embed: boolean): boolean {
  if (challenge) return false
  if (!embed) {
    setChallenge({ sessionId, pinned: false, settledAt: Date.now(), toasted: false })
    return true
  }
  const pool = useCloudWebPoolStore.getState()
  const entry = pool.entries[sessionId]
  const pinned = !pool.pinned[sessionId]
  pool.preload(sessionId, url)
  // A page already loaded has had its chance: load it again, once.
  if (entry && entry.url === url && entry.load.kind !== 'loading') pool.retry(sessionId)
  setChallenge({ sessionId, pinned, settledAt: null, toasted: false })
  stopWatching = useCloudWebPoolStore.subscribe((state) => {
    const load = state.entries[sessionId]?.load.kind
    if (load === 'loading' || !challenge || challenge.settledAt !== null) return
    stopWatching?.()
    stopWatching = null
    setChallenge({ ...challenge, settledAt: Date.now() })
    void useVisualAgentStore.getState().cloudRetry(cloudAgentId(sessionId))
  })
  return true
}

/** Whether this episode's toast is still to be raised (and now it is). */
export function takeChallengeToast(): boolean {
  if (!challenge || challenge.toasted) return false
  setChallenge({ ...challenge, toasted: true })
  return true
}

/** The check was passed: let the page go (unless a kickoff holds it). */
export function endCloudChallenge(): void {
  if (!challenge) return
  stopWatching?.()
  stopWatching = null
  if (challenge.pinned) useCloudWebPoolStore.getState().unpin(challenge.sessionId)
  setChallenge(null)
}

/** Test-only. */
export const _resetCloudAgents = (): void => {
  held.clear()
  stopWatching?.()
  stopWatching = null
  challenge = null
}
