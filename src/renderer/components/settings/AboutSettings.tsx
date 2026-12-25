import React, { useEffect, useState } from 'react'
import { useUpdateStore } from '../../stores/updateStore'
import { Button, Card, PageHeader, SettingRow } from '../ui'
import { ExternalLinkIcon } from '../ui/icons'

const REPO_URL = 'https://github.com/mattmoran56/Crucible-Code'

/** Electron puts the app's own name and version in its user agent. */
const appVersion = () => /crucible[^/ ]*\/(\d[\w.-]*)/i.exec(navigator.userAgent)?.[1]

export function AboutSettings() {
  const { status, log, setStatus, reset } = useUpdateStore()
  const [builtCommit, setBuiltCommit] = useState<string | undefined>()
  const version = appVersion()

  useEffect(() => {
    window.api.update.getBuiltCommit().then(setBuiltCommit, () => setBuiltCommit(undefined))
  }, [])
  const commit = status.builtCommit ?? builtCommit

  const update = async () => {
    const built = await window.api.update.apply()
    setStatus({ state: 'updating', builtCommit: built })
  }

  const openLink = (path: string) => void window.api.prDesk.openExternal(REPO_URL + path)

  return (
    <>
      <PageHeader title="About" />
      <Card>
        {version ? (
          <SettingRow label="Version">
            <span className="text-sm tabular-nums text-text-muted">{version}</span>
          </SettingRow>
        ) : null}
        {commit ? (
          <SettingRow label="Commit" description="What this copy of the app was built from.">
            <span className="select-text font-mono text-sm text-text-muted" title={commit}>
              {commit.slice(0, 7)}
            </span>
          </SettingRow>
        ) : null}
        <SettingRow label="Updates" description={<UpdateText status={status} lastLine={log.at(-1)} />}>
          {status.state === 'available' ? <Button onClick={() => void update()}>Update and restart</Button> : null}
          {status.state === 'updating' ? <Button loading>Updating</Button> : null}
          {status.state === 'error' ? (
            <Button variant="secondary" onClick={reset}>
              Dismiss
            </Button>
          ) : null}
        </SettingRow>
        <SettingRow label="Source code" description="Releases, issues and documentation are on GitHub.">
          <span className="flex gap-2">
            <Button variant="secondary" icon={ExternalLinkIcon} onClick={() => openLink('')}>
              Repository
            </Button>
            <Button variant="secondary" icon={ExternalLinkIcon} onClick={() => openLink('/issues/new')}>
              Report an issue
            </Button>
          </span>
        </SettingRow>
      </Card>
    </>
  )
}

function UpdateText({
  status,
  lastLine,
}: {
  status: ReturnType<typeof useUpdateStore.getState>['status']
  lastLine?: string
}) {
  if (status.state === 'available') {
    const n = status.commitCount ?? 0
    return <>{n === 1 ? '1 new commit' : `${n} new commits`} on main.</>
  }
  if (status.state === 'updating') return <span className="block truncate">{lastLine ?? 'Starting'}</span>
  if (status.state === 'error') return <span className="text-danger">Update failed. {status.error}</span>
  return <>No update available.</>
}
