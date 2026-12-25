import React from 'react'
import { useSettingsStore } from '../../stores/settingsStore'
import { Card, PageHeader, SettingRow, ToggleGroup } from '../ui'

export function CloudSettings() {
  return (
    <>
      <PageHeader
        title="Cloud sessions"
        description="How sessions running in Claude Code on the web are shown in the app."
      />
      <CloudViewSetting />
    </>
  )
}

/** What a cloud session's Agent tab starts on. Its toolbar can switch for the moment. */
export function CloudViewSetting() {
  const mode = useSettingsStore((s) => s.cloudViewMode)
  const setMode = useSettingsStore((s) => s.setCloudViewMode)
  return (
    <Card data-testid="cloud-view-setting">
      <SettingRow
        label="Cloud session view"
        description={
          mode === 'native'
            ? "The same Agent view as a local session, read with your claude.ai sign-in. If it can't read a session, or you need to sign in, the app switches to the claude.ai page."
            : "The session's page from claude.ai, embedded in the Agent tab."
        }
      >
        <ToggleGroup
          label="Cloud session view"
          options={[
            { value: 'native', label: 'Native' },
            { value: 'web', label: 'claude.ai page' },
          ]}
          value={mode}
          onChange={setMode}
        />
      </SettingRow>
    </Card>
  )
}
