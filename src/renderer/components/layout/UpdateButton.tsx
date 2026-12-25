import React, { useEffect } from 'react'
import { useUpdateStore } from '../../stores/updateStore'
import { useToastStore } from '../../stores/toastStore'
import { Button } from '../ui'
import { DownloadIcon, ErrorIcon } from '../ui/icons'

/** Appears in the title bar when a new version can be built, while it builds, and if that fails. */
export function UpdateButton() {
  const { status, log, setStatus, appendLog, reset } = useUpdateStore()

  useEffect(() => {
    const removeStatus = window.api.update.onStatus(setStatus)
    const removeLog = window.api.update.onLog(appendLog)
    return () => {
      removeStatus()
      removeLog()
    }
  }, [setStatus, appendLog])

  if (status.state === 'idle') return null

  if (status.state === 'error') {
    const explain = () => {
      useToastStore.getState().addToast('error', `Update failed: ${status.error ?? 'unknown error'}`)
      reset()
    }
    return (
      <Button variant="secondary" size="sm" icon={ErrorIcon} title={status.error} className="text-danger" onClick={explain}>
        Update failed
      </Button>
    )
  }

  const updating = status.state === 'updating'
  const label = updating ? (log.at(-1) ?? 'Updating...') : 'Update available'
  const commits = status.commitCount ?? 0
  return (
    <Button
      variant="secondary"
      size="sm"
      icon={DownloadIcon}
      loading={updating}
      title={updating || !commits ? label : `${commits} new ${commits === 1 ? 'commit' : 'commits'}. Click to rebuild and relaunch.`}
      className="max-w-60"
      onClick={async () => {
        const builtCommit = await window.api.update.apply()
        setStatus({ state: 'updating', builtCommit })
      }}
    >
      <span className="truncate">{label}</span>
    </Button>
  )
}
