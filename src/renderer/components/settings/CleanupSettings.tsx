import React from 'react'
import {
  useSettingsStore,
  type MergedCleanupAction,
  type MergedCleanupDelay,
} from '../../stores/settingsStore'
import { Card, PageHeader, Select, SettingRow } from '../ui'

const DELAYS: { value: MergedCleanupDelay; label: string }[] = [
  { value: 0, label: 'Immediately' },
  { value: 15, label: 'After 15 minutes' },
  { value: 30, label: 'After 30 minutes' },
  { value: 60, label: 'After 1 hour' },
  { value: 120, label: 'After 2 hours' },
]

export function CleanupSettings() {
  const action = useSettingsStore((s) => s.mergedCleanupAction)
  const setAction = useSettingsStore((s) => s.setMergedCleanupAction)
  const delay = useSettingsStore((s) => s.mergedCleanupDelay)
  const setDelay = useSettingsStore((s) => s.setMergedCleanupDelay)
  return (
    <>
      <PageHeader
        title="Cleanup after merge"
        description="What happens to a session once its pull request is merged."
      />
      <Card>
        <SettingRow label="Cleanup action">
          <Select
            aria-label="Cleanup action"
            className="w-44"
            value={action}
            onChange={(e) => setAction(e.target.value as MergedCleanupAction)}
          >
            <option value="nothing">Do nothing</option>
            <option value="closeTerminals">Close terminals</option>
            <option value="deleteSession">Delete session</option>
          </Select>
        </SettingRow>
        {action !== 'nothing' ? (
          <SettingRow label="Cleanup delay" description="How long to wait after the merge.">
            <Select
              aria-label="Cleanup delay"
              className="w-44"
              value={delay}
              onChange={(e) => setDelay(Number(e.target.value) as MergedCleanupDelay)}
            >
              {DELAYS.map((d) => (
                <option key={d.value} value={d.value}>
                  {d.label}
                </option>
              ))}
            </Select>
          </SettingRow>
        ) : null}
      </Card>
    </>
  )
}
