import React, { useEffect, useState } from 'react'
import type { Project, SandboxerConfigCheck } from '../../../shared/types'
import { useProjectStore } from '../../stores/projectStore'
import { Card, Input, PageHeader, SettingRow, Switch } from '../ui'
import { ErrorIcon, SuccessIcon } from '../ui/icons'

const GIT_STATE_TEXT: Record<SandboxerConfigCheck['gitState'], string> = {
  tracked: 'Committed to the repo, so worktrees use their own copy.',
  ignored: 'Kept out of git, so it is copied into each worktree before a sandbox starts.',
  untracked: 'Not committed and not ignored. It is copied into each worktree and excluded there.',
  'outside-repo': 'Outside the repo, so it is copied into each worktree before a sandbox starts.',
  unknown: '',
}

/** Off by default. When on, sessions get a Sandbox panel. */
export function SandboxerSettings({ project }: { project: Project }) {
  const updateProject = useProjectStore((s) => s.updateProject)
  const enabled = project.sandboxer?.enabled ?? false
  const savedPath = project.sandboxer?.configPath
  const [configPath, setConfigPath] = useState(savedPath ?? '')
  const [check, setCheck] = useState<SandboxerConfigCheck | null>(null)

  useEffect(() => {
    if (!enabled) return
    let stale = false
    window.api.sandboxer
      .checkConfig(project.repoPath, savedPath)
      .catch(() => null)
      .then((result) => {
        if (!stale) setCheck(result)
      })
    return () => {
      stale = true
    }
  }, [enabled, project.repoPath, savedPath])

  const save = (patch: Partial<NonNullable<Project['sandboxer']>>) =>
    updateProject({ ...project, sandboxer: { enabled, ...project.sandboxer, ...patch } })

  const commitPath = () => {
    const next = configPath.trim()
    if (next !== (savedPath ?? '')) void save({ configPath: next || undefined })
  }

  return (
    <>
      <PageHeader
        title="Sandboxer"
        description={`Give each session in ${project.name} its own container, with its own database and storage.`}
      />
      <Card>
        <SettingRow
          label="Run sessions in a sandbox"
          description={
            enabled
              ? 'Deleting a session, by hand or by cleanup, also destroys its sandbox with its database and uploads.'
              : 'Adds a Sandbox panel to each session.'
          }
        >
          <Switch
            label="Run sessions in a sandbox"
            checked={enabled}
            onChange={(next) => void save({ enabled: next })}
          />
        </SettingRow>
        {enabled ? (
          <div className="flex flex-col gap-3 px-4 py-3">
            <Input
              label="Config file"
              placeholder="sandboxer.yaml"
              value={configPath}
              onChange={(e) => setConfigPath(e.target.value)}
              onBlur={commitPath}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commitPath()
              }}
              hint="Relative to the repo root, or an absolute path."
            />
            {check ? (
              <ul data-testid="sandboxer-config-check" className="flex flex-col gap-2 text-xs">
                <CheckLine ok={check.exists} detail={check.exists ? GIT_STATE_TEXT[check.gitState] : undefined}>
                  {check.exists ? 'Found ' : 'Not found: '}
                  <span className="break-all font-mono">{check.path}</span>
                </CheckLine>
                <CheckLine ok={!!check.cliVersion} detail={check.cliVersion ? undefined : 'Install it from sandboxer-core.'}>
                  {check.cliVersion ? `sandboxer ${check.cliVersion} installed` : 'The sandboxer command is not on PATH'}
                </CheckLine>
              </ul>
            ) : null}
          </div>
        ) : null}
      </Card>
    </>
  )
}

function CheckLine({ ok, detail, children }: { ok: boolean; detail?: string; children: React.ReactNode }) {
  const Icon = ok ? SuccessIcon : ErrorIcon
  return (
    <li className="flex gap-2">
      <Icon size={12} className={ok ? 'mt-0.5 text-success' : 'mt-0.5 text-danger'} />
      <span className="min-w-0 text-text">
        {children}
        {detail ? <span className="block text-text-muted">{detail}</span> : null}
      </span>
    </li>
  )
}
