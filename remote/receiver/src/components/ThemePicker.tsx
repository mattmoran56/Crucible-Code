import { useEffect, useState } from 'react'

const THEMES = [
  { id: 'dark', label: 'Tokyo Night' },
  { id: 'ultra-dark', label: 'Ultra Dark' },
  { id: 'light', label: 'Light' },
  { id: 'soft-light', label: 'Soft Light' },
  { id: 'dark-hc', label: 'Tokyo Night High Contrast' },
  { id: 'ultra-dark-hc', label: 'Ultra Dark High Contrast' },
  { id: 'light-hc', label: 'Light High Contrast' },
  { id: 'soft-light-hc', label: 'Soft Light High Contrast' },
] as const

type ThemeId = (typeof THEMES)[number]['id']

const STORAGE_KEY = 'codecrucible-remote-theme'

function loadTheme(): ThemeId {
  const stored = localStorage.getItem(STORAGE_KEY)
  if (stored && THEMES.some((t) => t.id === stored)) return stored as ThemeId
  return 'dark'
}

export function applyStoredTheme(): void {
  document.documentElement.setAttribute('data-theme', loadTheme())
}

function useThemeState(): [ThemeId, (id: ThemeId) => void] {
  const [theme, setThemeState] = useState<ThemeId>(loadTheme())
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
    localStorage.setItem(STORAGE_KEY, theme)
  }, [theme])
  return [theme, setThemeState]
}

/**
 * Compact dropdown for the desktop top bar.
 */
export function ThemePicker() {
  const [theme, setTheme] = useThemeState()
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (!open) return
    const onClick = () => setOpen(false)
    const t = setTimeout(() => document.addEventListener('click', onClick), 0)
    return () => {
      clearTimeout(t)
      document.removeEventListener('click', onClick)
    }
  }, [open])

  const current = THEMES.find((t) => t.id === theme)

  return (
    <div className="relative">
      <button
        onClick={(e) => {
          e.stopPropagation()
          setOpen((v) => !v)
        }}
        title="Theme"
        className="text-sm text-text-muted hover:text-text flex items-center gap-1.5"
        style={{ padding: '4px 8px' }}
      >
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="10" />
          <path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20" />
          <path d="M2 12h20" />
        </svg>
        {current?.label}
      </button>
      {open && (
        <div
          className="absolute right-0 top-full mt-1 z-50 bg-bg-secondary border border-border rounded-sm shadow-popover min-w-[200px]"
          onClick={(e) => e.stopPropagation()}
        >
          {THEMES.map((t) => (
            <button
              key={t.id}
              onClick={() => {
                setTheme(t.id)
                setOpen(false)
              }}
              className={
                'block w-full text-left text-sm transition-colors ' +
                (t.id === theme ? 'text-accent bg-bg' : 'text-text hover:bg-bg-tertiary')
              }
              style={{ padding: '6px 10px' }}
            >
              {t.label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

/**
 * Chunky stacked radio list — used inside Settings on mobile. Each row is a
 * generous touch target.
 */
export function ThemeRadioList() {
  const [theme, setTheme] = useThemeState()
  return (
    <div role="radiogroup" aria-label="Theme">
      {THEMES.map((t) => {
        const isActive = t.id === theme
        return (
          <button
            key={t.id}
            role="radio"
            aria-checked={isActive}
            onClick={() => setTheme(t.id)}
            className={
              'flex items-center gap-3 w-full text-left transition-colors border-b border-border/40 last:border-b-0 ' +
              (isActive ? 'bg-bg' : 'hover:bg-bg-tertiary')
            }
            style={{ padding: '16px 20px' }}
          >
            <span
              className={
                'inline-flex items-center justify-center w-5 h-5 rounded-full border-2 shrink-0 ' +
                (isActive ? 'border-accent' : 'border-border')
              }
            >
              {isActive && <span className="w-2.5 h-2.5 rounded-full bg-accent" />}
            </span>
            <span className={'text-base ' + (isActive ? 'text-accent' : 'text-text')}>
              {t.label}
            </span>
          </button>
        )
      })}
    </div>
  )
}
