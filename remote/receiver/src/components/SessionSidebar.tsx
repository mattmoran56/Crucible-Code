import { Sidebar, SidebarSection } from '@renderer/components/ui'
import { SessionList, SettingsRow, type SessionListProps } from './SessionList'

export function SessionSidebar({ onOpenSettings, ...list }: SessionListProps) {
  return (
    <Sidebar className="w-60 shrink-0 border-r border-border">
      <div className="min-h-0 flex-1">
        <SidebarSection title="Sessions" badge={list.sessions?.length}>
          <SessionList {...list} />
        </SidebarSection>
      </div>
      <SettingsRow selected={list.settingsOpen} onClick={onOpenSettings} />
    </Sidebar>
  )
}
