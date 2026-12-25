import { useEffect, useState } from 'react'
import { Banner, Card, PageHeader, SectionLabel, SettingRow, Switch } from '@renderer/components/ui'
import { api, wsClient } from '../api/wsClient'
import { ThemePicker } from './ThemePicker'

interface NotionConfig {
  enabled?: boolean
  [key: string]: unknown
}

export function SettingsPanel({ projectId }: { projectId: string }) {
  const [notion, setNotion] = useState<NotionConfig | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [safetyNumber, setSafetyNumber] = useState<string | null>(null)

  useEffect(() => {
    setNotion(null)
    api.notion
      .loadConfig(projectId)
      .then((config) => setNotion((config as NotionConfig | null) ?? { enabled: false }))
      .catch((e) => setError(e instanceof Error ? e.message : String(e)))
  }, [projectId])

  useEffect(() => wsClient.onSafetyNumber(setSafetyNumber), [])

  const setNotionEnabled = async (enabled: boolean) => {
    const before = notion
    const next = { ...notion, enabled }
    setNotion(next)
    setError(null)
    try {
      await api.notion.saveConfig(projectId, next)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
      setNotion(before)
    }
  }

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-2xl p-4 md:p-6">
        {/* On a phone the app's header already says it. */}
        <div className="hidden md:block">
          <PageHeader title="Settings" />
        </div>
        {error ? (
          <Banner tone="danger" role="alert" className="mb-4">
            {error}
          </Banner>
        ) : null}

        <SectionLabel className="mb-2">This browser</SectionLabel>
        <Card className="mb-6">
          <SettingRow label="Theme" description="Your desktop keeps its own">
            <ThemePicker />
          </SettingRow>
          {safetyNumber ? (
            <SettingRow
              stacked
              label="Safety number"
              description="Your desktop must show the same one. If it doesn't, someone is in between: unpair."
            >
              <code className="font-mono text-lg tracking-wider text-text">{safetyNumber}</code>
            </SettingRow>
          ) : null}
        </Card>

        <SectionLabel className="mb-2">This project, on your desktop</SectionLabel>
        <Card>
          <SettingRow
            label="Pick up Notion tickets"
            description="Your desktop starts a session for each ticket that matches its Notion settings"
          >
            <Switch
              label="Pick up Notion tickets"
              checked={!!notion?.enabled}
              disabled={!notion}
              onChange={setNotionEnabled}
            />
          </SettingRow>
        </Card>
      </div>
    </div>
  )
}
