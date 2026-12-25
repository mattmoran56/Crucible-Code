import React from 'react'
import { THEMES, type ThemeDefinition, type ThemeName } from '../../../shared/themes'
import { useSettingsStore } from '../../stores/settingsStore'
import { Card, PageHeader, RadioCard, SettingRow, Switch, ToggleGroup } from '../ui'

const DARK_THEMES = THEMES.filter((t) => t.isDark)
const LIGHT_THEMES = THEMES.filter((t) => !t.isDark)

export function AppearanceSettings() {
  const {
    theme,
    setTheme,
    matchSystem,
    setMatchSystem,
    preferredLight,
    setPreferredLight,
    preferredDark,
    setPreferredDark,
    claudeTheme,
    setClaudeTheme,
  } = useSettingsStore()

  return (
    <>
      <PageHeader title="Appearance" description="Choose a theme for the interface." />
      <Card>
        <SettingRow label="Match system" description="Switch between a light and a dark theme with your computer.">
          <Switch label="Match system" checked={matchSystem} onChange={setMatchSystem} />
        </SettingRow>
        {matchSystem ? (
          <>
            <ThemeRow label="Light theme" themes={LIGHT_THEMES} value={preferredLight} onChange={setPreferredLight} />
            <ThemeRow label="Dark theme" themes={DARK_THEMES} value={preferredDark} onChange={setPreferredDark} />
          </>
        ) : (
          <ThemeRow label="Theme" themes={[...DARK_THEMES, ...LIGHT_THEMES]} value={theme} onChange={setTheme} />
        )}
        <SettingRow
          label="Claude Code theme"
          description="Colours Claude Code uses in terminals. Changing the theme above resets it to match."
        >
          <ToggleGroup
            label="Claude Code theme"
            options={[
              { value: 'light', label: 'Light' },
              { value: 'dark', label: 'Dark' },
            ]}
            value={claudeTheme}
            onChange={setClaudeTheme}
          />
        </SettingRow>
      </Card>
    </>
  )
}

function ThemeRow({
  label,
  themes,
  value,
  onChange,
}: {
  label: string
  themes: ThemeDefinition[]
  value: ThemeName
  onChange: (theme: ThemeName) => void
}) {
  return (
    <SettingRow label={label} stacked>
      <div role="radiogroup" aria-label={label} className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        {themes.map((t) => (
          <RadioCard
            key={t.name}
            label={t.label}
            checked={t.name === value}
            onSelect={() => onChange(t.name)}
            preview={<ThemePreview colors={t.colors} />}
          />
        ))}
      </div>
    </SettingRow>
  )
}

/** A thumbnail of the app in a theme's own colours. */
function ThemePreview({ colors }: { colors: ThemeDefinition['colors'] }) {
  return (
    <span
      aria-hidden="true"
      className="flex h-14 gap-1.5 border-b p-2"
      style={{ background: colors.bg, borderColor: colors.border }}
    >
      <span
        className="w-8 rounded-sm border"
        style={{ background: colors['bg-secondary'], borderColor: colors.border }}
      />
      <span className="flex flex-1 flex-col gap-1 py-0.5">
        <span className="h-1.5 w-3/4 rounded-sm" style={{ background: colors.text }} />
        <span className="h-1.5 w-1/2 rounded-sm" style={{ background: colors['text-muted'] }} />
        <span className="mt-auto flex gap-1">
          {(['accent', 'success', 'warning', 'danger'] as const).map((tone) => (
            <span key={tone} className="size-1.5 rounded-full" style={{ background: colors[tone] }} />
          ))}
        </span>
      </span>
    </span>
  )
}
