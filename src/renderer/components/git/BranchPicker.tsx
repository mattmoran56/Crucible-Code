import React, { useEffect, useMemo, useRef, useState } from 'react'
import { cn } from '../../lib/cn'
import { Button, Popover, SearchInput, type ButtonProps } from '../ui'
import { ChevronDownIcon } from '../ui/icons'

interface BranchPickerProps {
  repoPath: string
  value: string | null
  onSelect: (branch: string) => void
  /** What the button says. */
  children: React.ReactNode
  /** Listed right after the default branch, marked as the session's base. */
  baseBranch?: string
  matchWidth?: boolean
  button?: Omit<ButtonProps, 'children' | 'onClick'>
}

/** A button that opens a searchable list of the repository's branches. */
export function BranchPicker({ repoPath, value, onSelect, children, baseBranch, matchWidth, button }: BranchPickerProps) {
  const anchor = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button
        ref={anchor}
        aria-haspopup="listbox"
        aria-expanded={open}
        {...button}
        onClick={() => setOpen((v) => !v)}
      >
        {children}
        <ChevronDownIcon size={12} className="ml-auto" />
      </Button>
      <Popover open={open} onClose={() => setOpen(false)} anchorRef={anchor} matchWidth={matchWidth} className="w-72">
        <BranchList
          repoPath={repoPath}
          value={value}
          baseBranch={baseBranch}
          onSelect={(branch) => {
            setOpen(false)
            anchor.current?.focus()
            onSelect(branch)
          }}
        />
      </Popover>
    </>
  )
}

function BranchList({
  repoPath,
  value,
  baseBranch,
  onSelect,
}: Pick<BranchPickerProps, 'repoPath' | 'value' | 'baseBranch' | 'onSelect'>) {
  const list = useRef<HTMLDivElement>(null)
  const [query, setQuery] = useState('')
  const [at, setAt] = useState(0)
  const [loaded, setLoaded] = useState<{ branches: string[]; defaultBranch: string | null } | null>(null)

  useEffect(() => {
    let current = true
    void Promise.all([
      window.api.git.listBranches(repoPath).catch(() => []),
      window.api.git.defaultBranch(repoPath).catch(() => null),
    ]).then(([branches, defaultBranch]) => {
      if (current) setLoaded({ branches, defaultBranch })
    })
    return () => {
      current = false
    }
  }, [repoPath])

  const options = useMemo(() => {
    if (!loaded) return []
    const { branches, defaultBranch } = loaded
    const hints = new Map<string, string>()
    if (baseBranch) hints.set(baseBranch, 'base')
    if (defaultBranch) hints.set(defaultBranch, 'default')
    const rank = (b: string) => (b === defaultBranch ? 0 : b === baseBranch ? 1 : 2)
    const q = query.trim().toLowerCase()
    return branches
      .filter((b) => b.toLowerCase().includes(q))
      .sort((a, b) => rank(a) - rank(b))
      .map((branch) => ({ branch, hint: hints.get(branch) }))
  }, [loaded, query, baseBranch])

  useEffect(() => {
    list.current?.children[at]?.scrollIntoView?.({ block: 'nearest' })
  }, [at])

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') setAt((i) => Math.min(i + 1, options.length - 1))
    else if (e.key === 'ArrowUp') setAt((i) => Math.max(i - 1, 0))
    else if (e.key === 'Enter') {
      if (options[at]) onSelect(options[at].branch)
    } else return
    e.preventDefault()
  }

  return (
    <>
      <div className="border-b border-border p-1.5">
        <SearchInput
          autoFocus
          role="combobox"
          aria-expanded="true"
          aria-controls="branch-options"
          aria-activedescendant={options[at] ? `branch-option-${at}` : undefined}
          aria-label="Search branches"
          placeholder="Search branches..."
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setAt(0)
          }}
          onKeyDown={onKeyDown}
        />
      </div>
      <div ref={list} id="branch-options" role="listbox" aria-label="Branches" className="max-h-60 overflow-y-auto p-1">
        {options.map(({ branch, hint }, i) => (
          <div
            key={branch}
            id={`branch-option-${i}`}
            role="option"
            aria-selected={branch === value}
            title={branch}
            className={cn(
              'flex h-7 items-center gap-2 rounded-sm px-2',
              branch === value && 'bg-accent-subtle',
              i === at && 'bg-hover'
            )}
            onMouseMove={() => setAt(i)}
            onClick={() => onSelect(branch)}
          >
            <span className="truncate">{branch}</span>
            {hint ? <span className="ml-auto text-xs text-text-muted">{hint}</span> : null}
          </div>
        ))}
        {options.length === 0 ? (
          <p className="px-2 py-1.5 text-text-muted">{loaded ? 'No matching branches' : 'Loading branches...'}</p>
        ) : null}
      </div>
    </>
  )
}
