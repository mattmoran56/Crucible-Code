import { Tab, Tabs } from '@renderer/components/ui'
import type { Project } from '../types'

interface Props {
  projects: Project[]
  activeProjectId: string | null
  onSelect: (projectId: string) => void
}

export function ProjectTabs({ projects, activeProjectId, onSelect }: Props) {
  return (
    <Tabs label="Projects">
      {projects.map((project) => (
        <Tab
          key={project.id}
          active={project.id === activeProjectId}
          onClick={() => onSelect(project.id)}
          title={project.name}
        >
          <span className="max-w-44 truncate">{project.name}</span>
        </Tab>
      ))}
    </Tabs>
  )
}
