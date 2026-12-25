import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * Holds the line on DESIGN.md. Each rule is a pattern that must not appear in
 * a component; `allow` names the few files with a reason to. When one fails,
 * use the primitive or token named in the message rather than widening `allow`.
 */

const ROOT = join(__dirname, '../..')
const DIRS = ['src/renderer/App.tsx', 'src/renderer/components', 'remote/receiver/src']

interface Rule {
  name: string
  use: string
  pattern: RegExp
  /** Path prefixes, relative to the repo root. */
  allow?: string[]
}

const UI = 'src/renderer/components/ui/'

const RULES: Rule[] = [
  {
    name: 'no arbitrary font sizes',
    use: 'text-2xs / xs / sm / base / lg',
    pattern: /text-\[\d|fontSize:/,
    allow: [UI + 'Avatar.tsx'],
  },
  {
    name: 'no static spacing in style={{}}',
    use: 'Tailwind spacing utilities',
    pattern: /\b(padding|margin|gap|paddingTop|paddingBottom|paddingLeft|paddingRight|marginTop|marginBottom|marginLeft|marginRight): *(['"]?-?\d)/,
  },
  {
    name: 'no raw buttons',
    use: 'Button, IconButton, Tab, MenuList (or ListItem for rows)',
    pattern: /<button\b/,
    allow: [UI],
  },
  {
    name: 'no raw form controls',
    use: 'TextInput, TextArea, Select, NumberInput, SearchInput, Checkbox, Switch',
    pattern: /<(input|select|textarea)\b/,
    allow: [UI],
  },
  {
    name: 'no pasted SVG icons',
    use: 'an icon from components/ui/icons',
    pattern: /<svg\b/,
    allow: [UI],
  },
  {
    name: 'no direct lucide imports',
    use: 'components/ui/icons',
    pattern: /from 'lucide-react'/,
    allow: [UI + 'icons.tsx'],
  },
  {
    name: 'no hard-coded colours',
    use: 'theme tokens',
    pattern: /['"\s:(]#[0-9a-fA-F]{3}(?:[0-9a-fA-F]{3})?\b|rgba?\(/,
  },
  {
    name: 'no opacity variants of semantic colours',
    use: '-subtle for fills, -border for outlines',
    pattern: /\b(bg|border)-(accent|success|warning|danger|merged)\/\d/,
  },
  {
    name: 'no important utilities',
    use: 'the utility on its own; nothing overrides it any more',
    pattern: /(?<=[\s"'`])[a-z][a-z0-9:.[\]-]*-[a-z0-9.\]]+!(?=[\s"'`])/,
  },
  {
    name: 'no hand-rolled focus rings',
    use: 'focus-ring or focus-ring-inset',
    pattern: /focus-visible:ring/,
  },
  {
    name: 'no uppercase labels',
    use: 'SectionLabel or PanelHeader',
    pattern: /["'\s]uppercase["'\s]/,
  },
]

function sources(path: string): string[] {
  if (path.endsWith('.tsx')) return [path]
  return readdirSync(path, { withFileTypes: true }).flatMap((entry) => {
    const full = join(path, entry.name)
    if (entry.isDirectory()) return entry.name === '__fixtures__' ? [] : sources(full)
    return entry.name.endsWith('.tsx') && !entry.name.endsWith('.stories.tsx') ? [full] : []
  })
}

const FILES = DIRS.flatMap((dir) => sources(join(ROOT, dir))).map((full) => ({
  path: relative(ROOT, full),
  lines: readFileSync(full, 'utf-8').split('\n'),
}))

const isComment = (line: string) => /^\s*(\/\/|\*|\/\*|\{\/\*)/.test(line)

describe('design system', () => {
  it.each(RULES)('$name', ({ pattern, use, allow = [] }) => {
    const found = FILES.filter(({ path }) => !allow.some((prefix) => path.startsWith(prefix))).flatMap(
      ({ path, lines }) =>
        lines.flatMap((line, i) =>
          pattern.test(line) && !isComment(line) ? [`${path}:${i + 1}  ${line.trim().slice(0, 100)}`] : []
        )
    )
    expect(found, `Use ${use}. See DESIGN.md.`).toEqual([])
  })
})
