import { IconButton, Pressable, SectionLabel } from '@renderer/components/ui'
import { MenuIcon } from '@renderer/components/ui/icons'
import { useLayer } from '@renderer/components/ui/layers'
import { useFocusTrap } from '@renderer/hooks/useFocusTrap'
import { cn } from '@renderer/lib/cn'
import { useGlobalStatus, type SessionStatus } from '../api/sessionStatus'
import type { Project } from '../types'
import { SessionList, SettingsRow, navRow, type SessionListProps } from './SessionList'
import { SessionStatusDot } from './StatusDot'

interface Props extends SessionListProps {
  open: boolean
  onClose: () => void
  projects: Project[]
  activeProjectId: string | null
  onSelectProject: (projectId: string) => void
}

/** The phone's sidebar: projects, then the chosen one's sessions. */
export function MobileNav({
  open,
  onClose,
  projects,
  activeProjectId,
  onSelectProject,
  onOpenSettings,
  ...list
}: Props) {
  const drawer = useFocusTrap(open)
  useLayer(open, onClose, drawer)

  return (
    // Mounted while closed so that it can slide; inert keeps it out of reach.
    <div className="md:hidden" inert={!open}>
      <div
        aria-hidden="true"
        onClick={onClose}
        className={cn(
          'fixed inset-0 z-dialog bg-overlay transition-opacity',
          !open && 'pointer-events-none opacity-0'
        )}
      />
      <div
        ref={drawer}
        role="dialog"
        aria-modal="true"
        aria-label="Navigation"
        tabIndex={-1}
        className={cn(
          'safe-top fixed inset-y-0 left-0 z-dialog flex w-72 flex-col border-r border-border bg-bg-secondary outline-none transition-transform',
          !open && '-translate-x-full'
        )}
      >
        <section className="flex max-h-[35vh] shrink-0 flex-col border-b border-border">
          <SectionLabel className="px-3.5 pb-1 pt-3">Projects</SectionLabel>
          <div className="min-h-0 overflow-y-auto px-1.5 pb-1.5">
            {projects.length === 0 ? <p className="px-2 py-1.5 text-sm text-text-muted">Open one on your desktop.</p> : null}
            {projects.map((project) => {
              const selected = project.id === activeProjectId
              return (
                <Pressable
                  key={project.id}
                  aria-current={selected || undefined}
                  onClick={() => onSelectProject(project.id)}
                  className={cn(navRow(selected), 'truncate text-sm text-text', selected && 'font-medium')}
                >
                  {project.name}
                </Pressable>
              )
            })}
          </div>
        </section>
        <SectionLabel className="px-3.5 pb-1 pt-3">Sessions</SectionLabel>
        <div className="min-h-0 flex-1 overflow-y-auto px-1.5 pb-1.5">
          <SessionList {...list} />
        </div>
        <SettingsRow selected={list.settingsOpen} onClick={onOpenSettings} />
      </div>
    </div>
  )
}

const MENU_LABEL: Record<SessionStatus, string> = {
  attention: 'Open navigation: a session needs you',
  completed: 'Open navigation: a session finished',
  running: 'Open navigation',
}

export function HamburgerButton({ onClick }: { onClick: () => void }) {
  const status = useGlobalStatus()
  return (
    <div className="relative flex md:hidden">
      <IconButton size="md" label={status ? MENU_LABEL[status] : 'Open navigation'} onClick={onClick}>
        <MenuIcon size={20} />
      </IconButton>
      {status ? (
        <span className="pointer-events-none absolute right-2 top-2.5 flex">
          <SessionStatusDot status={status} className="size-2 ring-2 ring-bg-secondary" />
        </span>
      ) : null}
    </div>
  )
}
