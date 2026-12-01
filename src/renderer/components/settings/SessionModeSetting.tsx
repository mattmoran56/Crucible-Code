import React from 'react'
import { useProjectStore } from '../../stores/projectStore'
import type { Project, SessionMode } from '../../../shared/types'
import { ToggleGroup } from '../ui/ToggleGroup'

const MODE_OPTIONS: { value: SessionMode; label: string }[] = [
  { value: 'single-branch', label: 'Single branch' },
  { value: 'orchestrator', label: 'Orchestrator' },
]

/**
 * Per-project "Default session type" card for Settings → Project Defaults.
 * Unset means Single branch. The New Session dialog starts on it; a session
 * can still pick the other under the dialog's Advanced section.
 */
export function SessionModeSetting({ project }: { project: Project }) {
  const updateProject = useProjectStore((s) => s.updateProject)
  const value: SessionMode = project.defaultSessionMode === 'orchestrator' ? 'orchestrator' : 'single-branch'

  const handleChange = async (next: SessionMode) => {
    if (next === value) return
    if (next === 'single-branch') {
      const { defaultSessionMode: _, ...rest } = project
      await updateProject(rest)
    } else {
      await updateProject({ ...project, defaultSessionMode: next })
    }
  }

  return (
    <div className="border border-border rounded-md" style={{ padding: '12px 14px' }}>
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-text">Default session type</p>
          <p className="text-[11px] text-text-muted">
            {value === 'orchestrator'
              ? 'New sessions may create, switch between and push any branches the task needs.'
              : 'New sessions work on their own branch only.'}
          </p>
        </div>
        <ToggleGroup options={MODE_OPTIONS} value={value} onChange={handleChange} className="shrink-0" />
      </div>
    </div>
  )
}
