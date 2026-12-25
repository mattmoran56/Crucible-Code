import React, { useEffect, useState } from 'react'
import type { PRLabel, Project } from '../../../shared/types'
import { PR_LIST_FIELDS, type PRLabelFilter, type PRListDisplay, type PRListField } from '../../../shared/prDisplay'
import { usePRListDisplayStore } from '../../stores/prListDisplayStore'
import { cn } from '../../lib/cn'
import { Button, Card, PageHeader, Pressable, SectionLabel, SettingRow, Spinner, Switch, ToggleGroup } from '../ui'
import { CheckIcon } from '../ui/icons'

interface Scope {
  name: string
  display: PRListDisplay
  save: (next: PRListDisplay) => void
}

/** Which details each pull request shows: one column for the default, one for the project. */
export function PRListDisplaySettings({ project }: { project?: Project }) {
  const { default: fallback, byRepo, setDefault, setForRepo, resetForRepo, hasOverride } = usePRListDisplayStore()
  const repoPath = project?.repoPath
  const customised = !!repoPath && hasOverride(repoPath)

  const defaults: Scope = { name: 'Default', display: fallback, save: setDefault }
  const own: Scope | null =
    project && repoPath
      ? {
          name: project.name,
          display: byRepo[repoPath] ?? fallback,
          save: (next) => setForRepo(repoPath, next),
        }
      : null
  const scopes = own ? [defaults, own] : [defaults]
  const labelScopes = scopes.filter((s) => s.display.fields.labels)
  const { labels, loading } = useRepoLabels(
    labelScopes.some((s) => s.display.labelFilter.mode === 'only') ? repoPath : undefined
  )

  const toggle = (scope: Scope, field: PRListField, on: boolean) =>
    scope.save({ ...scope.display, fields: { ...scope.display.fields, [field]: on } })

  return (
    <>
      <PageHeader title="Pull request list" description="What each pull request shows in the sidebar." />
      <Card>
        <div className="flex h-10 items-center border-b border-border px-4 text-xs font-medium text-text-muted">
          <SectionLabel className="flex-1">Details shown</SectionLabel>
          <span className="w-20 text-center">Default</span>
          {own ? (
            <span className="flex w-36 flex-col items-center">
              <span className="max-w-full truncate" title={own.name}>
                {own.name}
              </span>
              <span className="font-normal">{customised ? 'Customised' : 'Inherited'}</span>
            </span>
          ) : null}
        </div>
        {PR_LIST_FIELDS.map((field) => (
          <div
            key={field.key}
            role="group"
            aria-label={field.label}
            className="flex items-center border-b border-border px-4 py-1.5 last:border-b-0"
          >
            <span className="min-w-0 flex-1 pr-4">
              <span className="block text-sm text-text">{field.label}</span>
              <span className="block truncate text-xs text-text-muted">{field.description}</span>
            </span>
            {scopes.map((scope, i) => (
              <span key={scope.name + i} className={cn('flex justify-center', i === 0 ? 'w-20' : 'w-36')}>
                <Switch
                  label={`${field.label}, ${scope.name}`}
                  checked={scope.display.fields[field.key]}
                  onChange={(on) => toggle(scope, field.key, on)}
                />
              </span>
            ))}
          </div>
        ))}
        {customised && repoPath ? (
          <div className="flex items-center justify-between gap-4 px-4 py-2 text-xs text-text-muted">
            {project.name} has its own list, so changes to the default don&apos;t reach it.
            <Button variant="secondary" size="sm" onClick={() => resetForRepo(repoPath)}>
              Reset to default
            </Button>
          </div>
        ) : null}
      </Card>

      {labelScopes.length > 0 ? (
        <section aria-label="Labels to show" className="mt-6">
          <SectionLabel className="pb-2">Labels to show</SectionLabel>
          <Card>
            {labelScopes.map((scope) => (
              <LabelFilterRow
                key={scope === own ? 'own' : 'default'}
                scope={scope}
                known={labels}
                loading={loading}
              />
            ))}
          </Card>
        </section>
      ) : null}
    </>
  )
}

function useRepoLabels(repoPath: string | undefined) {
  const [labels, setLabels] = useState<PRLabel[] | null>(null)
  useEffect(() => {
    if (!repoPath) return
    let stale = false
    window.api.github
      .listRepoLabels(repoPath)
      .catch(() => [])
      .then((found) => {
        if (!stale) setLabels(found)
      })
    return () => {
      stale = true
    }
  }, [repoPath])
  return { labels: labels ?? [], loading: !!repoPath && labels === null }
}

function LabelFilterRow({ scope, known, loading }: { scope: Scope; known: PRLabel[]; loading: boolean }) {
  const filter = scope.display.labelFilter
  const setFilter = (labelFilter: PRLabelFilter) => scope.save({ ...scope.display, labelFilter })
  return (
    <div role="group" aria-label={`Labels to show, ${scope.name}`} className="border-b border-border last:border-b-0">
      <SettingRow label={scope.name} className="border-b-0">
        <ToggleGroup
          label={`Labels to show, ${scope.name}`}
          options={[
            { value: 'all', label: 'All' },
            { value: 'only', label: 'Only selected' },
          ]}
          value={filter.mode}
          onChange={(mode) => {
            if (mode !== filter.mode) setFilter(mode === 'all' ? { mode } : { mode, names: [] })
          }}
        />
      </SettingRow>
      {filter.mode === 'only' ? (
        <div className="px-4 pb-3">
          <LabelPicker
            selected={filter.names}
            known={known}
            loading={loading}
            onChange={(names) => setFilter({ mode: 'only', names })}
          />
        </div>
      ) : null}
    </div>
  )
}

function LabelPicker({
  selected,
  known,
  loading,
  onChange,
}: {
  selected: string[]
  known: PRLabel[]
  loading: boolean
  onChange: (names: string[]) => void
}) {
  // A chosen label may be from another repository, or not fetched yet.
  const unknown = selected
    .filter((name) => !known.some((l) => l.name === name))
    .map((name): PRLabel => ({ name, color: '888888' }))
  const all = [...known, ...unknown].sort((a, b) => a.name.localeCompare(b.name))

  if (all.length === 0) {
    return loading ? <Spinner /> : <p className="text-xs text-text-muted">No labels found in this repository.</p>
  }
  return (
    <div className="flex flex-wrap gap-1.5">
      {all.map((label) => {
        const on = selected.includes(label.name)
        return (
          <Pressable
            key={label.name}
            role="checkbox"
            aria-checked={on}
            aria-label={label.name}
            onClick={() =>
              onChange(on ? selected.filter((n) => n !== label.name) : [...selected, label.name])
            }
            className={cn(
              'inline-flex h-6 items-center gap-1.5 rounded-full border px-2 text-xs text-text',
              on ? 'border-accent bg-accent-subtle' : 'border-border-strong hover:bg-hover'
            )}
          >
            <span
              aria-hidden="true"
              className="size-2 shrink-0 rounded-full"
              style={{ backgroundColor: `#${label.color}` }}
            />
            {label.name}
            {on ? <CheckIcon size={12} className="text-accent" /> : null}
          </Pressable>
        )
      })}
    </div>
  )
}
