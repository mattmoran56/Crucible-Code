import React from 'react'
import {
  USAGE_RESET_DELAY_MAX,
  USAGE_RESET_DELAY_MIN,
  useSettingsStore,
} from '../../stores/settingsStore'
import { Card, NumberInput, PageHeader, SettingRow, Switch } from '../ui'

export function UsageSettings() {
  const autoQueueContinue = useSettingsStore((s) => s.autoQueueContinue)
  const setAutoQueueContinue = useSettingsStore((s) => s.setAutoQueueContinue)
  const delay = useSettingsStore((s) => s.usageResetDelayMinutes)
  const setDelay = useSettingsStore((s) => s.setUsageResetDelayMinutes)
  return (
    <>
      <PageHeader
        title="Usage & limits"
        description="What happens when a session reaches its 5-hour usage limit."
      />
      <Card>
        <SettingRow
          label="Continue automatically"
          description={
            autoQueueContinue
              ? 'The session is told to continue once the limit resets.'
              : 'You are asked whether to queue a follow-up for when the limit resets.'
          }
        >
          <Switch label="Continue automatically" checked={autoQueueContinue} onChange={setAutoQueueContinue} />
        </SettingRow>
        <SettingRow
          label="Reset delay"
          description="Queued follow-ups wait this long after the reset, in case the limit clears late."
        >
          <span className="flex items-center gap-2 text-sm text-text-muted">
            <NumberInput
              aria-label="Reset delay in minutes"
              min={USAGE_RESET_DELAY_MIN}
              max={USAGE_RESET_DELAY_MAX}
              value={delay}
              onChange={setDelay}
            />
            minutes
          </span>
        </SettingRow>
      </Card>
    </>
  )
}
