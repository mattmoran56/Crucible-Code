import React, { useEffect, useId, useMemo, useRef, useState } from 'react'
import { cn } from '../../lib/cn'
import { Field, TextInput } from './Field'
import { Popover } from './Popover'

interface BranchComboboxProps {
  label: string
  hint?: string
  value: string
  onChange: (value: string) => void
  onSelect: (branch: string) => void
  branches: string[]
  loading?: boolean
  placeholder?: string
  className?: string
  autoFocus?: boolean
  error?: string
}

/** A branch name you can type or pick. */
export function BranchCombobox({
  label,
  hint,
  value,
  onChange,
  onSelect,
  branches,
  loading,
  placeholder,
  className,
  autoFocus,
  error,
}: BranchComboboxProps) {
  const listId = useId()

  const [open, setOpen] = useState(false)
  const [highlightIndex, setHighlightIndex] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const dropdownRef = useRef<HTMLDivElement>(null)

  // Opened on a branch already chosen, it offers the others too; typing filters.
  const chosen = useMemo(() => branches.includes(value), [branches, value])
  const [typed, setTyped] = useState(false)
  const filtered = useMemo(() => {
    if (!value || (chosen && !typed)) return branches
    const lower = value.toLowerCase()
    return branches.filter((b) => b.toLowerCase().includes(lower))
  }, [branches, value, chosen, typed])

  useEffect(() => {
    setHighlightIndex(Math.max(0, filtered.indexOf(value)))
  }, [filtered.length, value, open])

  useEffect(() => {
    if (!open || !dropdownRef.current) return
    const item = dropdownRef.current.children[highlightIndex] as HTMLElement | undefined
    item?.scrollIntoView({ block: 'nearest' })
  }, [highlightIndex, open])

  const selectBranch = (branch: string) => {
    onSelect(branch)
    setTyped(false)
    setOpen(false)
    inputRef.current?.focus()
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!open) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        setOpen(true)
        e.preventDefault()
      }
      return
    }

    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault()
        setHighlightIndex((i) => Math.min(i + 1, filtered.length - 1))
        break
      case 'ArrowUp':
        e.preventDefault()
        setHighlightIndex((i) => Math.max(i - 1, 0))
        break
      case 'Enter':
        e.preventDefault()
        if (filtered[highlightIndex]) {
          selectBranch(filtered[highlightIndex])
        }
        break
      case 'Escape':
        e.preventDefault()
        setOpen(false)
        break
    }
  }

  const activeDescendant = open && filtered.length > 0 ? `${listId}-${highlightIndex}` : undefined

  return (
    <Field label={label} hint={hint} error={error} className={className}>
      {(ids) => (
        <>
          <TextInput
            ref={inputRef}
            {...ids}
            role="combobox"
            aria-expanded={open}
            aria-controls={listId}
            aria-activedescendant={activeDescendant}
            autoComplete="off"
            autoFocus={autoFocus}
            placeholder={placeholder}
            value={value}
            onChange={(e) => {
              onChange(e.target.value)
              setTyped(true)
              setOpen(true)
            }}
            // Not on focus: an autofocused field would open over the dialog's
            // own buttons before the person has done anything.
            onClick={() => setOpen(true)}
            onKeyDown={handleKeyDown}
          />
          <Popover
            open={open}
            onClose={() => setOpen(false)}
            anchorRef={inputRef}
            matchWidth
            style={{ maxHeight: 240 }}
          >
            <div ref={dropdownRef} id={listId} role="listbox" aria-label={label} className="p-1">
              {loading || filtered.length === 0 ? (
                <div className="px-2 py-1.5 text-sm text-text-muted">
                  {loading ? 'Loading branches...' : 'No matching branches'}
                </div>
              ) : (
                filtered.map((branch, i) => (
                  <div
                    key={branch}
                    id={`${listId}-${i}`}
                    role="option"
                    aria-selected={i === highlightIndex}
                    className={cn(
                      'truncate rounded-sm px-2 py-1.5 text-sm text-text',
                      i === highlightIndex && 'bg-hover'
                    )}
                    onMouseEnter={() => setHighlightIndex(i)}
                    onMouseDown={(e) => {
                      e.preventDefault() // prevent input blur
                      selectBranch(branch)
                    }}
                  >
                    {branch}
                  </div>
                ))
              )}
            </div>
          </Popover>
        </>
      )}
    </Field>
  )
}
