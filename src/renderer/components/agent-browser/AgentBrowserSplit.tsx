// The Agent tab's link browser. Clicking a web link in the conversation opens
// it in a panel that slides in from the right; the conversation (log,
// composer and all) moves over to make room. The split starts at half and
// half, the divider drags (double-click puts it back to half), and the
// toolbar can send the page to the default browser or close the panel.
//
// The page is a <webview> on the claude.ai partition, so it shares the
// sign-ins of the cloud sessions' claude.ai pages. It lives in the app-root
// AgentBrowserLayer (moving a <webview> in the DOM reloads it); this panel
// only holds the placeholder the layer lays it over. Outside Electron
// (Storybook, tests) a stub stands in.

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { isWebUrl } from '../../../shared/agent-browser'
import { cn } from '../../lib/cn'
import {
  agentBrowserControls,
  clampRatio,
  DEFAULT_BROWSER_RATIO,
  useAgentBrowserStore,
  type AgentBrowserPage,
} from '../../stores/agentBrowserStore'
import { canEmbedWebview } from '../cloud/CloudWebView'
import { DragShield } from '../cloud/webviewLayer'
import { EmptyState, IconButton, SplitDivider, TextInput } from '../ui'
import { ArrowLeftIcon, ArrowRightIcon, BrowserIcon, CloseIcon, ExternalLinkIcon, RestartIcon, StopIcon } from '../ui/icons'

/** How long the panel takes to slide in or out. */
export const SLIDE_MS = 200

/** Keyboard step for the divider. */
const RATIO_STEP = 0.05

/** Open a web link in the default browser (the toolbar button, and modifier-clicks). */
export const openInDefaultBrowser = (url: string): void => {
  if (isWebUrl(url)) void window.api.agentBrowser.openExternal(url)
}

/**
 * The web link a click in the conversation lands on, or null. Only absolute
 * http(s) links count: relative ones would resolve against the app itself.
 */
export function linkTarget(target: EventTarget | null): string | null {
  const el = target instanceof Element ? target.closest('a[href]') : null
  const href = el?.getAttribute('href')?.trim()
  return isWebUrl(href) ? href : null
}

/**
 * A click on a web link opens it in the session's link browser (with a
 * modifier, in the default browser). Also used by the aside beside it.
 */
export function routeLinkClick(e: React.MouseEvent, sessionId: string): void {
  if (e.defaultPrevented || e.button !== 0) return
  const url = linkTarget(e.target)
  if (!url) return
  e.preventDefault()
  if (e.metaKey || e.ctrlKey || e.shiftKey) openInDefaultBrowser(url)
  else useAgentBrowserStore.getState().open(sessionId, url)
}

export interface AgentBrowserSplitProps {
  sessionId: string
  visible: boolean
  children: ReactNode
  /** Force the real <webview> placeholder (tests) or the stub (stories); defaults to auto-detect. */
  embed?: boolean
}

export function AgentBrowserSplit({ sessionId, visible, children, embed }: AgentBrowserSplitProps) {
  const page = useAgentBrowserStore((s) => s.pages[sessionId])
  const container = useRef<HTMLDivElement>(null)
  const [dragging, setDragging] = useState(false)

  // Slide in after the first frame at zero width; slide out before closing.
  const [shown, setShown] = useState(false)
  const closing = useRef<ReturnType<typeof setTimeout> | null>(null)
  const isOpen = !!page
  useEffect(() => {
    if (!isOpen) {
      setShown(false)
      return
    }
    if (closing.current) {
      clearTimeout(closing.current)
      closing.current = null
    }
    const raf = requestAnimationFrame(() => setShown(true))
    return () => cancelAnimationFrame(raf)
  }, [isOpen, page?.nonce])
  useEffect(() => () => {
    if (closing.current) clearTimeout(closing.current)
  }, [])

  const close = useCallback(() => {
    setShown(false)
    if (closing.current) clearTimeout(closing.current)
    closing.current = setTimeout(() => {
      closing.current = null
      useAgentBrowserStore.getState().close(sessionId)
    }, SLIDE_MS)
  }, [sessionId])

  const onClickCapture = (e: React.MouseEvent): void => routeLinkClick(e, sessionId)

  const setRatio = (next: number): void => useAgentBrowserStore.getState().setRatio(sessionId, next)

  const ratio = page && shown ? page.ratio : 0

  return (
    <div ref={container} className={cn('relative flex min-h-0 min-w-0 flex-1', !visible && 'hidden')} data-testid="agent-browser-split">
      <div
        className={cn(
          'flex min-h-0 min-w-0 flex-col',
          !dragging && 'transition-[width] ease-out',
        )}
        style={{ width: `${(1 - ratio) * 100}%`, transitionDuration: `${SLIDE_MS}ms` }}
        onClickCapture={onClickCapture}
      >
        {children}
      </div>

      {page ? (
        <>
          <SplitDivider
            label="Resize the link browser"
            title="Drag to resize, double-click for half and half"
            testId="agent-browser-divider"
            value={(1 - clampRatio(page.ratio)) * 100}
            min={0}
            max={100}
            container={container}
            onResize={(width, total) => setRatio(width / total)}
            onStep={(direction) => setRatio(page.ratio + direction * RATIO_STEP)}
            onReset={() => setRatio(DEFAULT_BROWSER_RATIO)}
            onDragging={setDragging}
          />
          <div
            className={cn(
              'flex min-h-0 min-w-0 flex-col overflow-hidden border-l border-border bg-bg',
              !dragging && 'transition-[width] ease-out',
            )}
            style={{ width: `${ratio * 100}%`, transitionDuration: `${SLIDE_MS}ms` }}
            role="region"
            aria-label="Link browser"
            data-testid="agent-browser"
          >
            <Toolbar page={page} onClose={close} />
            <PageSlot page={page} visible={visible && shown} embed={embed} />
          </div>
        </>
      ) : null}

      {dragging ? <DragShield /> : null}
    </div>
  )
}

/* --- toolbar ---------------------------------------------------------------- */

/** `https://github.com/acme/repo/pull/12` → `github.com/acme/repo/pull/12`. */
export const displayUrl = (url: string): string => url.replace(/^https?:\/\//, '').replace(/\/$/, '')

/** What was typed in the address field as a web address, or null: `github.com/acme` gets its https. */
export function typedUrl(text: string): string | null {
  const typed = text.trim()
  const url = /^https?:\/\//i.test(typed) ? typed : `https://${typed}`
  if (/\s/.test(typed) || !isWebUrl(url)) return null
  const { hostname } = new URL(url)
  return hostname.includes('.') || hostname === 'localhost' ? url : null
}

function Toolbar({ page, onClose }: { page: AgentBrowserPage; onClose: () => void }) {
  const { nav, sessionId } = page
  const controls = (): ReturnType<typeof agentBrowserControls> => agentBrowserControls(sessionId)
  const current = nav.url || page.url
  // What is being typed; null while the field just shows where the page is.
  const [typed, setTyped] = useState<string | null>(null)

  const go = (): void => {
    const url = typed === null ? null : typedUrl(typed)
    if (!url) return
    setTyped(null)
    useAgentBrowserStore.getState().open(sessionId, url)
  }

  return (
    <div className="relative flex h-9 shrink-0 items-center gap-0.5 border-b border-border bg-bg-secondary px-2">
      <IconButton label="Back" disabled={!nav.canGoBack} onClick={() => controls()?.back()}>
        <ArrowLeftIcon />
      </IconButton>
      <IconButton label="Forward" disabled={!nav.canGoForward} onClick={() => controls()?.forward()}>
        <ArrowRightIcon />
      </IconButton>
      <IconButton
        label={nav.loading ? 'Stop loading' : 'Reload'}
        onClick={() => (nav.loading ? controls()?.stop() : controls()?.reload())}
      >
        {nav.loading ? <StopIcon size={12} /> : <RestartIcon />}
      </IconButton>
      <TextInput
        aria-label="Address"
        aria-invalid={typed !== null && typed.trim() !== '' && !typedUrl(typed) ? true : undefined}
        title={nav.title ? `${nav.title}\n${current}` : current}
        className="mx-1.5 h-6 min-w-0 flex-1 text-xs"
        spellCheck={false}
        value={typed ?? displayUrl(current)}
        onChange={(e) => setTyped(e.target.value)}
        onFocus={(e) => e.target.select()}
        onBlur={() => setTyped(null)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') go()
          else if (e.key === 'Escape') setTyped(null)
        }}
        data-testid="agent-browser-url"
      />
      <IconButton label="Open in browser" onClick={() => openInDefaultBrowser(current)}>
        <ExternalLinkIcon />
      </IconButton>
      <IconButton label="Close the browser" onClick={onClose}>
        <CloseIcon />
      </IconButton>
      {nav.loading ? <span aria-hidden="true" className="absolute inset-x-0 -bottom-px h-0.5 animate-pulse bg-accent" /> : null}
    </div>
  )
}

/* --- page ------------------------------------------------------------------- */

function PageSlot({ page, visible, embed }: { page: AgentBrowserPage; visible: boolean; embed?: boolean }) {
  return (embed ?? canEmbedWebview()) ? (
    <Placeholder sessionId={page.sessionId} visible={visible} />
  ) : (
    <div className="flex min-h-0 flex-1" data-testid="agent-browser-stub">
      <EmptyState icon={BrowserIcon} title="The page opens here in the app" description={<code className="break-all font-mono">{page.url}</code>} />
    </div>
  )
}

/** Claims the session's page in the layer, which positions it over this box. */
function Placeholder({ sessionId, visible }: { sessionId: string; visible: boolean }) {
  const ref = useRef<HTMLDivElement | null>(null)

  useLayoutEffect(() => {
    const el = ref.current
    if (el) useAgentBrowserStore.getState().claim(sessionId, el, visible)
  }, [sessionId, visible])

  useLayoutEffect(() => {
    const el = ref.current
    return () => {
      if (el) useAgentBrowserStore.getState().release(sessionId, el)
    }
  }, [sessionId])

  return <div ref={ref} className="relative min-h-0 flex-1" data-agent-browser-placeholder={sessionId} />
}
