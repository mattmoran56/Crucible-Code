import React, { useEffect, useRef, useState } from 'react'
import { useProjectStore, selectTabProjects } from '../../stores/projectStore'
import { useNotificationStore } from '../../stores/notificationStore'
import { useSettingsStore } from '../../stores/settingsStore'
import { useRowFit, type FitStep } from '../../hooks/useRowFit'
import { cn } from '../../lib/cn'
import { CustomButtonBar } from '../buttons/CustomButtonBar'
import { Button, CountBadge, Dialog, IconButton, Tab, Tabs, useContextMenu, type ContextMenuItem } from '../ui'
import { PlusIcon, SettingsIcon } from '../ui/icons'
import { RemoteTogglePopover } from './RemoteTogglePopover'
import { TabClose, closeOnDelete } from './TabClose'
import { UpdateButton } from './UpdateButton'
import { useProjectTabDrag } from './useProjectTabDrag'
import type { Project, WindowSummary } from '../../../shared/types'

/** Tabs shrink first; when they can't, the custom buttons make room. */
const FIT: readonly FitStep[] = ['labels', 'menu']

function windowLabel(w: WindowSummary, projects: Project[]): string {
  const names = w.projectIds
    .map((id) => projects.find((p) => p.id === id)?.name)
    .filter(Boolean) as string[]
  if (names.length === 0) return 'Empty window'
  return names.length <= 3 ? names.join(', ') : `${names.slice(0, 3).join(', ')} +${names.length - 3}`
}

/** The other windows, or none when that can't be told. */
async function otherWindows(): Promise<WindowSummary[]> {
  try {
    return (await window.api.windows.list()).filter((w) => !w.isCurrent)
  } catch {
    return []
  }
}

/** The title bar: a tab per project, then the app-wide buttons. */
export function ProjectTabs() {
  const {
    projects,
    activeProjectId,
    windowId,
    tabIds,
    setActiveProject,
    addProject,
    removeProject,
    reorderTabs,
    closeTab,
    setProjectHidden,
  } = useProjectStore()
  const { getNotificationCountForProject } = useNotificationStore()
  const { openSettings } = useSettingsStore()
  const { onContextMenu, menu } = useContextMenu()
  const [projectToClose, setProjectToClose] = useState<Project | null>(null)

  const tabs = selectTabProjects({ projects, windowId, tabIds })
  const multiWindow = !!windowId && !!window.api?.windows

  const bar = useRef<HTMLDivElement>(null)
  useRowFit(bar, FIT)
  const { order, onPointerDown, dragOffset, wasDragged } = useProjectTabDrag({
    bar,
    ids: tabs.map((p) => p.id),
    multiWindow,
    onActivate: setActiveProject,
    onReorder: (ids) => void reorderTabs(ids),
  })
  const shown = order.map((id) => tabs.find((p) => p.id === id)).filter((p): p is Project => !!p)

  useEffect(() => {
    bar.current
      ?.querySelector('[role="tab"][aria-selected="true"]')
      ?.scrollIntoView?.({ inline: 'nearest', block: 'nearest' })
  }, [activeProjectId, tabs.length])

  /** Close the tab here if another window still shows the project; otherwise offer to remove it. */
  const requestClose = async (project: Project) => {
    if (multiWindow && (await otherWindows()).some((w) => w.projectIds.includes(project.id))) closeTab(project.id)
    else setProjectToClose(project)
  }

  const openTabMenu = async (e: React.MouseEvent, project: Project) => {
    e.preventDefault()
    e.stopPropagation()
    const items: ContextMenuItem[] = []
    if (multiWindow) {
      const others = await otherWindows()
      items.push(
        {
          label: 'Move to new window',
          onClick: () => void window.api.windows.openProject(project.id, 'move'),
          disabled: tabs.length <= 1,
        },
        {
          label: 'Duplicate in new window',
          onClick: () => void window.api.windows.openProject(project.id, 'copy'),
          separatorAfter: others.length === 0,
        },
        ...others.map((w, i) => ({
          label: `Move to window: ${windowLabel(w, projects)}`,
          onClick: () => void window.api.windows.sendTab(project.id, w.windowId),
          separatorAfter: i === others.length - 1,
        }))
      )
      if (others.some((w) => w.projectIds.includes(project.id))) {
        items.push({ label: 'Close tab', onClick: () => closeTab(project.id) })
      }
    }
    items.push(
      { label: 'Hide project', onClick: () => void setProjectHidden(project.id, true) },
      { label: 'Remove project...', variant: 'danger', onClick: () => setProjectToClose(project) }
    )
    onContextMenu(e, items)
  }

  const settleClose = (action?: (id: string) => Promise<void>) => {
    if (projectToClose) void action?.(projectToClose.id)
    setProjectToClose(null)
  }

  return (
    <div
      ref={bar}
      className="titlebar-drag group/fit flex h-10 shrink-0 items-center overflow-hidden border-b border-border bg-bg-secondary"
    >
      {/* macOS traffic lights */}
      <div className="w-[78px] shrink-0" />

      <Tabs label="Projects" className="titlebar-no-drag h-full gap-px">
        {shown.map((project) => {
          const active = project.id === activeProjectId
          const offset = dragOffset(project.id)
          const close = () => void requestClose(project)
          const count = getNotificationCountForProject(project.id)
          return (
            <Tab
              key={project.id}
              active={active}
              title={project.repoPath}
              onPointerDown={(e) => onPointerDown(e, project.id)}
              onClick={() => {
                if (!wasDragged()) setActiveProject(project.id)
              }}
              onKeyDown={closeOnDelete(close)}
              onContextMenu={(e) => void openTabMenu(e, project)}
              className={cn(
                'w-44 min-w-24 shrink select-none gap-2 pr-2',
                active && 'bg-bg',
                offset != null && 'z-sticky cursor-grabbing rounded-md bg-bg-tertiary shadow-popover transition-none'
              )}
              style={offset != null ? { transform: `translateX(${offset}px)` } : undefined}
              trailing={
                <>
                  <CountBadge
                    count={count}
                    tone="warning"
                    label={`${count} waiting for you`}
                    className="ml-auto group-hover:hidden group-focus-visible:hidden"
                  />
                  <TabClose
                    label={project.name}
                    onClose={close}
                    // Takes no room until it shows: the name needs it.
                    className="ml-auto hidden opacity-100 group-hover:flex group-focus-visible:flex"
                  />
                </>
              }
            >
              <span className="min-w-0 truncate">{project.name}</span>
            </Tab>
          )
        })}
      </Tabs>

      <div className="titlebar-no-drag mx-1.5 flex shrink-0">
        <IconButton label="Add Project" onClick={() => void addProject()}>
          <PlusIcon />
        </IconButton>
      </div>

      {/* Always leaves some bar to drag the window by. */}
      <div className="min-w-6 flex-1" />

      <div className="titlebar-no-drag flex shrink-0 items-center gap-1 pr-1.5">
        <UpdateButton />
        <CustomButtonBar placement="project-tabs" />
        <RemoteTogglePopover />
        <IconButton label="Settings" size="md" onClick={openSettings}>
          <SettingsIcon size={16} />
        </IconButton>
      </div>

      {menu}

      <Dialog
        open={!!projectToClose}
        onClose={() => setProjectToClose(null)}
        title={`Remove ${projectToClose?.name ?? 'project'}?`}
        footer={
          <>
            <Button variant="ghost" onClick={() => settleClose()}>
              Cancel
            </Button>
            <Button variant="secondary" onClick={() => settleClose((id) => setProjectHidden(id, true))}>
              Hide project
            </Button>
            <Button variant="danger" onClick={() => settleClose(removeProject)}>
              Remove project
            </Button>
          </>
        }
      >
        <p>This takes it out of Crucible Code. The folder and its branches stay on disk.</p>
        <p className="mt-2 text-text-muted">
          Hiding it only closes the tab: its sessions and settings stay, and you can bring it back from Settings,
          under Projects.
        </p>
      </Dialog>
    </div>
  )
}
