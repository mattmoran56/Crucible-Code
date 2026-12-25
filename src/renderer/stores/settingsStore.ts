import { create } from 'zustand'
import { THEMES, type ThemeName, type ClaudeTheme } from '../../shared/themes'
import { DEFAULT_CLOUD_VIEW_MODE, type CloudViewMode } from '../../shared/cloud-native'
import type { SettingsSection } from '../components/settings/sections'

export type { ThemeName, ClaudeTheme }

const STORAGE_KEY = 'codecrucible-settings'

export type MergedCleanupAction = 'nothing' | 'closeTerminals' | 'deleteSession'
export type MergedCleanupDelay = 0 | 15 | 30 | 60 | 120

interface PersistedSettings {
  theme: ThemeName
  matchSystem: boolean
  preferredLight: ThemeName
  preferredDark: ThemeName
  claudeTheme: ClaudeTheme
  mergedCleanupAction: MergedCleanupAction
  mergedCleanupDelay: MergedCleanupDelay
  autoQueueContinue: boolean
  usageResetDelayMinutes: number
  /** How a cloud session's Agent tab shows it: natively, or the embedded claude.ai page. */
  cloudViewMode: CloudViewMode
}

export const USAGE_RESET_DELAY_MIN = 0
export const USAGE_RESET_DELAY_MAX = 30

function getDefaultClaudeTheme(theme: ThemeName): ClaudeTheme {
  return THEMES.find((t) => t.name === theme)?.claudeTheme ?? 'dark'
}

function loadSettings(): PersistedSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) return JSON.parse(raw)
  } catch { /* ignore */ }
  return { theme: 'dark', matchSystem: false, preferredLight: 'light', preferredDark: 'dark', claudeTheme: 'dark', mergedCleanupAction: 'deleteSession', mergedCleanupDelay: 30, autoQueueContinue: false, usageResetDelayMinutes: 1, cloudViewMode: DEFAULT_CLOUD_VIEW_MODE }
}

function clampDelay(n: number): number {
  if (!Number.isFinite(n)) return 1
  return Math.max(USAGE_RESET_DELAY_MIN, Math.min(USAGE_RESET_DELAY_MAX, Math.round(n)))
}

function saveSettings(s: PersistedSettings) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(s))
}

function applyTheme(theme: ThemeName) {
  document.documentElement.setAttribute('data-theme', theme)
}

function getSystemTheme(preferredLight: ThemeName, preferredDark: ThemeName): ThemeName {
  return window.matchMedia('(prefers-color-scheme: dark)').matches
    ? preferredDark
    : preferredLight
}

interface SettingsState {
  isOpen: boolean
  /** The settings page last looked at. Kept until the app closes. */
  section: SettingsSection
  theme: ThemeName
  matchSystem: boolean
  preferredLight: ThemeName
  preferredDark: ThemeName
  claudeTheme: ClaudeTheme
  mergedCleanupAction: MergedCleanupAction
  mergedCleanupDelay: MergedCleanupDelay
  autoQueueContinue: boolean
  usageResetDelayMinutes: number
  cloudViewMode: CloudViewMode
  /** Opens at `section`, or where it was left. Safe as an onClick: an event is ignored. */
  openSettings: (section?: SettingsSection | object) => void
  closeSettings: () => void
  setSection: (section: SettingsSection) => void
  setTheme: (theme: ThemeName) => void
  setMatchSystem: (enabled: boolean) => void
  setPreferredLight: (theme: ThemeName) => void
  setPreferredDark: (theme: ThemeName) => void
  setClaudeTheme: (claudeTheme: ClaudeTheme) => void
  setMergedCleanupAction: (action: MergedCleanupAction) => void
  setMergedCleanupDelay: (delay: MergedCleanupDelay) => void
  setAutoQueueContinue: (enabled: boolean) => void
  setUsageResetDelayMinutes: (minutes: number) => void
  setCloudViewMode: (mode: CloudViewMode) => void
}

const initial = loadSettings()
const initialTheme = initial.matchSystem
  ? getSystemTheme(initial.preferredLight, initial.preferredDark)
  : initial.theme
applyTheme(initialTheme)

function persist(get: () => SettingsState, overrides: Partial<PersistedSettings> = {}) {
  const s = get()
  saveSettings({
    theme: s.theme,
    matchSystem: s.matchSystem,
    preferredLight: s.preferredLight,
    preferredDark: s.preferredDark,
    claudeTheme: s.claudeTheme,
    mergedCleanupAction: s.mergedCleanupAction,
    mergedCleanupDelay: s.mergedCleanupDelay,
    autoQueueContinue: s.autoQueueContinue,
    usageResetDelayMinutes: s.usageResetDelayMinutes,
    cloudViewMode: s.cloudViewMode,
    ...overrides,
  })
}

export const useSettingsStore = create<SettingsState>((set, get) => ({
  isOpen: false,
  section: 'appearance',
  theme: initialTheme,
  matchSystem: initial.matchSystem,
  preferredLight: initial.preferredLight,
  preferredDark: initial.preferredDark,
  claudeTheme: initial.claudeTheme ?? getDefaultClaudeTheme(initialTheme),
  mergedCleanupAction: initial.mergedCleanupAction ?? 'deleteSession',
  mergedCleanupDelay: initial.mergedCleanupDelay ?? 30,
  autoQueueContinue: initial.autoQueueContinue ?? false,
  usageResetDelayMinutes: clampDelay(initial.usageResetDelayMinutes ?? 1),
  cloudViewMode: initial.cloudViewMode === 'web' ? 'web' : DEFAULT_CLOUD_VIEW_MODE,
  openSettings: (section) =>
    set(typeof section === 'string' ? { isOpen: true, section } : { isOpen: true }),
  closeSettings: () => {
    // Fields save when they lose focus, which unmounting them doesn't trigger.
    if (get().isOpen) (document.activeElement as HTMLElement | null)?.blur?.()
    set({ isOpen: false })
  },
  setSection: (section) => set({ section }),
  setTheme: (theme) => {
    applyTheme(theme)
    const claudeTheme = getDefaultClaudeTheme(theme)
    set({ theme, matchSystem: false, claudeTheme })
    persist(get, { theme, matchSystem: false, claudeTheme })
  },
  setMatchSystem: (enabled) => {
    const s = get()
    if (enabled) {
      const resolved = getSystemTheme(s.preferredLight, s.preferredDark)
      applyTheme(resolved)
      const claudeTheme = getDefaultClaudeTheme(resolved)
      set({ matchSystem: true, theme: resolved, claudeTheme })
      persist(get, { theme: resolved, matchSystem: true, claudeTheme })
    } else {
      set({ matchSystem: false })
      persist(get, { matchSystem: false })
    }
  },
  setPreferredLight: (theme) => {
    const s = get()
    set({ preferredLight: theme })
    if (s.matchSystem) {
      const resolved = getSystemTheme(theme, s.preferredDark)
      applyTheme(resolved)
      const claudeTheme = getDefaultClaudeTheme(resolved)
      set({ theme: resolved, claudeTheme })
      persist(get, { theme: resolved, matchSystem: true, preferredLight: theme, claudeTheme })
    } else {
      persist(get, { preferredLight: theme })
    }
  },
  setPreferredDark: (theme) => {
    const s = get()
    set({ preferredDark: theme })
    if (s.matchSystem) {
      const resolved = getSystemTheme(s.preferredLight, theme)
      applyTheme(resolved)
      const claudeTheme = getDefaultClaudeTheme(resolved)
      set({ theme: resolved, claudeTheme })
      persist(get, { theme: resolved, matchSystem: true, preferredDark: theme, claudeTheme })
    } else {
      persist(get, { preferredDark: theme })
    }
  },
  setClaudeTheme: (claudeTheme) => {
    set({ claudeTheme })
    persist(get, { claudeTheme })
  },
  setMergedCleanupAction: (action) => {
    set({ mergedCleanupAction: action })
    persist(get, { mergedCleanupAction: action })
  },
  setMergedCleanupDelay: (delay) => {
    set({ mergedCleanupDelay: delay })
    persist(get, { mergedCleanupDelay: delay })
  },
  setAutoQueueContinue: (enabled) => {
    set({ autoQueueContinue: enabled })
    persist(get, { autoQueueContinue: enabled })
  },
  setUsageResetDelayMinutes: (minutes) => {
    const clamped = clampDelay(minutes)
    set({ usageResetDelayMinutes: clamped })
    persist(get, { usageResetDelayMinutes: clamped })
  },
  setCloudViewMode: (mode) => {
    set({ cloudViewMode: mode })
    persist(get, { cloudViewMode: mode })
  },
}))

// Listen for OS color scheme changes. The listener is installed once per
// module load; under Vite HMR a re-evaluation would otherwise stack a new
// listener on top of the surviving MediaQueryList — fire 2×, 3×, … on every
// system theme flip. The dispose hook is a no-op in production builds.
const mq = window.matchMedia('(prefers-color-scheme: dark)')
const onSystemThemeChange = (): void => {
  const s = useSettingsStore.getState()
  if (s.matchSystem) {
    const resolved = getSystemTheme(s.preferredLight, s.preferredDark)
    applyTheme(resolved)
    const claudeTheme = getDefaultClaudeTheme(resolved)
    useSettingsStore.setState({ theme: resolved, claudeTheme })
    saveSettings({ theme: resolved, matchSystem: true, preferredLight: s.preferredLight, preferredDark: s.preferredDark, claudeTheme, mergedCleanupAction: s.mergedCleanupAction, mergedCleanupDelay: s.mergedCleanupDelay, autoQueueContinue: s.autoQueueContinue, usageResetDelayMinutes: s.usageResetDelayMinutes, cloudViewMode: s.cloudViewMode })
  }
}
mq.addEventListener('change', onSystemThemeChange)
if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    mq.removeEventListener('change', onSystemThemeChange)
  })
}
