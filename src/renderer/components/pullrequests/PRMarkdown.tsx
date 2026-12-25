import React, { useMemo } from 'react'
import { marked } from 'marked'
import { isWebUrl } from '../../../shared/agent-browser'
import { cn } from '../../lib/cn'
import { CheckIcon } from '../ui/icons'

/** Open a web page in the user's browser, never in the app's own window. */
export const openWebUrl = (url: string): void => {
  void window.api.agentBrowser.openExternal(url)
}

const TAGS = new Set(
  (
    'a b blockquote br code dd del details div dl dt em h1 h2 h3 h4 h5 h6 hr i img input ins kbd li ol p pre q s samp ' +
    'span strong sub summary sup table tbody td tfoot th thead tr ul var'
  ).split(' ')
)
/** Their text is markup or script, not something to read. */
const DROPPED = new Set(['script', 'style', 'iframe', 'object', 'embed', 'template', 'noscript', 'svg', 'math'])
const VOID = new Set(['br', 'hr', 'img', 'input'])
const NO_TEXT = new Set(['table', 'thead', 'tbody', 'tfoot', 'tr'])

function TaskBox({ done }: { done: boolean }) {
  return (
    <span
      role="img"
      aria-label={done ? 'Done' : 'To do'}
      className={cn(
        'mr-1 inline-flex size-3.5 items-center justify-center rounded-sm border align-[-2px]',
        done ? 'border-accent bg-accent text-on-accent' : 'border-border-strong'
      )}
    >
      {done ? <CheckIcon size={10} strokeWidth={3} /> : null}
    </span>
  )
}

function convert(node: Node, key: number): React.ReactNode {
  if (node.nodeType === Node.TEXT_NODE) return node.textContent
  if (node.nodeType !== Node.ELEMENT_NODE) return null
  const el = node as Element
  const tag = el.tagName.toLowerCase()
  if (DROPPED.has(tag)) return null

  const children = VOID.has(tag)
    ? null
    : Array.from(el.childNodes)
        .filter((child) => !(NO_TEXT.has(tag) && child.nodeType === Node.TEXT_NODE))
        .map(convert)
  if (!TAGS.has(tag)) return <React.Fragment key={key}>{children}</React.Fragment>

  switch (tag) {
    case 'a': {
      const href = el.getAttribute('href')?.trim()
      if (!isWebUrl(href)) return <span key={key}>{children}</span>
      return (
        <a
          key={key}
          href={href}
          onClick={(e) => {
            e.preventDefault()
            openWebUrl(href)
          }}
        >
          {children}
        </a>
      )
    }
    case 'img': {
      const src = el.getAttribute('src')?.trim()
      return isWebUrl(src) ? (
        <img key={key} src={src} alt={el.getAttribute('alt') ?? ''} className="max-w-full" />
      ) : null
    }
    case 'input':
      return el.getAttribute('type') === 'checkbox' ? (
        <TaskBox key={key} done={el.hasAttribute('checked')} />
      ) : null
    default: {
      const extra = tag === 'details' && el.hasAttribute('open') ? { open: true } : {}
      return React.createElement(tag, { key, ...extra }, ...(VOID.has(tag) ? [] : (children ?? [])))
    }
  }
}

/**
 * Markdown written on GitHub. Anyone who can comment controls it, so the HTML
 * is parsed without being run and rebuilt from the tags above, with no
 * attributes but the ones named here.
 */
export function PRMarkdown({ body, className }: { body: string; className?: string }) {
  const content = useMemo(() => {
    const html = marked.parse(body, { async: false, breaks: true })
    const doc = new DOMParser().parseFromString(html, 'text/html')
    return Array.from(doc.body.childNodes).map(convert)
  }, [body])
  return <div className={cn('markdown-body', className)}>{content}</div>
}
