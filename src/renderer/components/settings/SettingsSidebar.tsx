import React, { useState } from 'react'
import type { Project } from '../../../shared/types'
import { cn } from '../../lib/cn'
import { Badge, Pressable, SearchInput, SectionLabel, Select } from '../ui'
import { visibleGroups, type SectionMatch, type SettingsSection } from './sections'

interface Props {
  active: SettingsSection
  onChange: (section: SettingsSection) => void
  projects: Project[]
  projectId: string
  onProjectChange: (projectId: string) => void
  /** Whether an optional integration is on for the chosen project. */
  enabled?: Partial<Record<SettingsSection, boolean>>
}

export function SettingsSidebar({
  active,
  onChange,
  projects,
  projectId,
  onProjectChange,
  enabled = {},
}: Props) {
  const [query, setQuery] = useState('')
  const groups = visibleGroups(query, projects.length > 0)

  const onFilterKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && query && groups[0]) onChange(groups[0].sections[0].id)
    if (e.key === 'Escape' && query) {
      // First Escape clears the filter; the next one closes settings.
      e.stopPropagation()
      setQuery('')
    }
  }

  return (
    <aside className="flex h-full w-50 shrink-0 flex-col border-r border-border bg-bg-secondary">
      <div className="px-2 pb-1 pt-3">
        <SearchInput
          aria-label="Filter settings"
          placeholder="Filter settings"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={onFilterKeyDown}
        />
      </div>
      <nav aria-label="Settings" className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-2 py-2">
        {groups.map((group) => (
          <section key={group.label} aria-label={group.label}>
            <SectionLabel className="px-2 pb-1">{group.label}</SectionLabel>
            {group.perProject && projects.length > 0 ? (
              <Select
                aria-label="Project"
                className="mb-1.5 flex w-full"
                value={projectId}
                onChange={(e) => onProjectChange(e.target.value)}
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </Select>
            ) : null}
            <div className="flex flex-col gap-px">
              {group.sections.map((section) => (
                <NavItem
                  key={section.id}
                  section={section}
                  active={section.id === active}
                  enabled={enabled[section.id]}
                  onClick={() => onChange(section.id)}
                />
              ))}
            </div>
          </section>
        ))}
        {groups.length === 0 ? (
          <p className="px-2 text-xs text-text-muted">No setting matches &ldquo;{query.trim()}&rdquo;.</p>
        ) : null}
      </nav>
    </aside>
  )
}

function NavItem({
  section,
  active,
  enabled,
  onClick,
}: {
  section: SectionMatch
  active: boolean
  enabled?: boolean
  onClick: () => void
}) {
  const Icon = section.icon
  return (
    <Pressable
      aria-current={active ? 'page' : undefined}
      onClick={onClick}
      className={cn(
        'flex items-start gap-2 rounded-md px-2 py-1.5 text-sm text-text',
        active ? 'bg-accent-subtle font-medium' : 'hover:bg-hover'
      )}
    >
      <Icon className={cn('mt-0.5', active ? 'text-accent' : 'text-text-muted')} />
      <span className="min-w-0 flex-1">
        <span className="block truncate">{section.label}</span>
        {section.matches.map((name) => (
          <span key={name} className="block truncate text-xs font-normal text-text-muted">
            {name}
          </span>
        ))}
      </span>
      {enabled === undefined ? null : enabled ? (
        <Badge className="mt-px">On</Badge>
      ) : (
        <span className="mt-px text-xs font-normal text-text-muted">Off</span>
      )}
    </Pressable>
  )
}
