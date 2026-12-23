import React from 'react'
import type { CloudViewMode } from '../../../shared/cloud-native'
import { useSettingsStore } from '../../stores/settingsStore'
import { ToggleGroup } from '../ui/ToggleGroup'

const VIEW_OPTIONS: { value: CloudViewMode; label: string }[] = [
  { value: 'native', label: 'Native' },
  { value: 'web', label: 'claude.ai page' },
]

/**
 * Settings → Cloud Sessions: how a cloud session's Agent tab shows it. Each
 * session's toolbar can switch for the moment; this is what they start on.
 */
export function CloudViewSetting() {
  const mode = useSettingsStore((s) => s.cloudViewMode)
  const setMode = useSettingsStore((s) => s.setCloudViewMode)
  return (
    <div className="border border-border rounded-md" style={{ padding: '12px 14px' }} data-testid="cloud-view-setting">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-text">Cloud session view</p>
          <p className="text-[11px] text-text-muted">
            {mode === 'native'
              ? 'Native: the same Agent view as a local session'
              : 'claude.ai page: the session page from claude.ai, embedded'}
          </p>
        </div>
        <ToggleGroup options={VIEW_OPTIONS} value={mode} onChange={setMode} className="shrink-0" />
      </div>
      <p className="text-[11px] text-text-muted" style={{ marginTop: 8 }}>
        The native view reads the session from claude.ai with your claude.ai sign-in (the one the embedded page uses).
        The claude.ai page is the fallback if the native view breaks; the app also switches to it on its own when it
        can&apos;t read a session or you need to sign in. Notifications come from the session either way.
      </p>
    </div>
  )
}
