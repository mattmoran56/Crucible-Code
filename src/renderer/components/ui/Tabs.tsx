import React from 'react'
import { cn } from '../../lib/cn'
import type { IconComponent } from './icons'

interface TabsProps {
  /** Accessible name of the tab list. */
  label: string
  className?: string
  children: React.ReactNode
}

/** A row of Tab. Arrow keys move between them; it scrolls when it runs out of room. */
export function Tabs({ label, className, children }: TabsProps) {
  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const tabs = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('[role="tab"]:not(:disabled)'))
    const at = tabs.indexOf(e.target as HTMLElement)
    if (at === -1) return
    const last = tabs.length - 1
    const next = {
      ArrowRight: at === last ? 0 : at + 1,
      ArrowLeft: at === 0 ? last : at - 1,
      Home: 0,
      End: last,
    }[e.key]
    if (next === undefined) return
    e.preventDefault()
    tabs[next].focus()
  }
  return (
    <div
      role="tablist"
      aria-label={label}
      onKeyDown={onKeyDown}
      className={cn('flex h-9 pointer-coarse:h-12 min-w-0 items-stretch overflow-x-auto [scrollbar-width:none]', className)}
    >
      {children}
    </div>
  )
}

interface TabProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  active?: boolean
  icon?: IconComponent
  /** After the label: a count, a status, a close button. */
  trailing?: React.ReactNode
}

export const Tab = React.forwardRef<HTMLButtonElement, TabProps>(function Tab(
  { active = false, icon: Icon, trailing, className, children, ...rest },
  ref
) {
  return (
    <button
      ref={ref}
      type="button"
      role="tab"
      aria-selected={active}
      className={cn(
        'group relative flex shrink-0 items-center gap-1.5 whitespace-nowrap px-3 text-sm transition-colors focus-ring-inset disabled:opacity-50',
        active ? 'font-medium text-text' : 'text-text-muted enabled:hover:text-text',
        className
      )}
      {...rest}
    >
      {Icon ? <Icon className={active ? 'text-accent' : undefined} /> : null}
      {children}
      {trailing}
      {active ? <span aria-hidden="true" className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-accent" /> : null}
    </button>
  )
})
