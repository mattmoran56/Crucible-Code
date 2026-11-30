import { create } from 'zustand'

/**
 * The Agent tab's link browser: one page per session, opened by clicking a
 * link in the conversation (or in a cloud session's claude.ai page). It
 * slides in from the right and splits the tab with the conversation.
 *
 * Like the claude.ai pages (cloudWebPoolStore), the page's <webview> lives in
 * an app-root layer (AgentBrowserLayer) and is only laid over the
 * placeholder the split claims here, so moving the Agent tab between columns
 * never reloads it.
 *
 * Each live page is a whole Chromium renderer, so only a few stay alive: a
 * page hidden for long, or beyond MAX_LIVE_BROWSER_PAGES, is unloaded (its
 * panel stays open) and reloads at its last URL when shown again.
 *
 * Runtime-only (never persisted).
 */

/** What the page is doing, as its <webview> reports it. */
export interface AgentBrowserNav {
  /** The page's current URL (follows in-page navigation). */
  url: string
  title: string
  loading: boolean
  canGoBack: boolean
  canGoForward: boolean
  /** Set when the main frame failed to load. */
  error: string | null
}

export interface AgentBrowserPage {
  sessionId: string
  /** The last link opened in the panel. */
  url: string
  /** Bumped every time a link is opened, so opening the same link again reloads it. */
  nonce: number
  /** The browser's share of the split, 0–1. Every newly opened panel starts at half. */
  ratio: number
  nav: AgentBrowserNav
  /** Whether the page's <webview> exists; false once evicted (the panel stays open). */
  live: boolean
  /** Last time the page was opened, shown or hidden (ms, strictly increasing), for eviction. */
  lastUsed: number
}

export interface AgentBrowserClaim {
  el: HTMLElement
  visible: boolean
}

/** Back / forward / reload / stop on a live page; registered by the layer. */
export interface AgentBrowserControls {
  back: () => void
  forward: () => void
  reload: () => void
  stop: () => void
}

/** Live link pages kept beyond this are unloaded, least recently used first. */
export const MAX_LIVE_BROWSER_PAGES = 3

/** A link page hidden for this long is unloaded; it reloads when shown again. */
export const BROWSER_PAGE_IDLE_MS = 30 * 60_000

export const DEFAULT_BROWSER_RATIO = 0.5
export const MIN_BROWSER_RATIO = 0.2
export const MAX_BROWSER_RATIO = 0.8

export const clampRatio = (ratio: number): number =>
  Number.isFinite(ratio) ? Math.min(MAX_BROWSER_RATIO, Math.max(MIN_BROWSER_RATIO, ratio)) : DEFAULT_BROWSER_RATIO

const freshNav = (url: string): AgentBrowserNav => ({
  url,
  title: '',
  loading: true,
  canGoBack: false,
  canGoForward: false,
  error: null,
})

interface AgentBrowserState {
  pages: Record<string, AgentBrowserPage>
  claims: Record<string, AgentBrowserClaim>
  /** Open `url` in a session's panel, opening the panel if it is closed. */
  open: (sessionId: string, url: string) => void
  close: (sessionId: string) => void
  setRatio: (sessionId: string, ratio: number) => void
  setNav: (sessionId: string, patch: Partial<AgentBrowserNav>) => void
  claim: (sessionId: string, el: HTMLElement, visible: boolean) => void
  release: (sessionId: string, el: HTMLElement) => void
  /** Bump lastUsed (the page was shown or hidden). */
  touch: (sessionId: string) => void
  /**
   * Unload pages hidden for over BROWSER_PAGE_IDLE_MS, then least recently
   * used live ones beyond the cap. Never one in `keep` (shown) or one whose
   * placeholder claims it as visible.
   */
  evict: (keep: ReadonlySet<string>, now?: number) => void
}

let nonce = 0
// Strictly increasing so LRU order is stable even within one millisecond.
let lastTick = 0
const tick = (): number => (lastTick = Math.max(Date.now(), lastTick + 1))
const controls = new Map<string, AgentBrowserControls>()

/** The layer registers each live page's controls; the toolbar calls them. */
export const registerAgentBrowserControls = (sessionId: string, c: AgentBrowserControls): (() => void) => {
  controls.set(sessionId, c)
  return () => {
    if (controls.get(sessionId) === c) controls.delete(sessionId)
  }
}

export const agentBrowserControls = (sessionId: string): AgentBrowserControls | null => controls.get(sessionId) ?? null

export const useAgentBrowserStore = create<AgentBrowserState>((set, get) => ({
  pages: {},
  claims: {},

  open: (sessionId, url) =>
    set((s) => {
      const prev = s.pages[sessionId]
      return {
        pages: {
          ...s.pages,
          [sessionId]: {
            sessionId,
            url,
            nonce: ++nonce,
            ratio: prev?.ratio ?? DEFAULT_BROWSER_RATIO,
            nav: freshNav(url),
            live: true,
            lastUsed: tick(),
          },
        },
      }
    }),

  close: (sessionId) =>
    set((s) => {
      if (!(sessionId in s.pages)) return s
      const pages = { ...s.pages }
      delete pages[sessionId]
      return { pages }
    }),

  setRatio: (sessionId, ratio) =>
    set((s) => {
      const page = s.pages[sessionId]
      const next = clampRatio(ratio)
      if (!page || page.ratio === next) return s
      return { pages: { ...s.pages, [sessionId]: { ...page, ratio: next } } }
    }),

  setNav: (sessionId, patch) =>
    set((s) => {
      const page = s.pages[sessionId]
      if (!page) return s
      const changed = (Object.keys(patch) as (keyof AgentBrowserNav)[]).some((k) => page.nav[k] !== patch[k])
      if (!changed) return s
      return { pages: { ...s.pages, [sessionId]: { ...page, nav: { ...page.nav, ...patch } } } }
    }),

  claim: (sessionId, el, visible) =>
    set((s) => {
      const prev = s.claims[sessionId]
      const page = s.pages[sessionId]
      // An unloaded page comes back (at its last URL) when its panel is on screen again.
      const revive = visible && page && !page.live
      if (prev && prev.el === el && prev.visible === visible && !revive) return s
      const claims = prev && prev.el === el && prev.visible === visible ? s.claims : { ...s.claims, [sessionId]: { el, visible } }
      if (!revive) return { claims }
      const url = page.nav.url || page.url
      return {
        claims,
        pages: { ...s.pages, [sessionId]: { ...page, url, nonce: ++nonce, nav: freshNav(url), live: true, lastUsed: tick() } },
      }
    }),

  release: (sessionId, el) =>
    set((s) => {
      if (s.claims[sessionId]?.el !== el) return s
      const claims = { ...s.claims }
      delete claims[sessionId]
      return { claims }
    }),

  touch: (sessionId) =>
    set((s) => {
      const page = s.pages[sessionId]
      return page ? { pages: { ...s.pages, [sessionId]: { ...page, lastUsed: tick() } } } : s
    }),

  evict: (keep, now = Date.now()) => {
    const { pages, claims } = get()
    const live = Object.values(pages).filter((p) => p.live)
    const evictable = live.filter((p) => !keep.has(p.sessionId) && !claims[p.sessionId]?.visible)
    const idle = evictable.filter((p) => now - p.lastUsed > BROWSER_PAGE_IDLE_MS)
    const rest = evictable.filter((p) => now - p.lastUsed <= BROWSER_PAGE_IDLE_MS).sort((a, b) => a.lastUsed - b.lastUsed)
    const over = Math.max(0, live.length - idle.length - MAX_LIVE_BROWSER_PAGES)
    const victims = [...idle, ...rest.slice(0, over)]
    if (victims.length === 0) return
    set((s) => {
      const next = { ...s.pages }
      for (const v of victims) {
        const page = next[v.sessionId]
        if (page) next[v.sessionId] = { ...page, live: false, nav: { ...page.nav, loading: false } }
      }
      return { pages: next }
    })
  },
}))
