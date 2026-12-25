import React, { useEffect, useState } from 'react'
import type { Project } from '../../../shared/types'
import { useNotionStore } from '../../stores/notionStore'
import { useProjectStore } from '../../stores/projectStore'
import { useSettingsStore } from '../../stores/settingsStore'
import { IconButton } from '../ui'
import { ArrowLeftIcon } from '../ui/icons'
import { AboutSettings } from './AboutSettings'
import { AccountSettings } from './AccountSettings'
import { AppearanceSettings } from './AppearanceSettings'
import { ButtonSettings } from './ButtonSettings'
import { CleanupSettings } from './CleanupSettings'
import { CloudSettings } from './CloudViewSetting'
import { DictationSettings } from './DictationSettings'
import { NotionIntegrationSettings } from './notion/NotionIntegrationSettings'
import { PRListDisplaySettings } from './PRListDisplaySettings'
import { ProjectVisibilitySettings } from './ProjectVisibilitySettings'
import { ReviewLoopSettings } from './ReviewLoopSettings'
import { SandboxerSettings } from './SandboxerSettings'
import { SessionDefaultsSettings } from './SessionDefaultsSettings'
import { SettingsSidebar } from './SettingsSidebar'
import { StartupPromptSettings } from './StartupPromptSettings'
import { UsageSettings } from './UsageSettings'
import { SECTION_GROUPS, type SettingsSection } from './sections'

const SECTIONS = SECTION_GROUPS.flatMap((group) => group.sections)

export function SettingsPage() {
  const closeSettings = useSettingsStore((s) => s.closeSettings)
  const wanted = useSettingsStore((s) => s.section)
  const setSection = useSettingsStore((s) => s.setSection)
  const projects = useProjectStore((s) => s.projects)
  const activeProjectId = useProjectStore((s) => s.activeProjectId)

  const [chosenProjectId, setChosenProjectId] = useState(activeProjectId)
  const project = projects.find((p) => p.id === chosenProjectId) ?? projects[0]

  const loadNotion = useNotionStore((s) => s.load)
  const notionOn = useNotionStore((s) => (project ? s.configByProject[project.id]?.enabled : undefined))
  useEffect(() => {
    if (project?.id) void loadNotion(project.id)
  }, [project?.id, loadNotion])

  const needsProject = SECTIONS.find((s) => s.id === wanted)?.needsProject
  const section: SettingsSection = needsProject && !project ? 'appearance' : wanted

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) closeSettings()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [closeSettings])

  return (
    <div className="flex h-full flex-col bg-bg">
      <div className="titlebar-drag flex h-10 shrink-0 items-center gap-2 border-b border-border bg-bg-secondary pl-20">
        <IconButton label="Back" tooltipSide="bottom" onClick={closeSettings} className="titlebar-no-drag">
          <ArrowLeftIcon />
        </IconButton>
        <span className="text-sm font-semibold text-text">Settings</span>
      </div>

      <div className="flex min-h-0 flex-1">
        <SettingsSidebar
          active={section}
          onChange={setSection}
          projects={projects}
          projectId={project?.id ?? ''}
          onProjectChange={setChosenProjectId}
          enabled={{ notion: notionOn, sandboxer: project?.sandboxer?.enabled ?? false }}
        />
        {/* Keyed so that a page never shows one project's draft for another. */}
        <main key={`${section}:${project?.id}`} className="min-w-0 flex-1 overflow-y-auto px-8 py-6">
          <div className="max-w-180">
            <SectionPage section={section} project={project} />
          </div>
        </main>
      </div>
    </div>
  )
}

function SectionPage({ section, project }: { section: SettingsSection; project?: Project }) {
  switch (section) {
    case 'appearance':
      return <AppearanceSettings />
    case 'dictation':
      return <DictationSettings />
    case 'buttons':
      return <ButtonSettings />
    case 'about':
      return <AboutSettings />
    case 'accounts':
      return <AccountSettings />
    case 'usage':
      return <UsageSettings />
    case 'cloud':
      return <CloudSettings />
    case 'cleanup':
      return <CleanupSettings />
    case 'projects':
      return <ProjectVisibilitySettings />
    case 'pr-list':
      return <PRListDisplaySettings project={project} />
    case 'review-loop':
      return <ReviewLoopSettings project={project} />
  }
  if (!project) return null
  switch (section) {
    case 'session-defaults':
      return <SessionDefaultsSettings project={project} />
    case 'startup-prompts':
      return <StartupPromptSettings project={project} />
    case 'notion':
      return <NotionIntegrationSettings project={project} />
    case 'sandboxer':
      return <SandboxerSettings project={project} />
  }
}
