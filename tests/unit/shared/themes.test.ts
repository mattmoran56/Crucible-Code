import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { THEMES, type ThemeName } from '../../../src/shared/themes'

const EXPECTED_NAMES: ThemeName[] = [
  'dark', 'light', 'soft-light', 'ultra-dark',
  'dark-hc', 'light-hc', 'soft-light-hc', 'ultra-dark-hc',
]
const HIGH_CONTRAST_NAMES: ThemeName[] = ['dark-hc', 'light-hc', 'soft-light-hc', 'ultra-dark-hc']

describe('THEMES', () => {
  it('includes every expected theme exactly once', () => {
    const names = THEMES.map((t) => t.name).sort()
    expect(names).toEqual([...EXPECTED_NAMES].sort())
  })

  it.each(EXPECTED_NAMES)('theme %s defines all required color tokens', (name) => {
    const theme = THEMES.find((t) => t.name === name)!
    expect(theme).toBeDefined()
    for (const key of [
      'bg', 'bg-secondary', 'bg-tertiary', 'border',
      'text', 'text-muted',
      'accent', 'accent-hover',
      'success', 'danger', 'warning', 'merged',
    ] as const) {
      expect(theme.colors[key]).toMatch(/^#[0-9a-f]{3,8}$/i)
    }
  })

  it.each(EXPECTED_NAMES)('theme %s has a complete xterm palette', (name) => {
    const theme = THEMES.find((t) => t.name === name)!
    for (const key of [
      'background', 'foreground', 'cursor',
      'black', 'red', 'green', 'yellow',
      'blue', 'magenta', 'cyan', 'white',
    ] as const) {
      expect(theme.terminal[key]).toMatch(/^#[0-9a-f]{3,8}$/i)
    }
  })

  it('isDark matches claudeTheme', () => {
    for (const theme of THEMES) {
      expect(theme.claudeTheme).toBe(theme.isDark ? 'dark' : 'light')
    }
  })
})

const byName = (name: ThemeName) => THEMES.find((t) => t.name === name)!

function hexBrightness(hex: string): number {
  // Perceived brightness 0-255 from a #rrggbb value.
  const r = parseInt(hex.slice(1, 3), 16)
  const g = parseInt(hex.slice(3, 5), 16)
  const b = parseInt(hex.slice(5, 7), 16)
  return (r * 299 + g * 587 + b * 114) / 1000
}

describe('THEMES — ordering and labels', () => {
  it('lists every theme in declaration order (dark first = app default)', () => {
    expect(THEMES.map((t) => t.name)).toEqual(EXPECTED_NAMES)
  })

  it('uses the expected human labels', () => {
    expect(THEMES.map((t) => t.label)).toEqual([
      'Tokyo Night', 'Light', 'Soft Light', 'Ultra Dark',
      'Tokyo Night High Contrast', 'Light High Contrast',
      'Soft Light High Contrast', 'Ultra Dark High Contrast',
    ])
  })

  it('labels are unique and trimmed', () => {
    const labels = THEMES.map((t) => t.label)
    expect(new Set(labels).size).toBe(labels.length)
    for (const l of labels) expect(l).toBe(l.trim())
  })

  it('splits evenly into dark and light themes', () => {
    expect(THEMES.filter((t) => t.isDark).map((t) => t.name)).toEqual(['dark', 'ultra-dark', 'dark-hc', 'ultra-dark-hc'])
    expect(THEMES.filter((t) => !t.isDark).map((t) => t.name)).toEqual(['light', 'soft-light', 'light-hc', 'soft-light-hc'])
  })

  it('every high-contrast theme has a matching base theme with the same darkness', () => {
    for (const name of HIGH_CONTRAST_NAMES) {
      const base = byName(name.replace(/-hc$/, '') as ThemeName)
      expect(base).toBeDefined()
      expect(byName(name).isDark).toBe(base.isDark)
    }
  })

  it('claudeTheme only ever takes the two supported values', () => {
    for (const t of THEMES) {
      expect(['dark', 'light']).toContain(t.claudeTheme)
    }
  })
})

describe('THEMES — cross-field consistency', () => {
  it.each(EXPECTED_NAMES)('%s: terminal background equals UI bg', (name) => {
    const t = byName(name)
    expect(t.terminal.background).toBe(t.colors.bg)
  })

  it.each(EXPECTED_NAMES)('%s: terminal foreground equals UI text color', (name) => {
    const t = byName(name)
    expect(t.terminal.foreground).toBe(t.colors.text)
  })

  it.each(EXPECTED_NAMES)('%s: accent and accent-hover are distinct', (name) => {
    const t = byName(name)
    expect(t.colors.accent).not.toBe(t.colors['accent-hover'])
  })

  it.each(EXPECTED_NAMES)('%s: bg, bg-secondary and bg-tertiary are all distinct', (name) => {
    const t = byName(name)
    const bgs = [t.colors.bg, t.colors['bg-secondary'], t.colors['bg-tertiary']]
    expect(new Set(bgs).size).toBe(3)
  })

  it.each(EXPECTED_NAMES)('%s: selection background differs from terminal background', (name) => {
    const t = byName(name)
    expect(t.terminal.selectionBackground).not.toBe(t.terminal.background)
  })

  it.each(EXPECTED_NAMES)('%s: cursor color is either the accent or the text color', (name) => {
    const t = byName(name)
    expect([t.colors.accent, t.colors.text]).toContain(t.terminal.cursor)
  })

  it('background colors are unique across themes', () => {
    const bgs = THEMES.map((t) => t.colors.bg)
    expect(new Set(bgs).size).toBe(THEMES.length)
  })
})

describe('THEMES — color formats and contrast', () => {
  it('all UI colors are 6-digit lowercase hex', () => {
    for (const t of THEMES) {
      for (const value of Object.values(t.colors)) {
        expect(value).toMatch(/^#[0-9a-f]{6}$/)
      }
    }
  })

  it('terminal colors are 6-digit hex except selectionBackground which may carry alpha', () => {
    for (const t of THEMES) {
      for (const [key, value] of Object.entries(t.terminal)) {
        if (key === 'selectionBackground') {
          expect(value).toMatch(/^#[0-9a-f]{6}([0-9a-f]{2})?$/)
        } else {
          expect(value).toMatch(/^#[0-9a-f]{6}$/)
        }
      }
    }
  })

  it.each(EXPECTED_NAMES)('%s: isDark agrees with the actual bg brightness', (name) => {
    const t = byName(name)
    const brightness = hexBrightness(t.colors.bg)
    if (t.isDark) {
      expect(brightness).toBeLessThan(128)
    } else {
      expect(brightness).toBeGreaterThanOrEqual(128)
    }
  })

  it.each(EXPECTED_NAMES)('%s: text contrasts against bg (brightness gap > 100)', (name) => {
    const t = byName(name)
    const gap = Math.abs(hexBrightness(t.colors.text) - hexBrightness(t.colors.bg))
    expect(gap).toBeGreaterThan(100)
  })

  it.each(EXPECTED_NAMES)('%s: muted text sits between bg and text brightness', (name) => {
    const t = byName(name)
    const bg = hexBrightness(t.colors.bg)
    const text = hexBrightness(t.colors.text)
    const muted = hexBrightness(t.colors['text-muted'])
    const [lo, hi] = bg < text ? [bg, text] : [text, bg]
    expect(muted).toBeGreaterThan(lo)
    expect(muted).toBeLessThan(hi)
  })
})

describe('THEMES — consumer lookup pattern', () => {
  // The app resolves themes with THEMES.find(...) ?? THEMES[0] / ?? 'dark'
  // (settingsStore.getClaudeTheme, useTerminal). These tests pin the
  // assumptions that fallback code relies on.
  it('find() on an unknown name yields undefined, so ?? fallbacks engage', () => {
    expect(THEMES.find((t) => t.name === ('solarized' as ThemeName))).toBeUndefined()
  })

  it('THEMES[0] — the fallback theme — is Tokyo Night dark', () => {
    expect(THEMES[0].name).toBe('dark')
    expect(THEMES[0].isDark).toBe(true)
    expect(THEMES[0].claudeTheme).toBe('dark')
  })

  it('find() resolves every declared ThemeName', () => {
    for (const name of EXPECTED_NAMES) {
      expect(THEMES.find((t) => t.name === name)).toBeDefined()
    }
  })

  it('lookup is case-sensitive ("Dark" does not resolve)', () => {
    expect(THEMES.find((t) => (t.name as string) === 'Dark')).toBeUndefined()
  })
})

// WCAG 2.x relative luminance / contrast ratio (https://www.w3.org/TR/WCAG22/#dfn-contrast-ratio).
function relativeLuminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [relativeLuminance(a), relativeLuminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

describe('contrastRatio helper', () => {
  it('matches the WCAG reference values', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 5)
    expect(contrastRatio('#ffffff', '#ffffff')).toBeCloseTo(1, 5)
    expect(contrastRatio('#767676', '#ffffff')).toBeCloseTo(4.54, 2)
  })
})

const TEXT_TOKENS = [
  'text', 'text-muted', 'accent', 'accent-hover', 'success', 'danger', 'warning', 'merged',
] as const
const backgrounds = (name: ThemeName) => {
  const c = byName(name).colors
  return [c.bg, c['bg-secondary'], c['bg-tertiary']]
}

describe('Base themes — WCAG 2.2 AA', () => {
  it.each(EXPECTED_NAMES)('%s: every text-bearing UI token is >= 4.5:1 on every bg layer', (name) => {
    const { colors } = byName(name)
    for (const token of TEXT_TOKENS) {
      for (const bg of backgrounds(name)) {
        expect(contrastRatio(colors[token], bg), `${token} on ${bg}`).toBeGreaterThanOrEqual(4.5)
      }
    }
  })
})

describe('High-contrast themes — WCAG 2.2 AAA', () => {
  // 1.4.6 Contrast (Enhanced): 7:1 for text. 1.4.11 Non-text Contrast: 3:1 for borders.
  const AAA_TEXT = 7
  const NON_TEXT = 3
  it.each(HIGH_CONTRAST_NAMES)('%s: every text-bearing UI token is >= 7:1 on every bg layer', (name) => {
    const t = byName(name)
    for (const token of TEXT_TOKENS) {
      for (const bg of backgrounds(name)) {
        expect(contrastRatio(t.colors[token], bg), `${token} on ${bg}`).toBeGreaterThanOrEqual(AAA_TEXT)
      }
    }
  })

  it.each(HIGH_CONTRAST_NAMES)('%s: borders meet the 3:1 non-text ratio on every bg layer', (name) => {
    const t = byName(name)
    for (const bg of backgrounds(name)) {
      expect(contrastRatio(t.colors.border, bg)).toBeGreaterThanOrEqual(NON_TEXT)
    }
  })

  it.each(HIGH_CONTRAST_NAMES)('%s: every ANSI text colour is >= 7:1 on every bg layer', (name) => {
    const t = byName(name)
    const keys = ['foreground', 'red', 'green', 'yellow', 'blue', 'magenta', 'cyan'] as const
    // `black` is a background-role colour in dark themes and `white` is in
    // light ones under most palettes, but here the light themes use both as text.
    const extra = t.isDark ? (['white'] as const) : (['black', 'white'] as const)
    for (const key of [...keys, ...extra]) {
      for (const bg of backgrounds(name)) {
        expect(contrastRatio(t.terminal[key], bg), `${key} on ${bg}`).toBeGreaterThanOrEqual(AAA_TEXT)
      }
    }
  })

  it.each(HIGH_CONTRAST_NAMES)('%s: dark-theme ANSI black still carries foreground text at 7:1', (name) => {
    const t = byName(name)
    if (!t.isDark) return
    expect(contrastRatio(t.terminal.foreground, t.terminal.black)).toBeGreaterThanOrEqual(AAA_TEXT)
  })

  it.each(HIGH_CONTRAST_NAMES)('%s: selected terminal text stays >= 7:1', (name) => {
    const t = byName(name)
    expect(t.terminal.selectionBackground).toMatch(/^#[0-9a-f]{6}$/)
    expect(contrastRatio(t.terminal.foreground, t.terminal.selectionBackground)).toBeGreaterThanOrEqual(AAA_TEXT)
  })

  it.each(HIGH_CONTRAST_NAMES)('%s: is strictly higher contrast than its base theme', (name) => {
    const hc = byName(name)
    const base = byName(name.replace(/-hc$/, '') as ThemeName)
    expect(contrastRatio(hc.colors.text, hc.colors.bg)).toBeGreaterThan(contrastRatio(base.colors.text, base.colors.bg))
    expect(contrastRatio(hc.colors['text-muted'], hc.colors.bg))
      .toBeGreaterThan(contrastRatio(base.colors['text-muted'], base.colors.bg))
  })
})

function mix(over: string, under: string, share: number): string {
  return (
    '#' +
    [1, 3, 5]
      .map((i) => {
        const value = parseInt(over.slice(i, i + 2), 16) * share + parseInt(under.slice(i, i + 2), 16) * (1 - share)
        return Math.round(value).toString(16).padStart(2, '0')
      })
      .join('')
  )
}

describe('globals.css', () => {
  const css = readFileSync(join(__dirname, '../../../src/renderer/styles/globals.css'), 'utf-8')
  const block = (start: string) => {
    const at = css.indexOf(start)
    expect(at, start).toBeGreaterThan(-1)
    return css.slice(at, css.indexOf('\n}', at))
  }
  const colours = (text: string) =>
    Object.fromEntries([...text.matchAll(/--color-([\w-]+): (#[0-9a-f]{6});/g)].map((m) => [m[1], m[2]]))

  it.each(EXPECTED_NAMES)('%s: the stylesheet block and themes.ts agree', (name) => {
    const theme = byName(name)
    const text = block(`[data-theme="${name}"]`)
    expect(colours(text)).toEqual(theme.colors)
    expect(text).toContain(`color-scheme: ${theme.isDark ? 'dark' : 'light'};`)
  })

  // Badges, banners and selected rows put the tone and muted text on its -subtle fill.
  it.each(EXPECTED_NAMES)('%s: text stays readable on the subtle fills', (name) => {
    const { colors } = byName(name)
    const highContrast = HIGH_CONTRAST_NAMES.includes(name)
    const text = block(highContrast ? '[data-theme$="-hc"]' : '@theme {')
    const surfaces = highContrast ? [colors.bg] : [colors.bg, colors['bg-secondary']]
    for (const tone of ['accent', 'success', 'warning', 'danger', 'merged'] as const) {
      const share = new RegExp(`--color-${tone}-subtle: color-mix\\(in srgb, var\\(--color-${tone}\\) (\\d+)%`).exec(text)
      expect(share, tone).not.toBeNull()
      for (const surface of surfaces) {
        const fill = mix(colors[tone], surface, Number(share![1]) / 100)
        for (const token of [tone, 'text-muted', 'text'] as const) {
          expect(contrastRatio(colors[token], fill), `${token} on ${tone}-subtle`).toBeGreaterThanOrEqual(
            highContrast ? 7 : 4.5
          )
        }
      }
    }
  })

  it('has no theme that themes.ts lacks', () => {
    const names = [...css.matchAll(/\[data-theme="([\w-]+)"\]/g)].map((m) => m[1])
    expect(names.sort()).toEqual([...EXPECTED_NAMES].sort())
  })

  it('falls back to the default theme', () => {
    const { black: _black, white: _white, ...rest } = colours(block('@theme {'))
    expect(rest).toEqual(THEMES[0].colors)
  })
})
