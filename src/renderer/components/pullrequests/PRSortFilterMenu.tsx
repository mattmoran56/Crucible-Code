import React, { useEffect, useRef, useState } from 'react'
import { usePRStore } from '../../stores/prStore'
import {
  DEFAULT_PR_VIEW,
  isDefaultView,
  usePRViewStore,
  type PersonFilter,
  type PRRepoView,
  type PRSortKey,
} from '../../stores/prViewStore'
import { cn } from '../../lib/cn'
import { Button, Checkbox, IconButton, ListBox, ListItem, Popover, Pressable, SearchInput, SectionLabel, ToggleGroup } from '../ui'
import { CheckIcon, ChevronLeftIcon, ChevronRightIcon, FilterIcon } from '../ui/icons'

type PersonKey = 'assignee' | 'author' | 'reviewer'

const SORT_OPTIONS: Array<{ value: PRSortKey; label: string }> = [
  { value: 'number', label: 'Number' },
  { value: 'updated', label: 'Updated' },
  { value: 'created', label: 'Created' },
]

const PEOPLE: Record<PersonKey, string> = {
  assignee: 'Assigned to',
  author: 'Created by',
  reviewer: 'Review requested',
}

const CI_OPTIONS: Array<{ key: keyof PRRepoView['ci']; label: string }> = [
  { key: 'success', label: 'Passing' },
  { key: 'failure', label: 'Failing' },
  { key: 'pending', label: 'Running' },
  { key: 'none', label: 'No checks' },
]

const personLabel = (filter: PersonFilter) =>
  filter.kind === 'anyone' ? 'Anyone' : filter.kind === 'me' ? 'Me' : filter.login

const samePerson = (a: PersonFilter, b: PersonFilter) =>
  a.kind === b.kind && (a.kind !== 'login' || (b.kind === 'login' && a.login === b.login))

/** How the sidebar's pull requests are ordered, and which of them show. */
export function PRSortFilterMenu({ repoPath }: { repoPath: string }) {
  const view = usePRViewStore((s) => s.byRepo[repoPath] ?? DEFAULT_PR_VIEW)
  const { patch, reset } = usePRViewStore.getState()
  const [open, setOpen] = useState(false)
  const [picking, setPicking] = useState<PersonKey | null>(null)
  const trigger = useRef<HTMLSpanElement>(null)
  const changed = !isDefaultView(view)

  const close = () => {
    setOpen(false)
    setPicking(null)
  }

  return (
    <>
      <span ref={trigger} className="inline-flex">
        <IconButton
          label="Sort & filter pull requests"
          active={changed}
          aria-expanded={open}
          onClick={() => (open ? close() : setOpen(true))}
        >
          <FilterIcon />
        </IconButton>
      </span>
      <Popover
        open={open}
        onClose={close}
        anchorRef={trigger}
        align="end"
        role="dialog"
        aria-label="Sort & filter pull requests"
        className="max-h-90 w-60"
      >
        {picking ? (
          <PersonPicker
            label={PEOPLE[picking]}
            repoPath={repoPath}
            current={view[picking]}
            onPick={(filter) => {
              patch(repoPath, { [picking]: filter })
              setPicking(null)
            }}
            onBack={() => setPicking(null)}
          />
        ) : (
          <div className="flex flex-col divide-y divide-border">
            <Group label="Sort by">
              <ToggleGroup
                label="Sort by"
                options={SORT_OPTIONS}
                value={view.sortBy}
                onChange={(sortBy) => patch(repoPath, { sortBy })}
                className="self-start"
              />
            </Group>
            <Group label="Show">
              <div className="grid grid-cols-2 gap-1.5">
                <Checkbox
                  label="Ready"
                  checked={view.status.ready}
                  onChange={(ready) => patch(repoPath, { status: { ...view.status, ready } })}
                />
                <Checkbox
                  label="Draft"
                  checked={view.status.draft}
                  onChange={(draft) => patch(repoPath, { status: { ...view.status, draft } })}
                />
              </div>
              <Checkbox
                label="Unseen only"
                checked={view.unseenOnly}
                onChange={(unseenOnly) => patch(repoPath, { unseenOnly })}
              />
            </Group>
            <Group label="CI">
              <div className="grid grid-cols-2 gap-1.5">
                {CI_OPTIONS.map(({ key, label }) => (
                  <Checkbox
                    key={key}
                    label={label}
                    checked={view.ci[key]}
                    onChange={(on) => patch(repoPath, { ci: { ...view.ci, [key]: on } })}
                  />
                ))}
              </div>
            </Group>
            <div className="p-1">
              {(Object.keys(PEOPLE) as PersonKey[]).map((key) => (
                <Pressable
                  key={key}
                  className="flex h-7 w-full items-center gap-2 px-2 hover:bg-hover"
                  onClick={() => setPicking(key)}
                >
                  <span className="shrink-0">{PEOPLE[key]}</span>
                  <span
                    className={cn(
                      'ml-auto min-w-0 truncate text-xs',
                      view[key].kind === 'anyone' ? 'text-text-muted' : 'font-medium text-accent'
                    )}
                  >
                    {personLabel(view[key])}
                  </span>
                  <ChevronRightIcon size={12} className="text-text-muted" />
                </Pressable>
              ))}
            </div>
            {changed ? (
              <div className="sticky bottom-0 flex bg-bg-secondary p-1">
                <Button variant="ghost" className="flex-1" onClick={() => reset(repoPath)}>
                  Reset
                </Button>
              </div>
            ) : null}
          </div>
        )}
      </Popover>
    </>
  )
}

function Group({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5 px-3 py-2">
      <SectionLabel>{label}</SectionLabel>
      {children}
    </div>
  )
}

const MAX_SHOWN = 50

function PersonPicker({
  label,
  repoPath,
  current,
  onPick,
  onBack,
}: {
  label: string
  repoPath: string
  current: PersonFilter
  onPick: (filter: PersonFilter) => void
  onBack: () => void
}) {
  const me = usePRStore((s) => s.currentUser)
  const collaborators = usePRStore((s) => s.collaboratorsCache[repoPath])
  const loadCollaborators = usePRStore((s) => s.loadCollaborators)
  const [query, setQuery] = useState('')

  useEffect(() => {
    // Without the list there is still "Anyone" and "Me".
    if (!collaborators) loadCollaborators(repoPath).catch(() => {})
  }, [collaborators, loadCollaborators, repoPath])

  const typed = query.trim().toLowerCase()
  const people: PersonFilter[] = [
    { kind: 'anyone' },
    ...(me ? [{ kind: 'me' } as const] : []),
    ...(collaborators ?? []).filter((c) => c.login !== me).map((c) => ({ kind: 'login', login: c.login }) as const),
  ]
  const options = people
    .map((filter) => ({ filter, text: filter.kind === 'me' ? `Me (${me})` : personLabel(filter) }))
    .filter((o) => o.text.toLowerCase().includes(typed))
    .slice(0, MAX_SHOWN)

  return (
    <>
      <div className="sticky top-0 flex flex-col gap-1.5 border-b border-border bg-bg-secondary p-1.5">
        <div className="flex items-center gap-1">
          <IconButton label="Back" onClick={onBack}>
            <ChevronLeftIcon />
          </IconButton>
          <span className="font-medium">{label}</span>
        </div>
        <SearchInput
          autoFocus
          aria-label="Filter people"
          placeholder="Filter people"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && options[0]) onPick(options[0].filter)
          }}
        />
      </div>
      {options.length === 0 ? (
        <p className="px-3 py-2 text-xs text-text-muted">No matching collaborators</p>
      ) : (
        <ListBox label={label} className="p-1" onSelect={(i) => onPick(options[i].filter)}>
          {options.map(({ text, filter }) => (
            <ListItem
              key={text}
              selected={samePerson(current, filter)}
              className="flex h-7 items-center gap-2 rounded-sm px-2"
              onClick={() => onPick(filter)}
            >
              <span className="min-w-0 flex-1 truncate">{text}</span>
              {samePerson(current, filter) ? <CheckIcon size={12} className="text-accent" /> : null}
            </ListItem>
          ))}
        </ListBox>
      )}
    </>
  )
}
