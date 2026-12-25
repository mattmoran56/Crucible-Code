import React, { useEffect, useId, useMemo, useRef, useState } from 'react'
import type { PullRequest } from '../../../shared/types'
import { cn } from '../../lib/cn'
import { usePRStore } from '../../stores/prStore'
import { Button, Popover, SearchInput, Spinner } from '../ui'
import {
  BranchIcon,
  CheckIcon,
  ChevronDownIcon,
  MergeIcon,
  PullRequestDraftIcon,
  PullRequestIcon,
  type IconComponent,
} from '../ui/icons'

interface CodeBranchPickerProps {
  repoPath: string
  currentBranch: string
  /** Called when the user picks a branch other than the current one. */
  onSelect: (branch: string) => void
}

function prState(pr: PullRequest): { word: string; Icon: IconComponent; tone: string } {
  if (pr.state === 'MERGED') return { word: 'merged', Icon: MergeIcon, tone: 'text-merged' }
  if (pr.isDraft) return { word: 'draft', Icon: PullRequestDraftIcon, tone: 'text-text-muted' }
  return { word: 'open', Icon: PullRequestIcon, tone: 'text-success' }
}

/** Which branch the main repo is on, and a list to switch it. */
export function CodeBranchPicker({ repoPath, currentBranch, onSelect }: CodeBranchPickerProps) {
  const { pullRequests, loadPRs } = usePRStore()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [branches, setBranches] = useState<string[]>([])
  const [defaultBranch, setDefaultBranch] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [highlight, setHighlight] = useState(0)
  const trigger = useRef<HTMLButtonElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const listId = useId()

  const prByBranch = useMemo(() => {
    const map = new Map<string, PullRequest>()
    for (const pr of pullRequests) {
      // A branch can have had several: the live one matters.
      const existing = map.get(pr.headRefName)
      if (!existing || (existing.state === 'MERGED' && pr.state !== 'MERGED')) map.set(pr.headRefName, pr)
    }
    return map
  }, [pullRequests])

  useEffect(() => {
    if (!open) return
    let stale = false
    setLoading(true)
    setQuery('')
    void Promise.all([
      window.api.git.listBranches(repoPath).catch(() => []),
      window.api.git.defaultBranch(repoPath).catch(() => null),
      loadPRs(repoPath).catch(() => undefined),
    ]).then(([all, main]) => {
      if (stale) return
      setBranches(all)
      setDefaultBranch(main ?? null)
      setLoading(false)
    })
    return () => {
      stale = true
    }
  }, [open, repoPath, loadPRs])

  // The default branch and the current one lead, then the rest as git lists them.
  const shown = useMemo(() => {
    const leading = [defaultBranch, currentBranch].filter((b): b is string => !!b && branches.includes(b))
    return [...new Set([...leading, ...branches])].filter((b) => b.toLowerCase().includes(query.toLowerCase()))
  }, [branches, defaultBranch, currentBranch, query])

  // Until something is typed, Enter stays on the current branch.
  useEffect(() => setHighlight(query ? 0 : Math.max(0, shown.indexOf(currentBranch))), [query, shown, currentBranch])
  useEffect(() => {
    list.current?.querySelector('[data-highlighted]')?.scrollIntoView?.({ block: 'nearest' })
  }, [highlight])

  const pick = (branch: string | undefined) => {
    if (!branch) return
    setOpen(false)
    if (branch !== currentBranch) onSelect(branch)
  }

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') setHighlight((i) => Math.min(i + 1, shown.length - 1))
    else if (e.key === 'ArrowUp') setHighlight((i) => Math.max(i - 1, 0))
    else if (e.key === 'Enter') pick(shown[highlight])
    else return
    e.preventDefault()
  }

  const currentPR = prByBranch.get(currentBranch)
  const CurrentIcon = currentPR ? prState(currentPR).Icon : BranchIcon

  return (
    <>
      <Button
        ref={trigger}
        variant="ghost"
        size="sm"
        // Inside a clickable row, which handles Enter and Space itself.
        onClick={(e) => {
          e.stopPropagation()
          setOpen((was) => !was)
        }}
        onKeyDown={(e) => e.stopPropagation()}
        title={currentPR ? `${currentBranch} (#${currentPR.number}, ${prState(currentPR).word})` : currentBranch}
        aria-expanded={open}
        aria-haspopup="listbox"
        className="ml-auto min-w-0 shrink gap-1 px-1.5 font-normal"
      >
        <CurrentIcon size={12} className={currentPR ? prState(currentPR).tone : undefined} />
        <span className="truncate font-mono">{currentBranch}</span>
        <ChevronDownIcon size={12} />
      </Button>

      <Popover open={open} onClose={() => setOpen(false)} anchorRef={trigger} className="flex w-80 flex-col overflow-hidden">
        <div className="shrink-0 border-b border-border p-2">
          <SearchInput
            autoFocus
            role="combobox"
            aria-expanded
            aria-controls={listId}
            aria-activedescendant={shown.length > 0 ? `${listId}-${highlight}` : undefined}
            aria-label="Search branches"
            placeholder="Search branches..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={onKeyDown}
          />
        </div>
        <div ref={list} id={listId} role="listbox" aria-label="Switch branch" className="max-h-80 overflow-y-auto p-1">
          {loading && branches.length === 0 ? (
            <div className="flex justify-center py-4 text-text-muted">
              <Spinner label="Loading branches" />
            </div>
          ) : shown.length === 0 ? (
            <p className="py-4 text-center text-xs text-text-muted">No branch matches</p>
          ) : (
            shown.map((branch, i) => {
              const pr = prByBranch.get(branch)
              const state = pr ? prState(pr) : null
              const current = branch === currentBranch
              return (
                <div
                  key={branch}
                  id={`${listId}-${i}`}
                  role="option"
                  aria-selected={current}
                  data-highlighted={i === highlight || undefined}
                  title={branch}
                  onClick={() => pick(branch)}
                  onMouseMove={() => setHighlight(i)}
                  className={cn('flex h-7 items-center gap-2 rounded-sm px-2', i === highlight && 'bg-hover')}
                >
                  <CheckIcon size={12} className={cn('text-accent', !current && 'invisible')} />
                  <span className="min-w-0 flex-1 truncate font-mono">{branch}</span>
                  {branch === defaultBranch ? <span className="text-xs text-text-muted">default</span> : null}
                  {pr && state ? (
                    <span className="flex shrink-0 items-center gap-1 text-xs tabular-nums text-text-muted">
                      #{pr.number}
                      <state.Icon size={12} className={state.tone} aria-label={state.word} />
                    </span>
                  ) : null}
                </div>
              )
            })
          )}
        </div>
      </Popover>
    </>
  )
}
