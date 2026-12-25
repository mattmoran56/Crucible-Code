import React from 'react'
import { IconButton, ToggleGroup } from '../../ui'
import { CollapseIcon, ExpandIcon } from '../../ui/icons'
import { DiffStat, FileName, FileStatusBadge } from '../../files'
import { useDiffModeStore, type DiffMode } from './diffMode'

const MODES = [
  { value: 'unified' as const, label: 'Unified' },
  { value: 'split' as const, label: 'Split' },
]

/** Unified or split, remembered for every diff in the app. */
export function DiffModeToggle({ fallback = 'unified' }: { fallback?: DiffMode }) {
  const mode = useDiffModeStore((s) => s.mode) ?? fallback
  const setMode = useDiffModeStore((s) => s.setMode)
  return <ToggleGroup label="Diff layout" options={MODES} value={mode} onChange={setMode} />
}

interface DiffHeaderProps {
  filePath: string
  status?: string
  additions?: number
  deletions?: number
  /** Drawn first: buttons to step between files. */
  leading?: React.ReactNode
  /** Omit when there are no hunks to fold. */
  hunks?: { collapsed: boolean; onToggle: () => void }
  children?: React.ReactNode
}

/** The one header above a file's diff. */
export function DiffHeader({
  filePath,
  status,
  additions = 0,
  deletions = 0,
  leading,
  hunks,
  children,
}: DiffHeaderProps) {
  const label = hunks?.collapsed ? 'Expand all hunks' : 'Collapse hunks'
  return (
    <div className="flex h-9 shrink-0 items-center gap-2 border-b border-border bg-bg-secondary px-3">
      {leading}
      {status ? <FileStatusBadge status={status} /> : null}
      <FileName path={filePath} className="text-sm" />
      <DiffStat additions={additions} deletions={deletions} />
      <div className="ml-auto flex shrink-0 items-center gap-1">
        {hunks ? (
          <IconButton label={label} onClick={hunks.onToggle}>
            {hunks.collapsed ? <ExpandIcon /> : <CollapseIcon />}
          </IconButton>
        ) : null}
        {children}
      </div>
    </div>
  )
}
