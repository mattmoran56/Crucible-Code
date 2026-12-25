// The app-root layer that owns every link-browser page (see agentBrowserStore).
// Each page's <webview> is created once and never moved in the DOM — Electron
// reloads a webview's guest whenever it is reparented, and the session
// workspace re-appends the Agent tab on every layout change — and is laid
// over the placeholder its AgentBrowserSplit claims. Pages of other sessions
// stay alive but hidden at their last size, up to MAX_LIVE_BROWSER_PAGES and
// BROWSER_PAGE_IDLE_MS (see agentBrowserStore); pages of deleted sessions are
// dropped.
//
// It also takes the links clicked in cloud sessions' claude.ai pages (the
// main process sends them here) and opens each in its own session's panel.
//
// Mounted once in App, for the life of the window.

import React, { useCallback, useEffect, useMemo, useRef } from 'react'
import { AGENT_BROWSER_ENTRY_URL } from '../../../shared/agent-browser'
import { CLAUDE_WEB_PARTITION } from '../../../shared/cloud-session'
import { registerAgentBrowserControls, useAgentBrowserStore, type AgentBrowserPage } from '../../stores/agentBrowserStore'
import { useSessionStore } from '../../stores/sessionStore'
import { IDLE_SWEEP_MS } from '../cloud/CloudWebPool'
import { EMPTY_SLOT, ERR_ABORTED, WebviewLayer, WebviewSlot, useWebviewSlots, type Slot } from '../cloud/webviewLayer'
import { Button, EmptyState } from '../ui'
import { ExternalLinkIcon } from '../ui/icons'
import { openInDefaultBrowser } from './AgentBrowserSplit'

/** The bits of Electron's <webview> element we use. */
interface WebviewElement extends HTMLElement {
  loadURL: (url: string) => Promise<void>
  goBack: () => void
  goForward: () => void
  reload: () => void
  stop: () => void
  canGoBack: () => boolean
  canGoForward: () => boolean
  getURL: () => string
  getTitle: () => string
  getWebContentsId: () => number
}

interface FailLoadEvent extends Event {
  errorCode?: number
  errorDescription?: string
  validatedURL?: string
  isMainFrame?: boolean
}

/**
 * The session whose claude.ai page has guest `webContentsId`, or null. The
 * cloud pages live in CloudWebPool, one slot per session.
 */
export function sessionOfCloudGuest(webContentsId: number, root: ParentNode = document): string | null {
  for (const slot of root.querySelectorAll<HTMLElement>('[data-testid="cloud-web-slot"]')) {
    const view = slot.querySelector('webview') as WebviewElement | null
    try {
      if (view?.getWebContentsId() === webContentsId) return slot.dataset.sessionId ?? null
    } catch {
      // Not attached yet.
    }
  }
  return null
}

export function AgentBrowserLayer() {
  const pages = useAgentBrowserStore((s) => s.pages)
  const claims = useAgentBrowserStore((s) => s.claims)
  const slots = useWebviewSlots(
    useMemo(() => Object.keys(pages).filter((id) => pages[id].live), [pages]),
    claims,
    useAgentBrowserStore.getState().touch
  )

  // Unload pages hidden too long or beyond the cap, never a shown one.
  const shownKey = Object.keys(slots)
    .filter((id) => slots[id].shown)
    .sort()
    .join('\n')
  useEffect(() => {
    const evict = () => useAgentBrowserStore.getState().evict(new Set(shownKey ? shownKey.split('\n') : []))
    evict()
    const timer = setInterval(evict, IDLE_SWEEP_MS)
    return () => clearInterval(timer)
  }, [pages, shownKey])

  usePruneLinkPages()

  // Links clicked in a cloud session's claude.ai page open in that session's panel.
  useEffect(
    () =>
      window.api.agentBrowser.onOpenLink(({ webContentsId, url }) => {
        const sessionId = sessionOfCloudGuest(webContentsId)
        if (sessionId) useAgentBrowserStore.getState().open(sessionId, url)
        else openInDefaultBrowser(url)
      }),
    [],
  )

  return (
    <WebviewLayer testId="agent-browser-layer">
      {Object.values(pages)
        .filter((page) => page.live)
        .map((page) => (
          <BrowserPage key={page.sessionId} page={page} slot={slots[page.sessionId] ?? EMPTY_SLOT} />
        ))}
    </WebviewLayer>
  )
}

/**
 * Drop a session's link page once the session is deleted. Sessions only cover
 * the current project, so a page whose session belongs to another project is
 * kept until that project is open again (as CloudWebPool's usePrunePages).
 */
function usePruneLinkPages() {
  const pages = useAgentBrowserStore((s) => s.pages)
  const sessions = useSessionStore((s) => s.sessions)
  const currentProjectId = useSessionStore((s) => s.currentProjectId)
  const projectOf = useRef(new Map<string, string>())

  useEffect(() => {
    const { close } = useAgentBrowserStore.getState()
    for (const s of sessions) projectOf.current.set(s.id, s.projectId)
    // No project open yet, or mid project switch (the list can still be the previous project's).
    if (currentProjectId == null || !sessions.every((s) => s.projectId === currentProjectId)) return
    for (const id of Object.keys(pages)) {
      if (sessions.some((s) => s.id === id)) continue
      const projectId = projectOf.current.get(id)
      if (projectId === undefined || projectId === currentProjectId) {
        close(id)
        projectOf.current.delete(id)
      }
    }
  }, [pages, sessions, currentProjectId])
}

function BrowserPage({ page, slot }: { page: AgentBrowserPage; slot: Slot }) {
  const { sessionId, url, nonce } = page
  const ref = useRef<WebviewElement | null>(null)
  const ready = useRef(false)
  const loaded = useRef(0)

  // The webview starts on about:blank (how the main process recognises it);
  // the link loads once it is attached, and again whenever one is opened.
  const load = useCallback(() => {
    const el = ref.current
    if (!el || !ready.current || loaded.current === nonce) return
    loaded.current = nonce
    el.loadURL(url).catch(() => {
      // Failures arrive as did-fail-load.
    })
  }, [url, nonce])

  useEffect(load, [load])

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const { setNav } = useAgentBrowserStore.getState()
    const sync = (): void => {
      try {
        const current = el.getURL()
        setNav(sessionId, {
          ...(current && current !== AGENT_BROWSER_ENTRY_URL ? { url: current } : {}),
          title: el.getTitle() === current ? '' : el.getTitle(),
          canGoBack: el.canGoBack(),
          canGoForward: el.canGoForward(),
        })
      } catch {
        // Not attached yet.
      }
    }
    const onReady = (): void => {
      ready.current = true
      sync()
      load()
    }
    const onStart = (): void => setNav(sessionId, { loading: true, error: null })
    const onStop = (): void => {
      setNav(sessionId, { loading: false })
      sync()
    }
    const onFail = (e: Event): void => {
      const { errorCode, errorDescription, isMainFrame } = e as FailLoadEvent
      if (isMainFrame === false || errorCode === ERR_ABORTED) return
      setNav(sessionId, { loading: false, error: errorDescription || `error ${errorCode ?? 'unknown'}` })
    }
    const onGone = (): void => setNav(sessionId, { loading: false, error: 'the page crashed' })
    el.addEventListener('dom-ready', onReady)
    el.addEventListener('did-start-loading', onStart)
    el.addEventListener('did-stop-loading', onStop)
    el.addEventListener('did-navigate', sync)
    el.addEventListener('did-navigate-in-page', sync)
    el.addEventListener('page-title-updated', sync)
    el.addEventListener('did-fail-load', onFail)
    el.addEventListener('render-process-gone', onGone)
    const unregister = registerAgentBrowserControls(sessionId, {
      back: () => el.goBack(),
      forward: () => el.goForward(),
      reload: () => {
        // After a failed load the webview is still on the previous page: retry the link.
        const nav = useAgentBrowserStore.getState().pages[sessionId]?.nav
        if (nav?.error) el.loadURL(nav.url).catch(() => {})
        else el.reload()
      },
      stop: () => el.stop(),
    })
    return () => {
      unregister()
      el.removeEventListener('dom-ready', onReady)
      el.removeEventListener('did-start-loading', onStart)
      el.removeEventListener('did-stop-loading', onStop)
      el.removeEventListener('did-navigate', sync)
      el.removeEventListener('did-navigate-in-page', sync)
      el.removeEventListener('page-title-updated', sync)
      el.removeEventListener('did-fail-load', onFail)
      el.removeEventListener('render-process-gone', onGone)
    }
  }, [sessionId, load])

  const { error } = page.nav

  return (
    <WebviewSlot slot={slot} sessionId={sessionId} testId="agent-browser-slot">
      <webview
        ref={ref as React.Ref<HTMLWebViewElement>}
        src={AGENT_BROWSER_ENTRY_URL}
        partition={CLAUDE_WEB_PARTITION}
        // Lets window.open reach the main process, which loads it in this page.
        allowpopups={'true' as unknown as boolean}
        className="absolute inset-0 h-full w-full bg-white"
        data-testid="agent-browser-webview"
      />
      {error ? (
        <div className="absolute inset-0 flex bg-bg" role="alert">
          <EmptyState
            title="Couldn't load this page"
            description={
              <>
                <p>{error}</p>
                <code className="break-all font-mono">{page.nav.url || url}</code>
              </>
            }
            action={
              <Button variant="secondary" icon={ExternalLinkIcon} onClick={() => openInDefaultBrowser(page.nav.url || url)}>
                Open in browser
              </Button>
            }
          />
        </div>
      ) : null}
    </WebviewSlot>
  )
}
