// Voice chat with cloud sessions: claude.ai's own voice mode ("Talk to
// Claude"), running in each session's embedded claude.ai page.
//
// The page does all the audio itself: a WebRTC call to claude.ai, the
// microphone through getUserMedia (granted to claude.ai only, audio only — see
// isClaudeWebMicrophone in the main process) and the reply played straight
// out of Chromium. So audio is native both ways; nothing is piped through us.
//
// What this adds is one rule across every page: only the session you are in
// is live. Every other page is muted (webview.setAudioMuted) and its
// microphone tracks are switched off, so you can hop between sessions and
// talk to whichever one is on screen. A reply that comes while you are away is
// not heard; it is in the transcript to read when you come back.
//
// The microphone is switched off at the track (MediaStreamTrack.enabled), via
// a small shim put into the page before anything asks for the microphone. The
// shim keeps the page's own idea of "enabled" (its mute button still works and
// still reads right); a page that isn't live just never gets a working track.
//
// A session made with Voice chat on (Session.cloudVoice) also starts voice
// mode by itself the first time its page is live after the kickoff, and keeps
// its page alive while you are elsewhere so the call survives.

import { useEffect, useReducer, useRef } from 'react'
import type { Session } from '../../shared/types'
import { useCloudWebPoolStore } from '../stores/cloudWebPoolStore'
import { useSessionStore } from '../stores/sessionStore'
import { canEmbedWebview } from '../components/cloud/CloudWebView'

/** The bits of Electron's <webview> element voice uses. */
export interface VoiceWebview {
  executeJavaScript: (code: string, userGesture?: boolean) => Promise<unknown>
  setAudioMuted?: (muted: boolean) => void
}

/**
 * Runs inside the claude.ai page (main world), once per document: wraps
 * getUserMedia so every audio track it hands out follows `live`. Idempotent.
 */
export const VOICE_SHIM = `(() => {
  const w = window;
  if (w.__crucibleVoice) return 'present';
  const md = navigator.mediaDevices;
  const Track = w.MediaStreamTrack;
  const desc = Track && Object.getOwnPropertyDescriptor(Track.prototype, 'enabled');
  if (!md || typeof md.getUserMedia !== 'function' || !desc || !desc.get || !desc.set) return 'no-media';
  const state = { live: false };
  const tracks = new Set();
  const adopt = (t) => {
    if (!t || t.kind !== 'audio' || tracks.has(t)) return t;
    tracks.add(t);
    let wanted = desc.get.call(t);
    Object.defineProperty(t, 'enabled', {
      configurable: true,
      get() { return wanted; },
      set(v) { wanted = !!v; desc.set.call(t, wanted && state.live); },
    });
    desc.set.call(t, wanted && state.live);
    t.addEventListener('ended', () => tracks.delete(t));
    return t;
  };
  const clone = Track.prototype.clone;
  Track.prototype.clone = function () {
    const c = clone.call(this);
    if (!tracks.has(this)) return c;
    // Chromium copies the real (possibly held-off) state; the clone wants what its source wants.
    const wanted = this.enabled;
    adopt(c);
    c.enabled = wanted;
    return c;
  };
  const gum = md.getUserMedia;
  md.getUserMedia = function (constraints) {
    return gum.call(this, constraints).then((stream) => { stream.getAudioTracks().forEach(adopt); return stream; });
  };
  Object.defineProperty(w, '__crucibleVoice', {
    configurable: true,
    enumerable: false,
    value: Object.freeze({
      setLive(v) {
        state.live = !!v;
        for (const t of tracks) desc.set.call(t, t.enabled && state.live);
        return tracks.size;
      },
    }),
  });
  return 'installed';
})()`

/** Install the shim (if this document lacks it) and set whether the page may listen. */
export const voiceLiveScript = (live: boolean): string =>
  `${VOICE_SHIM};(window.__crucibleVoice ? window.__crucibleVoice.setLive(${live ? 'true' : 'false'}) : -1)`

/** What START_VOICE_SCRIPT reported. */
export type VoiceStartResult = 'active' | 'started' | 'no-button' | 'disabled' | 'error'

/**
 * Runs inside the claude.ai page: enter voice mode with the composer's own
 * "Talk to Claude" button, unless it is already on.
 */
export const START_VOICE_SCRIPT = `(() => {
  try {
    if (document.querySelector('[role="group"][aria-label="Voice mode"]')) return 'active';
    const buttons = Array.from(document.querySelectorAll('button[aria-label="Talk to Claude"]'));
    const button = buttons[buttons.length - 1];
    if (!button) return 'no-button';
    if (button.disabled || button.getAttribute('aria-disabled') === 'true') return 'disabled';
    button.click();
    return 'started';
  } catch (e) {
    return 'error';
  }
})()`

/**
 * Runs inside the claude.ai page: leave voice mode with its own end button
 * ("End call" in a session, "Cancel" on the new-session page), never the
 * microphone button ("Turn off microphone").
 */
export const STOP_VOICE_SCRIPT = `(() => {
  try {
    const group = document.querySelector('[role="group"][aria-label="Voice mode"]');
    if (!group) return 'off';
    // Exact labels only: a looser match could reach the composer's Stop (the turn) button.
    const isEnd = (b) => /^(end call|cancel)$/i.test((b.getAttribute('aria-label') || b.textContent || '').trim());
    // In a session it's "End call" inside the group; on a new session's page, "Cancel" beside it.
    let node = group;
    for (let i = 0; node && i < 2; i++, node = node.parentElement) {
      const end = Array.from(node.querySelectorAll('button')).find(isEnd);
      if (end) { end.click(); return 'stopped'; }
    }
    return 'no-button';
  } catch (e) {
    return 'error';
  }
})()`

/** The one session whose page may play and listen. */
export const isVoiceLive = (sessionId: string, activeSessionId: string | null): boolean => sessionId === activeSessionId

/** A session that should be in voice mode once its page is up. */
export const wantsVoice = (s: Session | undefined): boolean =>
  !!s && s.location === 'cloud' && !!s.cloudVoice && !!s.cloud && !s.cloud.kickoffPending && !s.cloud.teleportedAt

/** Mute or unmute a page and switch its microphone tracks to match. Never throws. */
export async function applyVoiceLive(webview: VoiceWebview, live: boolean): Promise<void> {
  try {
    webview.setAudioMuted?.(!live)
  } catch {
    // Not attached yet: the next dom-ready applies it.
  }
  try {
    await webview.executeJavaScript(voiceLiveScript(live))
  } catch {
    // Mid-navigation; dom-ready applies it again.
  }
}

/** How often, and how many times, to look for "Talk to Claude" while the page settles. */
export const VOICE_START_RETRY_MS = 1500
export const VOICE_START_MAX_TRIES = 20

export interface VoiceStartDeps {
  run: () => Promise<unknown>
  sleep: (ms: number) => Promise<void>
  /** Stop trying (the page went away, the session left voice or isn't live). */
  cancelled: () => boolean
}

/** How a voice start ended: on, cut short, or the page never offered "Talk to Claude". */
export type VoiceStartOutcome = 'on' | 'cancelled' | 'gave-up'

/** Press "Talk to Claude" once the page has it. */
export async function startVoice(deps: VoiceStartDeps, tries = VOICE_START_MAX_TRIES): Promise<VoiceStartOutcome> {
  for (let i = 0; i < tries; i++) {
    if (deps.cancelled()) return 'cancelled'
    const result = (await deps.run().catch(() => 'error')) as VoiceStartResult
    if (result === 'active' || result === 'started') return 'on'
    await deps.sleep(VOICE_START_RETRY_MS)
  }
  return 'gave-up'
}

/**
 * The toolbar's Voice switch: turn voice chat on or off for a session. On
 * starts voice mode (the bootstrap sees the flag); off leaves it in the page.
 */
export async function setSessionVoice(session: Session, on: boolean): Promise<void> {
  const store = useSessionStore.getState()
  await store.patchSession(session.projectId, session.id, { cloudVoice: on ? true : undefined })
  if (on) return
  const el = useCloudWebPoolStore.getState().webviews[session.id] as unknown as VoiceWebview | undefined
  if (el && isReady(session.id)) await el.executeJavaScript(STOP_VOICE_SCRIPT, true).catch(() => {})
}

const isReady = (sessionId: string): boolean =>
  useCloudWebPoolStore.getState().entries[sessionId]?.load.kind === 'ready'

/**
 * App-level: keep every embedded claude.ai page muted and deaf except the
 * active session's, start voice mode for voice sessions, and keep their pages
 * alive while you are elsewhere.
 */
export function useCloudVoiceBootstrap(): void {
  const webviews = useCloudWebPoolStore((s) => s.webviews)
  const entries = useCloudWebPoolStore((s) => s.entries)
  const activeSessionId = useSessionStore((s) => s.activeSessionId)
  const sessions = useSessionStore((s) => s.sessions)
  const activeRef = useRef(activeSessionId)
  activeRef.current = activeSessionId
  /** Pages (by element) whose voice start ran or is running, so it runs once per page load. */
  const started = useRef(new WeakSet<HTMLElement>())
  /** Last live state applied per element, so unchanged pages aren't poked every render. */
  const applied = useRef(new WeakMap<HTMLElement, boolean>())
  /** Bumped per element on every page load, so a start loop from before a reload stops. */
  const generation = useRef(new WeakMap<HTMLElement, number>())
  // A page reloaded (dom-ready): run the voice start check again.
  const [loads, bumpLoads] = useReducer((n: number) => n + 1, 0)

  const embed = canEmbedWebview()

  // Re-apply on every page load (a reload drops the shim and the mute state).
  useEffect(() => {
    if (!embed) return
    const cleanups: Array<() => void> = []
    for (const [sessionId, el] of Object.entries(webviews)) {
      const onReady = () => {
        applied.current.delete(el)
        started.current.delete(el)
        generation.current.set(el, (generation.current.get(el) ?? 0) + 1)
        const live = isVoiceLive(sessionId, activeRef.current)
        applied.current.set(el, live)
        void applyVoiceLive(el as unknown as VoiceWebview, live)
        bumpLoads()
      }
      el.addEventListener('dom-ready', onReady)
      cleanups.push(() => el.removeEventListener('dom-ready', onReady))
    }
    return () => cleanups.forEach((c) => c())
  }, [embed, webviews])

  // Only the active session's page plays and listens.
  useEffect(() => {
    if (!embed) return
    for (const [sessionId, el] of Object.entries(webviews)) {
      const live = isVoiceLive(sessionId, activeSessionId)
      // Going quiet never waits: a page that failed a load may still be running.
      if (live && !isReady(sessionId)) continue
      if (applied.current.get(el) === live) continue
      applied.current.set(el, live)
      void applyVoiceLive(el as unknown as VoiceWebview, live)
    }
  }, [embed, webviews, entries, activeSessionId])

  // Voice sessions: keep the page alive once you've been in it, and start voice
  // mode the first time its page is live.
  useEffect(() => {
    if (!embed) return
    const pool = useCloudWebPoolStore.getState()
    for (const id of Object.keys(pool.keepAlive)) {
      // Only sessions of the open project are listed: one that isn't here is
      // another project's (or mid project switch), and keeps its call.
      const s = sessions.find((x) => x.id === id)
      if (!s || wantsVoice(s)) continue
      pool.unkeep(id)
      // Voice turned off: turning it on again starts voice mode again.
      const el = webviews[id]
      if (el) started.current.delete(el)
    }
    const active = sessions.find((s) => s.id === activeSessionId)
    if (!active || !wantsVoice(active) || !active.cloud) return
    pool.keep(active.id, active.cloud.url)
    const el = webviews[active.id]
    if (!el || !isReady(active.id) || started.current.has(el)) return
    started.current.add(el)
    const sessionId = active.id
    const gen = generation.current.get(el) ?? 0
    void startVoice({
      run: () => (el as unknown as VoiceWebview).executeJavaScript(START_VOICE_SCRIPT, true),
      sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
      cancelled: () => {
        const s = useSessionStore.getState()
        return (
          (generation.current.get(el) ?? 0) !== gen ||
          useCloudWebPoolStore.getState().webviews[sessionId] !== el ||
          s.activeSessionId !== sessionId ||
          !wantsVoice(s.sessions.find((x) => x.id === sessionId))
        )
      },
    }).then((outcome) => {
      // Cut short (you left, or the page went): try again next time it's live.
      // Gave up: leave it until the page reloads; the button is in the page.
      // A stale loop (the page reloaded) leaves the new load's mark alone.
      if (outcome === 'cancelled' && (generation.current.get(el) ?? 0) === gen) started.current.delete(el)
    })
  }, [embed, sessions, activeSessionId, webviews, entries, loads])
}
