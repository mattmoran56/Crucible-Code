import React from 'react'
import {
  CLAUDE_EFFORTS,
  EFFORT_LABELS,
  type ClaudeEffort,
  type Project,
  type SessionLocation,
  type SessionMode,
} from '../../../shared/types'
import { useProjectStore } from '../../stores/projectStore'
import { Card, PageHeader, Select, SettingRow, ToggleGroup } from '../ui'
import { useAccountStatuses } from './useAccountStatuses'

const LOCATIONS: { value: SessionLocation; label: string }[] = [
  { value: 'cloud', label: 'Cloud' },
  { value: 'local', label: 'Local' },
]

const MODES: { value: SessionMode; label: string }[] = [
  { value: 'single-branch', label: 'Single branch' },
  { value: 'orchestrator', label: 'Orchestrator' },
]

const without = <K extends keyof Project>(project: Project, key: K): Project => {
  const { [key]: _, ...rest } = project
  return rest as Project
}

/** What the New Session dialog starts on for a project. The labels match the dialog's. */
export function SessionDefaultsSettings({ project }: { project: Project }) {
  const updateProject = useProjectStore((s) => s.updateProject)
  const accounts = useProjectStore((s) => s.claudeAccounts)
  const { statuses } = useAccountStatuses(accounts)

  const location: SessionLocation = project.defaultSessionLocation ?? 'cloud'
  const mode: SessionMode = project.defaultSessionMode === 'orchestrator' ? 'orchestrator' : 'single-branch'
  const effort: ClaudeEffort | '' = project.defaultLocalEffort ?? ''
  const login = statuses[project.claudeAccountId ?? '']

  return (
    <>
      <PageHeader
        title="New session defaults"
        description={`What the New Session dialog starts on for ${project.name}. You can change any of it for one session.`}
      />
      <Card>
        <SettingRow
          label="Run in"
          description={
            location === 'cloud'
              ? "Claude Code on the web. Needs a claude.ai login and the repository on GitHub with the Claude GitHub App installed. The session's branch is pushed when it starts, and you can teleport the session down to this machine later."
              : 'A worktree on this machine.'
          }
        >
          <ToggleGroup
            label="Run in"
            options={LOCATIONS}
            value={location}
            onChange={(next) => {
              if (next !== location) void updateProject({ ...project, defaultSessionLocation: next })
            }}
          />
        </SettingRow>
        <SettingRow
          label="Session type"
          description={
            mode === 'orchestrator'
              ? 'Sessions may create, switch between and push any branches the task needs.'
              : 'Sessions work on their own branch only.'
          }
        >
          <ToggleGroup
            label="Session type"
            options={MODES}
            value={mode}
            onChange={(next) => {
              if (next === mode) return
              void updateProject(
                next === 'single-branch'
                  ? without(project, 'defaultSessionMode')
                  : { ...project, defaultSessionMode: next }
              )
            }}
          />
        </SettingRow>
        <SettingRow
          label="Model effort"
          description="For local sessions. Higher effort thinks longer and uses more of your plan."
        >
          <Select
            aria-label="Model effort"
            className="w-44"
            value={effort}
            onChange={(e) => {
              const next = e.target.value as ClaudeEffort | ''
              void updateProject(
                next ? { ...project, defaultLocalEffort: next } : without(project, 'defaultLocalEffort')
              )
            }}
          >
            <option value="">Account default</option>
            {CLAUDE_EFFORTS.map((level) => (
              <option key={level} value={level}>
                {EFFORT_LABELS[level]}
              </option>
            ))}
          </Select>
        </SettingRow>
        <SettingRow
          label="Claude account"
          description={
            login?.email
              ? `Logged in as ${login.email}${login.orgName ? ` (${login.orgName})` : ''}.`
              : login
                ? 'Not logged in. Log in under Accounts.'
                : undefined
          }
        >
          <Select
            aria-label="Claude account"
            className="w-44"
            value={project.claudeAccountId ?? ''}
            onChange={(e) => void updateProject({ ...project, claudeAccountId: e.target.value || undefined })}
          >
            <option value="">Default (~/.claude)</option>
            {accounts.map((account) => (
              <option key={account.id} value={account.id}>
                {account.label}
              </option>
            ))}
          </Select>
        </SettingRow>
      </Card>
    </>
  )
}
