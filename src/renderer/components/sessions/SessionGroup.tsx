import React from 'react'
import { cn } from '../../lib/cn'
import { useSessionViewStore } from '../../stores/sessionViewStore'
import { Pressable } from '../ui'
import { ChevronRightIcon } from '../ui/icons'

interface Props {
  /** Shown, and the key its collapsed state is remembered under. */
  label: string
  count: number
  action?: React.ReactNode
  children: React.ReactNode
}

/** A collapsible group of rows inside the Sessions list. */
export function SessionGroup({ label, count, action, children }: Props) {
  const collapsed = useSessionViewStore((s) => !!s.collapsedGroups[label])
  const toggle = useSessionViewStore((s) => s.toggleGroupCollapsed)
  return (
    <div className="not-first:mt-1.5">
      <div className="flex h-6 items-center gap-1.5 pr-2">
        <h3 className="min-w-0 flex-1 text-xs font-medium text-text-muted">
          <Pressable
            aria-expanded={!collapsed}
            onClick={() => toggle(label)}
            className="flex w-full items-center gap-2 px-2 py-1 hover:text-text"
          >
            <ChevronRightIcon className={cn('transition-transform', !collapsed && 'rotate-90')} />
            <span className="truncate">{label}</span>
          </Pressable>
        </h3>
        {action}
        <span className="shrink-0 text-xs tabular-nums text-text-muted">{count}</span>
      </div>
      {collapsed ? null : children}
    </div>
  )
}
