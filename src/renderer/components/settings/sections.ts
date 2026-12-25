import {
  AgentIcon,
  ButtonsIcon,
  CloudIcon,
  FolderIcon,
  InfoIcon,
  MergeIcon,
  MicIcon,
  NotesIcon,
  PaletteIcon,
  PullRequestIcon,
  ReviewLoopIcon,
  SandboxIcon,
  TerminalIcon,
  UsageIcon,
  UserIcon,
  type IconComponent,
} from '../ui/icons'

export type SettingsSection =
  | 'appearance'
  | 'dictation'
  | 'buttons'
  | 'about'
  | 'accounts'
  | 'usage'
  | 'cloud'
  | 'cleanup'
  | 'projects'
  | 'session-defaults'
  | 'startup-prompts'
  | 'pr-list'
  | 'review-loop'
  | 'notion'
  | 'sandboxer'

export interface SectionInfo {
  id: SettingsSection
  /** The nav label and the page title. */
  label: string
  icon: IconComponent
  /** Names of the settings on the page, so the filter finds them. */
  settings: string[]
  /** Hidden until there is a project. */
  needsProject?: boolean
}

export interface SectionGroup {
  label: string
  /** The project picker applies to every item. */
  perProject?: boolean
  sections: SectionInfo[]
}

export const SECTION_GROUPS: SectionGroup[] = [
  {
    label: 'General',
    sections: [
      {
        id: 'appearance',
        label: 'Appearance',
        icon: PaletteIcon,
        settings: ['Match system', 'Theme', 'Claude Code theme'],
      },
      { id: 'dictation', label: 'Dictation', icon: MicIcon, settings: ['Smart dictation'] },
      { id: 'buttons', label: 'Custom buttons', icon: ButtonsIcon, settings: ['Add button', 'Add group'] },
      { id: 'about', label: 'About', icon: InfoIcon, settings: ['Version', 'Commit', 'Updates'] },
    ],
  },
  {
    label: 'Claude',
    sections: [
      { id: 'accounts', label: 'Accounts', icon: UserIcon, settings: ['Add account'] },
      {
        id: 'usage',
        label: 'Usage & limits',
        icon: UsageIcon,
        settings: ['Continue automatically', 'Reset delay'],
      },
      { id: 'cloud', label: 'Cloud sessions', icon: CloudIcon, settings: ['Cloud session view'] },
    ],
  },
  {
    label: 'Sessions',
    sections: [
      {
        id: 'cleanup',
        label: 'Cleanup after merge',
        icon: MergeIcon,
        settings: ['Cleanup action', 'Cleanup delay'],
      },
      {
        id: 'projects',
        label: 'Projects',
        icon: FolderIcon,
        settings: ['Show as a tab'],
        needsProject: true,
      },
    ],
  },
  {
    label: 'Project settings',
    perProject: true,
    sections: [
      {
        id: 'session-defaults',
        label: 'New session defaults',
        icon: AgentIcon,
        settings: ['Run in', 'Session type', 'Model effort', 'Claude account'],
        needsProject: true,
      },
      {
        id: 'startup-prompts',
        label: 'Startup prompts',
        icon: TerminalIcon,
        settings: ['Add prompt'],
        needsProject: true,
      },
      {
        id: 'pr-list',
        label: 'Pull request list',
        icon: PullRequestIcon,
        settings: ['Details shown', 'Labels to show'],
      },
      {
        id: 'review-loop',
        label: 'Review loop',
        icon: ReviewLoopIcon,
        settings: ['Show review loop', 'Variant', 'Run mode', 'Max iterations', 'Clean rounds to stop'],
      },
      {
        id: 'notion',
        label: 'Notion',
        icon: NotesIcon,
        settings: [
          'Pick up tasks from Notion',
          'API token',
          'Database',
          'Filters',
          'Startup prompt',
          'Branch name',
          'Property updates',
          'Append to the page',
        ],
        needsProject: true,
      },
      {
        id: 'sandboxer',
        label: 'Sandboxer',
        icon: SandboxIcon,
        settings: ['Run sessions in a sandbox', 'Config file'],
        needsProject: true,
      },
    ],
  },
]

export interface SectionMatch extends SectionInfo {
  /** Setting names that matched, when the label itself didn't. */
  matches: string[]
}

/** The groups to show in the nav: what applies, narrowed to what was typed. */
export function visibleGroups(
  query: string,
  hasProjects: boolean
): (Omit<SectionGroup, 'sections'> & { sections: SectionMatch[] })[] {
  const q = query.trim().toLowerCase()
  const has = (text: string) => text.toLowerCase().includes(q)
  return SECTION_GROUPS.map((group) => ({
    ...group,
    sections: group.sections.flatMap((section) => {
      if (section.needsProject && !hasProjects) return []
      if (!q || has(section.label)) return [{ ...section, matches: [] }]
      const matches = section.settings.filter(has)
      return matches.length > 0 ? [{ ...section, matches }] : []
    }),
  })).filter((group) => group.sections.length > 0)
}
