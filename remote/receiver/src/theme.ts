import { THEMES, type ThemeDefinition } from '@shared/themes'

const STORAGE_KEY = 'codecrucible-remote-theme'

/** This browser's own theme, apart from the desktop's. */
export const currentTheme = (): ThemeDefinition =>
  THEMES.find((theme) => theme.name === localStorage.getItem(STORAGE_KEY)) ?? THEMES[0]

export const terminalLook = () => ({
  fontFamily: 'ui-monospace, Menlo, monospace',
  fontSize: 13,
  theme: currentTheme().terminal,
})

export function applyTheme(name: string): void {
  localStorage.setItem(STORAGE_KEY, name)
  applyStoredTheme()
}

export function applyStoredTheme(): void {
  const { name, colors } = currentTheme()
  document.documentElement.dataset.theme = name
  // The phone's status bar continues the header.
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', colors['bg-secondary'])
}
