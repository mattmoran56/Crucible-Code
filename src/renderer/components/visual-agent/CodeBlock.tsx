import React, { useEffect, useState } from 'react'
import type { ThemedToken } from 'shiki'
import { highlightCodeTokens } from '../../hooks/useDiffHighlighting'
import { cn } from '../../lib/cn'
import { IconButton } from '../ui'
import { CheckIcon, CopyIcon } from '../ui/icons'

/**
 * A fenced code block. Renders plain mono immediately and swaps in shiki
 * tokens once the shared highlighter resolves (spans with inline colour, never
 * HTML strings).
 */
export function CodeBlock({ code, lang, className }: { code: string; lang: string | null; className?: string }) {
  const [tokens, setTokens] = useState<ThemedToken[][] | null>(null)

  useEffect(() => {
    let cancelled = false
    setTokens(null)
    if (!lang) return
    highlightCodeTokens(code, lang).then((result) => {
      if (!cancelled) setTokens(result)
    })
    return () => {
      cancelled = true
    }
  }, [code, lang])

  const [copied, setCopied] = useState(false)
  const copy = () => {
    void navigator.clipboard.writeText(code).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    })
  }

  return (
    <div className={cn('group relative min-w-0 overflow-hidden rounded-md border border-border bg-bg-tertiary', className)}>
      <span className="absolute right-1 top-1 flex items-center gap-1 rounded-md bg-bg-tertiary pl-2 text-xs text-text-muted">
        {lang}
        <IconButton
          label={copied ? 'Copied' : 'Copy'}
          className="opacity-0 focus-visible:opacity-100 group-focus-within:opacity-100 group-hover:opacity-100"
          onClick={copy}
        >
          {copied ? <CheckIcon size={12} /> : <CopyIcon size={12} />}
        </IconButton>
      </span>
      <pre className="overflow-x-auto px-3 py-2 font-mono text-sm text-text">
        <code {...(lang ? { 'data-lang': lang } : {})}>
          {tokens
            ? tokens.map((line, i) => (
                <React.Fragment key={i}>
                  {line.map((token, j) => (
                    <span key={j} style={token.color ? { color: token.color } : undefined}>
                      {token.content}
                    </span>
                  ))}
                  {i < tokens.length - 1 ? '\n' : null}
                </React.Fragment>
              ))
            : code}
        </code>
      </pre>
    </div>
  )
}
