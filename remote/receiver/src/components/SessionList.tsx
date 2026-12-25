import { EmptyState, Pressable, Spinner } from '@renderer/components/ui'
import { BranchIcon, SettingsIcon } from '@renderer/components/ui/icons'
import { cn } from '@renderer/lib/cn'
import { useContextStatus } from '../api/sessionStatus'
import type { Session } from '../types'
import { SessionStatusBadge } from './StatusDot'

export interface SessionListProps {
  /** Null while loading. */
  sessions: Session[] | null
  activeSessionId: string | null
  settingsOpen: boolean
  onSelectSession: (sessionId: string) => void
  onOpenSettings: () => void
}

/** Rows shared by the sidebar and the phone's drawer. */
export const navRow = (selected: boolean) =>
  cn('block w-full rounded-md px-2 py-1.5 pointer-coarse:py-2.5', selected ? 'bg-accent-subtle' : 'hover:bg-hover')

export function SessionList({
  sessions,
  activeSessionId,
  settingsOpen,
  onSelectSession,
}: Omit<SessionListProps, 'onOpenSettings'>) {
  if (!sessions) {
    return (
      <div className="flex justify-center py-6 text-text-muted">
        <Spinner label="Loading sessions" />
      </div>
    )
  }
  if (sessions.length === 0) {
    return <EmptyState compact title="No sessions" description="Start one on your desktop and it shows up here." />
  }
  return sessions.map((session) => (
    <SessionRow
      key={session.id}
      session={session}
      selected={!settingsOpen && session.id === activeSessionId}
      onClick={() => onSelectSession(session.id)}
    />
  ))
}

function SessionRow({ session, selected, onClick }: { session: Session; selected: boolean; onClick: () => void }) {
  const status = useContextStatus(session.id)
  return (
    <Pressable onClick={onClick} aria-current={selected || undefined} className={navRow(selected)}>
      <span className="flex items-center gap-2">
        <span className="min-w-0 flex-1 truncate text-sm font-medium text-text">{session.name}</span>
        {status ? <SessionStatusBadge status={status} /> : null}
      </span>
      {session.branchName ? (
        <span className="mt-0.5 flex items-center gap-1 text-xs text-text-muted">
          <BranchIcon size={12} />
          <span className="truncate font-mono">{session.branchName}</span>
        </span>
      ) : null}
    </Pressable>
  )
}

export function SettingsRow({ selected, onClick }: { selected: boolean; onClick: () => void }) {
  return (
    <div className="safe-bottom shrink-0 border-t border-border">
      <div className="p-1.5">
        <Pressable
          onClick={onClick}
          aria-current={selected || undefined}
          className={cn(navRow(selected), 'flex items-center gap-2 text-sm', selected ? 'text-text' : 'text-text-muted')}
        >
          <SettingsIcon /> Settings
        </Pressable>
      </div>
    </div>
  )
}
