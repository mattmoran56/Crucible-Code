import React, { useState } from 'react'
import { cn } from '../../lib/cn'
import { Button, Pressable, SearchInput, TextInput } from '../ui'
import {
  ArrowRightIcon,
  BellIcon,
  BranchIcon,
  BugIcon,
  CheckIcon,
  ClockIcon,
  CloseIcon,
  CloudIcon,
  CodeIcon,
  CopyIcon,
  DatabaseIcon,
  DownloadIcon,
  EyeIcon,
  FileTextIcon,
  HammerIcon,
  HeartIcon,
  PaperPlaneIcon,
  PlayIcon,
  RefreshIcon,
  RocketIcon,
  SearchIcon,
  SettingsIcon,
  SparkleIcon,
  StarIcon,
  StopIcon,
  TerminalIcon,
  TrashIcon,
  UploadIcon,
  WrenchIcon,
  ZapIcon,
  type IconComponent,
} from '../ui/icons'

/** Icons a custom button can use. The names are saved with the button: never rename or drop one. */
export const BUTTON_ICONS: Record<string, IconComponent> = {
  Play: PlayIcon,
  Square: StopIcon,
  Terminal: TerminalIcon,
  Zap: ZapIcon,
  Upload: UploadIcon,
  Download: DownloadIcon,
  RefreshCw: RefreshIcon,
  Wrench: WrenchIcon,
  Rocket: RocketIcon,
  Bug: BugIcon,
  GitBranch: BranchIcon,
  Send: PaperPlaneIcon,
  Settings: SettingsIcon,
  Check: CheckIcon,
  X: CloseIcon,
  Search: SearchIcon,
  Eye: EyeIcon,
  Trash: TrashIcon,
  Copy: CopyIcon,
  FileText: FileTextIcon,
  Code: CodeIcon,
  Database: DatabaseIcon,
  Cloud: CloudIcon,
  Star: StarIcon,
  Heart: HeartIcon,
  Bell: BellIcon,
  Clock: ClockIcon,
  ArrowRight: ArrowRightIcon,
  Hammer: HammerIcon,
  Sparkles: SparkleIcon,
}

export const ICON_NAMES = Object.keys(BUTTON_ICONS)

/** A saved icon: one of the names above, or an emoji. */
export function renderButtonIcon(icon: string | undefined, size = 16): React.ReactNode {
  const Icon = icon ? BUTTON_ICONS[icon] : PlayIcon
  if (Icon) return <Icon size={size} />
  return (
    <span
      className={cn('inline-flex shrink-0 items-center justify-center leading-none', size < 16 ? 'text-sm' : 'text-base')}
      style={{ width: size, height: size }}
    >
      {icon}
    </span>
  )
}

interface IconPickerProps {
  value: string | undefined
  onChange: (icon: string) => void
}

export function IconPicker({ value, onChange }: IconPickerProps) {
  const [search, setSearch] = useState('')
  const [emoji, setEmoji] = useState('')
  const names = ICON_NAMES.filter((n) => n.toLowerCase().includes(search.toLowerCase()))

  const submitEmoji = () => {
    if (!emoji.trim()) return
    onChange(emoji.trim())
    setEmoji('')
  }

  return (
    <div className="flex flex-col gap-2">
      <SearchInput
        placeholder="Search icons..."
        aria-label="Search icons"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
      {names.length > 0 ? (
        <div className="grid max-h-40 grid-cols-8 justify-items-center gap-1 overflow-y-auto">
          {names.map((name) => (
            <Pressable
              key={name}
              title={name}
              aria-label={name}
              aria-pressed={value === name}
              onClick={() => onChange(name)}
              className={cn(
                'flex size-7 items-center justify-center rounded-md',
                value === name ? 'bg-accent-subtle text-accent' : 'text-text-muted hover:bg-hover hover:text-text'
              )}
            >
              {renderButtonIcon(name, 14)}
            </Pressable>
          ))}
        </div>
      ) : (
        <p className="py-2 text-center text-xs text-text-muted">No icon called that. An emoji works too.</p>
      )}
      <div className="flex items-center gap-2">
        <TextInput
          placeholder="Or type emoji..."
          aria-label="Emoji"
          value={emoji}
          onChange={(e) => setEmoji(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter') return
            e.preventDefault()
            submitEmoji()
          }}
        />
        <Button variant="secondary" onClick={submitEmoji}>
          Use
        </Button>
      </div>
    </div>
  )
}
