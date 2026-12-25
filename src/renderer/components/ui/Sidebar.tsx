import React from 'react'
import { cn } from '../../lib/cn'
import { ChevronDownIcon } from './icons'
import { PanelHeader } from './Layout'

export function Sidebar({ children, className }: { children: React.ReactNode; className?: string }) {
  return <aside className={cn('flex h-full flex-col bg-bg-secondary', className)}>{children}</aside>
}

interface SidebarSectionProps {
  title: string
  action?: React.ReactNode
  badge?: number
  collapsible?: boolean
  collapsed?: boolean
  onToggle?: () => void
  children: React.ReactNode
}

/** A titled, scrolling list in the sidebar. Rows bring their own padding. */
export function SidebarSection({
  title,
  action,
  badge,
  collapsible,
  collapsed,
  onToggle,
  children,
}: SidebarSectionProps) {
  return (
    <section className="flex h-full min-h-0 flex-col overflow-hidden">
      <PanelHeader
        title={title}
        count={badge}
        actions={action}
        leading={
          collapsible ? (
            <button
              type="button"
              aria-expanded={!collapsed}
              aria-label={`${collapsed ? 'Expand' : 'Collapse'} ${title}`}
              onClick={(e) => {
                e.stopPropagation()
                onToggle?.()
              }}
              className="-ml-1 rounded-sm p-0.5 text-text-muted focus-ring"
            >
              <ChevronDownIcon size={12} className={cn('transition-transform', collapsed && '-rotate-90')} />
            </button>
          ) : undefined
        }
        className={collapsible ? 'select-none hover:bg-hover' : undefined}
        onClick={collapsible ? onToggle : undefined}
      />
      {!collapsed ? <div className="flex-1 overflow-y-auto overflow-x-hidden p-1.5">{children}</div> : null}
    </section>
  )
}
