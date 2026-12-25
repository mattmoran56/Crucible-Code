import React, { useEffect, useRef, useState } from 'react'
import { cn } from '../../lib/cn'
import {
  getTabBaseType,
  getTabLabel,
  isDynamicTab,
  type WorkspaceTab as TabId,
} from '../../stores/workspaceLayoutStore'
import { CountBadge, StatusDot, Tab, Tooltip } from '../ui'
import {
  AgentIcon,
  CheckIcon,
  CodeIcon,
  PullRequestIcon,
  ReviewIcon,
  ReviewLoopIcon,
  TerminalIcon,
  WorktreeIcon,
  type IconComponent,
} from '../ui/icons'
import { TabClose, closeOnDelete } from './TabClose'

const ICONS: Record<string, IconComponent> = {
  agent: AgentIcon,
  'visual-agent': AgentIcon,
  git: WorktreeIcon,
  pr: PullRequestIcon,
  review: ReviewIcon,
  'review-loop': ReviewLoopIcon,
  code: CodeIcon,
  terminal: TerminalIcon,
}

/** What a tab being dragged between columns carries. */
export interface DragData {
  tab: TabId
  sourceColumnId: string
}

export const DRAG_MIME = 'application/x-workspace-tab'

export interface WorkspaceTabProps {
  tab: TabId
  columnId: string
  active: boolean
  disabled?: boolean
  /** Why it is disabled. */
  disabledTooltip?: string
  badge?: number
  status?: 'attention' | 'completed'
  onSelect: () => void
  onClose: () => void
}

/**
 * One tab of a workspace column. When the row is tight its label goes (first
 * on the other tabs, then on the active one too) and the tooltip says it.
 */
export function WorkspaceTab({
  tab,
  columnId,
  active,
  disabled = false,
  disabledTooltip,
  badge = 0,
  status,
  onSelect,
  onClose,
}: WorkspaceTabProps) {
  const name = getTabLabel(tab)
  const label = useRef<HTMLSpanElement>(null)
  const [labelHidden, setLabelHidden] = useState(false)
  const closable = isDynamicTab(tab)
  useEffect(() => {
    if (active) label.current?.parentElement?.scrollIntoView?.({ inline: 'nearest', block: 'nearest' })
  }, [active])
  const changed = `${badge} changed ${badge === 1 ? 'file' : 'files'}`
  const spoken = [
    name,
    badge > 0 && changed,
    status === 'attention' && 'waiting for you',
    status === 'completed' && 'finished',
  ]

  return (
    <Tooltip content={disabled ? disabledTooltip : labelHidden ? name : null} className="shrink-0">
      <Tab
        active={active}
        icon={ICONS[getTabBaseType(tab)] ?? TerminalIcon}
        data-tab={tab}
        aria-label={spoken.filter(Boolean).join(', ')}
        aria-disabled={disabled || undefined}
        draggable={!disabled}
        onMouseEnter={() => setLabelHidden(label.current ? getComputedStyle(label.current).display === 'none' : false)}
        onDragStart={(e) => {
          const data: DragData = { tab, sourceColumnId: columnId }
          e.dataTransfer.setData(DRAG_MIME, JSON.stringify(data))
          e.dataTransfer.effectAllowed = 'move'
        }}
        onClick={disabled ? undefined : onSelect}
        onKeyDown={closable ? closeOnDelete(onClose) : undefined}
        className={cn('px-2.5', disabled && 'cursor-not-allowed opacity-50 enabled:hover:text-text-muted')}
        trailing={
          <>
            <CountBadge count={badge} label={changed} />
            {status === 'attention' ? <StatusDot tone="warning" label="Agent waiting for attention" /> : null}
            {status === 'completed' ? (
              <CheckIcon size={12} aria-label="Agent finished" className="text-success" />
            ) : null}
            {closable ? (
              <TabClose
                label={name}
                onClose={onClose}
                className={cn(!active && 'group-data-[fit~=tabs]/fit:not-group-hover:hidden')}
              />
            ) : null}
          </>
        }
      >
        <span
          ref={label}
          className={
            active ? 'group-data-[fit~=active]/fit:hidden' : 'group-data-[fit~=tabs]/fit:hidden'
          }
        >
          {name}
        </span>
      </Tab>
    </Tooltip>
  )
}
