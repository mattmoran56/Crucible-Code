import React, { useRef } from 'react'
import { cn } from '../../lib/cn'
import { useRowFit, type FitStep } from '../../hooks/useRowFit'
import {
  useWorkspaceLayoutStore,
  type DynamicTabType,
  type WorkspaceColumn as WorkspaceColumnType,
  type WorkspaceTab as TabId,
} from '../../stores/workspaceLayoutStore'
import { CustomButtonBar } from '../buttons/CustomButtonBar'
import { DropdownMenu, EmptyState, IconButton, Tabs } from '../ui'
import { AgentIcon, CloseIcon, PlusIcon, SplitIcon, TerminalIcon } from '../ui/icons'
import { DRAG_MIME, WorkspaceTab, type DragData } from './WorkspaceTab'

const FIT: readonly FitStep[] = ['labels', 'tabs', 'menu', 'active', 'split']

/** Where a dragged tab would land. */
export interface DropPoint {
  columnId: string
  index: number
}

interface ColumnPanelProps {
  column: WorkspaceColumnType
  canClose: boolean
  canSplit: boolean
  onSplit: () => void
  disabledTabs?: Set<TabId>
  disabledTooltip?: string
  dragOverInfo: DropPoint | null
  setDragOverInfo: (info: DropPoint | null) => void
  onAddDynamicTab: (columnId: string, type: DynamicTabType) => void
  onCloseDynamicTab: (tab: TabId) => void
  badge?: { tab: TabId; count: number }
  /** Per-tab status (attention/completed) for agent/review tabs. */
  tabStatus?: (tab: TabId) => 'attention' | 'completed' | undefined
  /** Called when the user opens a tab, to clear the status above. */
  onTabStatusClear?: (tab: TabId) => void
}

/** One column of the workspace: its tab row, and the slot its panels are portaled into. */
export function ColumnPanel({
  column,
  canClose,
  canSplit,
  onSplit,
  disabledTabs,
  disabledTooltip,
  dragOverInfo,
  setDragOverInfo,
  onAddDynamicTab,
  onCloseDynamicTab,
  badge,
  tabStatus,
  onTabStatusClear,
}: ColumnPanelProps) {
  const { setActiveTab, closeColumn, moveTab, reorderTab } = useWorkspaceLayoutStore()
  // The custom buttons act on the session, not on a column: shown once.
  const isFirst = useWorkspaceLayoutStore((s) => s.columns[0]?.id === column.id)
  const row = useRef<HTMLDivElement>(null)
  useRowFit(row, FIT)

  const isEmpty = column.tabs.length === 0
  const dropIndex = dragOverInfo?.columnId === column.id ? dragOverInfo.index : null

  /** The first tab whose middle is right of the pointer, or the end. */
  const indexAt = (clientX: number) => {
    const tabs = Array.from(row.current?.querySelectorAll('[data-tab]') ?? [])
    const at = tabs.findIndex((el) => {
      const { left, width } = el.getBoundingClientRect()
      return clientX < left + width / 2
    })
    return at === -1 ? column.tabs.length : at
  }

  /** Drop handlers for the tab row, and for the body while it is empty. */
  const dropZone = {
    onDragOver: (e: React.DragEvent) => {
      if (!e.dataTransfer.types.includes(DRAG_MIME)) return
      e.preventDefault()
      e.dataTransfer.dropEffect = 'move'
      setDragOverInfo({ columnId: column.id, index: indexAt(e.clientX) })
    },
    onDragLeave: (e: React.DragEvent) => {
      if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragOverInfo(null)
    },
    onDrop: (e: React.DragEvent) => {
      e.preventDefault()
      setDragOverInfo(null)
      const raw = e.dataTransfer.getData(DRAG_MIME)
      if (!raw) return
      const { tab, sourceColumnId }: DragData = JSON.parse(raw)
      const index = indexAt(e.clientX)
      if (sourceColumnId !== column.id) {
        moveTab(tab, sourceColumnId, column.id, index)
        return
      }
      // The tab leaves its place first, so everything after it is one to the left.
      const from = column.tabs.indexOf(tab)
      const to = index > from ? index - 1 : index
      if (from !== to) reorderTab(column.id, from, to)
    },
  }

  const marker = <div className="my-2 w-0.5 shrink-0 rounded-full bg-accent" />

  return (
    <div className="flex min-h-0 min-w-0 flex-col" style={{ flex: column.flex }} data-column-id={column.id}>
      <div
        ref={row}
        className={cn(
          'group/fit flex h-9 shrink-0 items-center gap-1 overflow-hidden border-b border-border bg-bg-secondary pr-1.5',
          dropIndex != null && 'bg-accent-subtle'
        )}
        {...dropZone}
      >
        {isEmpty ? null : (
          <Tabs label="Workspace tabs" className="h-full">
            {column.tabs.map((tab, i) => (
              <React.Fragment key={tab}>
                {dropIndex === i ? marker : null}
                <WorkspaceTab
                  tab={tab}
                  columnId={column.id}
                  active={tab === column.activeTab}
                  disabled={disabledTabs?.has(tab)}
                  disabledTooltip={disabledTooltip}
                  badge={badge?.tab === tab ? badge.count : undefined}
                  status={tabStatus?.(tab)}
                  onSelect={() => {
                    setActiveTab(column.id, tab)
                    onTabStatusClear?.(tab)
                  }}
                  onClose={() => onCloseDynamicTab(tab)}
                />
              </React.Fragment>
            ))}
            {dropIndex === column.tabs.length ? marker : null}
          </Tabs>
        )}
        <div className={cn('flex shrink-0', isEmpty && 'pl-1.5')}>
          <AddTabMenu columnId={column.id} onAdd={onAddDynamicTab} />
        </div>
        <div className="ml-auto flex shrink-0 items-center gap-0.5">
          {isFirst ? (
            <div className="mr-1 flex items-center border-r border-border pr-1 empty:hidden">
              <CustomButtonBar placement="session-toolbar" />
            </div>
          ) : null}
          <div className="flex group-data-[fit~=split]/fit:hidden">
            <IconButton label="Split editor" onClick={onSplit} disabled={!canSplit}>
              <SplitIcon />
            </IconButton>
          </div>
          {canClose ? (
            <IconButton label="Close split" onClick={() => closeColumn(column.id)}>
              <CloseIcon />
            </IconButton>
          ) : null}
        </div>
      </div>

      {isEmpty ? (
        <div
          data-column-content
          className={cn('relative flex min-h-0 flex-1 transition-colors', dropIndex != null && 'bg-accent-subtle')}
          {...dropZone}
        >
          <EmptyState
            icon={SplitIcon}
            title={dropIndex != null ? 'Drop the tab here' : 'Nothing in this split yet'}
            description="Drag a tab here, or add one with the + above."
          />
        </div>
      ) : (
        <div className="relative flex min-h-0 flex-1 flex-col" data-column-content />
      )}
    </div>
  )
}

export function AddTabMenu({
  columnId,
  onAdd,
}: {
  columnId: string
  onAdd: (columnId: string, type: DynamicTabType) => void
}) {
  return (
    <DropdownMenu
      align="start"
      items={[
        { label: 'New agent', icon: AgentIcon, onClick: () => onAdd(columnId, 'agent') },
        { label: 'New terminal', icon: TerminalIcon, onClick: () => onAdd(columnId, 'terminal') },
      ]}
    >
      <IconButton label="Add tab">
        <PlusIcon />
      </IconButton>
    </DropdownMenu>
  )
}
