import React, { useState } from 'react'
import type { PullRequest } from '../../../shared/types'
import { cn } from '../../lib/cn'
import { Button, Dialog, Field, Pressable, SearchInput } from '../ui'
import { PRStateIcon } from '../pullrequests/PRStateIcon'

interface Props {
  open: boolean
  sessionName: string
  currentPR?: number
  pullRequests: PullRequest[]
  onClose: () => void
  onAssign: (prNumber: number | null) => Promise<void>
}

/** Pick one of the repo's PRs (or type its number) to assign to a repo-root session. */
export function AssignPRDialog({ open, sessionName, currentPR, pullRequests, onClose, onAssign }: Props) {
  const [query, setQuery] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const q = query.trim().replace(/^#/, '').toLowerCase()
  const matches = pullRequests.filter(
    (pr) => !q || String(pr.number).startsWith(q) || pr.title.toLowerCase().includes(q) || pr.headRefName.toLowerCase().includes(q)
  )
  const typedNumber = /^\d+$/.test(q) ? Number(q) : null

  const close = () => {
    if (saving) return
    setQuery('')
    setError(null)
    onClose()
  }

  const assign = async (prNumber: number) => {
    setSaving(true)
    setError(null)
    try {
      await onAssign(prNumber)
      setQuery('')
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog
      open={open}
      onClose={close}
      title="Assign pull request"
      description={`It shows on ${sessionName} and opens in its PR tab.`}
      footer={
        <Button variant="ghost" onClick={close} disabled={saving}>
          Cancel
        </Button>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault()
          const target = typedNumber ?? (matches.length === 1 ? matches[0].number : null)
          if (target != null && !saving) void assign(target)
        }}
        className="flex flex-col gap-3"
      >
        <Field label="Search or PR number" error={error || undefined}>
          {(ids) => (
            <SearchInput
              {...ids}
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="154, or a title"
              disabled={saving}
            />
          )}
        </Field>
        <div
          role="listbox"
          aria-label="Pull requests"
          className="flex max-h-64 flex-col overflow-y-auto rounded-md border border-border p-1"
        >
          {matches.map((pr) => (
            <Pressable
              key={pr.number}
              role="option"
              aria-selected={pr.number === currentPR}
              disabled={saving}
              onClick={() => void assign(pr.number)}
              className={cn(
                'flex shrink-0 items-center gap-2 px-2 py-1.5 text-sm text-text',
                pr.number === currentPR ? 'bg-accent-subtle' : 'hover:bg-hover'
              )}
            >
              <PRStateIcon pr={pr} />
              <span className="shrink-0 tabular-nums text-text-muted">#{pr.number}</span>
              <span className="truncate">{pr.title}</span>
            </Pressable>
          ))}
          {matches.length === 0 ? (
            <p className="py-3 text-center text-text-muted">
              {typedNumber != null ? `Press Enter to assign #${typedNumber}` : 'No matching pull requests'}
            </p>
          ) : null}
        </div>
      </form>
    </Dialog>
  )
}
