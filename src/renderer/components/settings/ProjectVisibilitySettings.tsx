import React from 'react'
import { useProjectStore } from '../../stores/projectStore'
import { Card, EmptyState, PageHeader, SettingRow, Switch } from '../ui'
import { FolderIcon } from '../ui/icons'

export function ProjectVisibilitySettings() {
  const projects = useProjectStore((s) => s.projects)
  const setProjectHidden = useProjectStore((s) => s.setProjectHidden)
  return (
    <>
      <PageHeader
        title="Projects"
        description="Choose which projects are shown as tabs. A hidden project keeps its sessions and settings."
      />
      <Card>
        {projects.length === 0 ? <EmptyState compact icon={FolderIcon} title="No projects yet" /> : null}
        {projects.map((p) => (
          <SettingRow
            key={p.id}
            label={<span className="block truncate">{p.name}</span>}
            description={
              <span className="block truncate font-mono" title={p.repoPath}>
                {p.repoPath}
              </span>
            }
          >
            <Switch
              label={`Show ${p.name} as a tab`}
              checked={!p.hidden}
              onChange={(shown) => void setProjectHidden(p.id, !shown)}
            />
          </SettingRow>
        ))}
      </Card>
    </>
  )
}
