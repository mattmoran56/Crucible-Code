import React, { useState } from 'react'
import { useToastStore } from '../../stores/toastStore'
import { Button } from '../ui'
import { CopyIcon } from '../ui/icons'

interface SuggestionBlockProps {
  text: string
  /** Named in the commit that applies it. */
  author: string
  /** First and last line it replaces, from 1. */
  startLine: number
  endLine: number
  onApply?: (startLine: number, endLine: number, newText: string, author: string) => void | Promise<void>
}

/** A change a reviewer proposes, ready to commit. */
export function SuggestionBlock({ text, author, startLine, endLine, onApply }: SuggestionBlockProps) {
  const [busy, setBusy] = useState(false)

  const apply = async () => {
    setBusy(true)
    try {
      await onApply?.(startLine, endLine, text, author)
    } finally {
      setBusy(false)
    }
  }

  const copy = async () => {
    const { addToast } = useToastStore.getState()
    try {
      await navigator.clipboard.writeText(text)
      addToast('success', 'Suggestion copied')
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : String(err))
    }
  }

  return (
    <div className="my-1 overflow-hidden rounded-md border border-border bg-bg">
      <div className="flex items-center gap-2 border-b border-border py-1 pl-3 pr-1 text-xs text-text-muted">
        <span className="shrink-0 font-medium text-text">Suggested change</span>
        <span className="min-w-0 truncate">
          {startLine === endLine ? `Line ${startLine}` : `Lines ${startLine}–${endLine}`}
        </span>
        <span className="ml-auto flex shrink-0 gap-1">
          <Button variant="ghost" size="sm" icon={CopyIcon} onClick={() => void copy()}>
            Copy
          </Button>
          <Button
            variant="secondary"
            size="sm"
            loading={busy}
            disabled={!onApply}
            title={onApply ? 'Write the change to the worktree and commit it' : 'Open the branch in a worktree to apply this'}
            onClick={() => void apply()}
          >
            Apply suggestion
          </Button>
        </span>
      </div>
      <pre className="whitespace-pre-wrap break-all bg-success-subtle px-3 py-1.5 font-mono text-sm text-text">
        {text.split('\n').map((line, i) => (
          <div key={i}>
            <span className="mr-2 select-none text-success">+</span>
            {line || ' '}
          </div>
        ))}
      </pre>
    </div>
  )
}
