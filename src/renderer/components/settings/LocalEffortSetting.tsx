import React from 'react'
import { useProjectStore } from '../../stores/projectStore'
import { CLAUDE_EFFORTS, EFFORT_LABELS, type ClaudeEffort, type Project } from '../../../shared/types'

/**
 * Per-project "Default local effort" card for Settings → Project Defaults.
 * Unset means the account's own default (no `--effort` flag). The New Session
 * dialog starts local sessions on it; each agent can still change its effort
 * from the pill under its composer.
 */
export function LocalEffortSetting({ project }: { project: Project }) {
  const updateProject = useProjectStore((s) => s.updateProject)
  const value: ClaudeEffort | '' = project.defaultLocalEffort ?? ''

  const handleChange = async (next: ClaudeEffort | '') => {
    if (next === value) return
    if (!next) {
      const { defaultLocalEffort: _, ...rest } = project
      await updateProject(rest)
    } else {
      await updateProject({ ...project, defaultLocalEffort: next })
    }
  }

  return (
    <div className="border border-border rounded-md" style={{ padding: '12px 14px' }}>
      <div className="flex items-center justify-between gap-3">
        <div>
          <label htmlFor="default-local-effort" className="text-xs font-medium text-text">
            Default local effort
          </label>
          <p className="text-[11px] text-text-muted">
            {value
              ? `New local sessions start on ${EFFORT_LABELS[value].toLowerCase()} effort.`
              : "New local sessions use your Claude account's default effort."}{' '}
            Higher effort thinks longer and uses more of your plan.
          </p>
        </div>
        <select
          id="default-local-effort"
          value={value}
          onChange={(e) => void handleChange(e.target.value as ClaudeEffort | '')}
          className="shrink-0 bg-bg border border-border rounded-md text-xs text-text focus:outline-none focus:border-accent"
          style={{ padding: '5px 8px' }}
        >
          <option value="">Account default</option>
          {CLAUDE_EFFORTS.map((level) => (
            <option key={level} value={level}>
              {EFFORT_LABELS[level]}
            </option>
          ))}
        </select>
      </div>
    </div>
  )
}
