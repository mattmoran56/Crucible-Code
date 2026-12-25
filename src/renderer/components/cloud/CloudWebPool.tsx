// The app-root layer that owns every embedded claude.ai page (see
// cloudWebPoolStore). Each page's <webview> is created once and never moved in
// the DOM — Electron reloads a webview's guest whenever it is detached and
// reattached — so switching sessions, or moving the Agent tab between
// columns, no longer reloads the page. The active page is laid over its
// CloudWebView placeholder; the others stay alive at their last size but
// hidden, so their layout and scroll position survive.
//
// Mounted once in App, for the life of the window.

import React, { useEffect, useMemo, useRef } from 'react'
import { CLAUDE_WEB_PARTITION } from '../../../shared/cloud-session'
import { useCloudSessionStore } from '../../stores/cloudSessionStore'
import { CLOUD_WEB_IDLE_MS, type CloudWebEntry, useCloudWebPoolStore } from '../../stores/cloudWebPoolStore'
import { useSessionStore } from '../../stores/sessionStore'
import { Button, EmptyState, Spinner } from '../ui'
import { ExternalLinkIcon } from '../ui/icons'
import { EMPTY_SLOT, WebviewLayer, WebviewSlot, useWebviewSlots, type Slot } from './webviewLayer'

/** How often hidden pages are checked against CLOUD_WEB_IDLE_MS. */
export const IDLE_SWEEP_MS = Math.min(60_000, CLOUD_WEB_IDLE_MS)

/** Chromium's "aborted" — a navigation replaced by another; not a failure. */
const ERR_ABORTED = -3

/** Webview DOM events we listen to (Electron fires them as plain DOM events). */
interface FailLoadEvent extends Event {
  errorCode?: number
  errorDescription?: string
  isMainFrame?: boolean
}

export function CloudWebPool() {
  const entries = useCloudWebPoolStore((s) => s.entries)
  const claims = useCloudWebPoolStore((s) => s.claims)
  const slots = useWebviewSlots(
    useMemo(() => Object.keys(entries), [entries]),
    claims,
    useCloudWebPoolStore.getState().touch
  )

  // Keep at most MAX_CLOUD_WEB_ENTRIES pages and unload ones hidden for over
  // CLOUD_WEB_IDLE_MS, never evicting a shown one.
  const shownKey = Object.keys(slots)
    .filter((id) => slots[id].shown)
    .sort()
    .join('\n')
  useEffect(() => {
    const evict = () => useCloudWebPoolStore.getState().evict(new Set(shownKey ? shownKey.split('\n') : []))
    evict()
    const timer = setInterval(evict, IDLE_SWEEP_MS)
    return () => clearInterval(timer)
  }, [entries, shownKey])

  usePrunePages()

  return (
    <WebviewLayer testId="cloud-web-pool">
      {Object.values(entries).map((entry) => (
        <PooledPage key={entry.sessionId} entry={entry} slot={slots[entry.sessionId] ?? EMPTY_SLOT} />
      ))}
    </WebviewLayer>
  )
}

/**
 * Drop a session's page once it is deleted, no longer in the cloud, or
 * teleported. Sessions only cover the current project, so a page whose
 * session belongs to another project is kept until that project is open again.
 */
function usePrunePages() {
  const entries = useCloudWebPoolStore((s) => s.entries)
  const sessions = useSessionStore((s) => s.sessions)
  const currentProjectId = useSessionStore((s) => s.currentProjectId)
  const teleports = useCloudSessionStore((s) => s.teleports)
  const projectOf = useRef(new Map<string, string>())

  useEffect(() => {
    const { remove } = useCloudWebPoolStore.getState()
    for (const s of sessions) projectOf.current.set(s.id, s.projectId)
    // Mid project switch the list can still be the previous project's.
    const settled = sessions.every((s) => s.projectId === currentProjectId)
    for (const id of Object.keys(entries)) {
      const session = sessions.find((s) => s.id === id)
      if (session) {
        if (session.location !== 'cloud' || session.cloud?.teleportedAt || id in teleports) remove(id)
      } else if (id in teleports) {
        remove(id)
      } else if (settled) {
        const projectId = projectOf.current.get(id)
        if (projectId === undefined || projectId === currentProjectId) remove(id)
      }
    }
  }, [entries, sessions, currentProjectId, teleports])
}

function PooledPage({ entry, slot }: { entry: CloudWebEntry; slot: Slot }) {
  const { sessionId, url, attempt, load } = entry
  const ref = useRef<HTMLElement | null>(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const { setLoad, setWebview } = useCloudWebPoolStore.getState()
    setWebview(sessionId, el)
    const onStop = () => setLoad(sessionId, attempt, { kind: 'ready' })
    const onFail = (e: Event) => {
      const { errorCode, errorDescription, isMainFrame } = e as FailLoadEvent
      if (isMainFrame === false || errorCode === ERR_ABORTED) return
      setLoad(sessionId, attempt, { kind: 'failed', reason: errorDescription || `error ${errorCode ?? 'unknown'}` })
    }
    const onGone = () => setLoad(sessionId, attempt, { kind: 'failed', reason: 'the page crashed' })
    el.addEventListener('dom-ready', onStop)
    el.addEventListener('did-stop-loading', onStop)
    el.addEventListener('did-fail-load', onFail)
    el.addEventListener('render-process-gone', onGone)
    return () => {
      el.removeEventListener('dom-ready', onStop)
      el.removeEventListener('did-stop-loading', onStop)
      el.removeEventListener('did-fail-load', onFail)
      el.removeEventListener('render-process-gone', onGone)
      if (useCloudWebPoolStore.getState().webviews[sessionId] === el) setWebview(sessionId, null)
    }
  }, [sessionId, attempt])

  return (
    <WebviewSlot slot={slot} sessionId={sessionId} testId="cloud-web-slot">
      <webview
        key={`${url}#${attempt}`}
        ref={ref as React.Ref<HTMLWebViewElement>}
        src={url}
        partition={CLAUDE_WEB_PARTITION}
        // Lets window.open reach the main process's handler, which keeps
        // sign-in popups in-app and sends every other link to the browser.
        // (React needs the string form for this non-standard attribute.)
        allowpopups={'true' as unknown as boolean}
        className="absolute inset-0 h-full w-full"
        data-testid="cloud-webview"
      />

      {load.kind === 'loading' ? (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-bg" role="status">
          <span className="flex items-center gap-2 text-sm text-text-muted">
            <Spinner className="text-accent" /> Loading claude.ai…
          </span>
        </div>
      ) : null}

      {load.kind === 'failed' ? (
        <div className="absolute inset-0 flex bg-bg" role="alert">
          <EmptyState
            title="Couldn't load the cloud session page"
            description={load.reason}
            action={
              <>
                <Button variant="secondary" onClick={() => useCloudWebPoolStore.getState().retry(sessionId)}>
                  Retry
                </Button>
                <Button variant="ghost" icon={ExternalLinkIcon} onClick={() => void window.api.cloudSession.openUrl(url)}>
                  Open in browser
                </Button>
              </>
            }
          />
        </div>
      ) : null}
    </WebviewSlot>
  )
}
