import React from 'react'
import { cn } from '../../lib/cn'
import { CountBadge, type Tone } from './Badge'
import { ErrorIcon, InfoIcon, SuccessIcon, WarningIcon, type IconComponent } from './icons'

/** Label over a group inside a panel, menu or card. */
export function SectionLabel({ className, children, ...rest }: React.HTMLAttributes<HTMLHeadingElement>) {
  return (
    <h3 className={cn('text-xs font-medium text-text-muted', className)} {...rest}>
      {children}
    </h3>
  )
}

interface PanelHeaderProps extends Omit<React.HTMLAttributes<HTMLDivElement>, 'title'> {
  title: React.ReactNode
  count?: number
  countTone?: Tone
  /** Drawn before the title: a chevron, an icon. */
  leading?: React.ReactNode
  /** Quiet text after the title. */
  meta?: React.ReactNode
  /** Buttons, right-aligned. Two at most, then a menu. */
  actions?: React.ReactNode
}

/** The 36px strip at the top of every panel, sidebar section and column. */
export function PanelHeader({
  title,
  count,
  countTone,
  leading,
  meta,
  actions,
  className,
  ...rest
}: PanelHeaderProps) {
  return (
    <div
      className={cn('flex h-9 pointer-coarse:h-12 shrink-0 items-center gap-2 border-b border-border pl-3 pr-2', className)}
      {...rest}
    >
      {leading}
      <h2 className="truncate text-sm font-semibold text-text">{title}</h2>
      {count != null ? <CountBadge count={count} tone={countTone} /> : null}
      {meta ? <span className="min-w-0 truncate text-xs text-text-muted">{meta}</span> : null}
      {actions ? (
        <div className="ml-auto flex shrink-0 items-center gap-0.5" onClick={(e) => e.stopPropagation()}>
          {actions}
        </div>
      ) : null}
    </div>
  )
}

/** Title and one-line description at the top of a settings page. */
export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string
  description?: React.ReactNode
  actions?: React.ReactNode
}) {
  return (
    <header className="flex items-start gap-4 pb-4">
      <div className="min-w-0 flex-1">
        <h1 className="text-lg font-semibold text-text">{title}</h1>
        {description ? <p className="mt-1 text-sm text-text-muted">{description}</p> : null}
      </div>
      {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
    </header>
  )
}

/** A bordered group. Rows inside are divided, not boxed again. */
export function Card({ className, children, ...rest }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn('rounded-lg border border-border bg-bg-secondary', className)} {...rest}>
      {children}
    </div>
  )
}

/** One setting: name and explanation on the left, control on the right. */
export function SettingRow({
  label,
  description,
  children,
  stacked = false,
  className,
}: {
  label: React.ReactNode
  description?: React.ReactNode
  children?: React.ReactNode
  /** Put a wide control under the text instead of beside it. */
  stacked?: boolean
  className?: string
}) {
  return (
    <div
      className={cn(
        'flex gap-x-6 gap-y-2 border-b border-border px-4 py-3 last:border-b-0',
        stacked ? 'flex-col' : 'items-center',
        className
      )}
    >
      <div className="min-w-0 flex-1">
        <div className="text-sm font-medium text-text">{label}</div>
        {description ? <div className="mt-0.5 text-xs text-text-muted">{description}</div> : null}
      </div>
      {children ? <div className={stacked ? 'min-w-0' : 'shrink-0'}>{children}</div> : null}
    </div>
  )
}

/** What a view shows when it has nothing: what goes here, and how to get it. */
export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  compact = false,
  className,
}: {
  icon?: IconComponent
  title: string
  description?: React.ReactNode
  action?: React.ReactNode
  /** For lists and side panels. */
  compact?: boolean
  className?: string
}) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center gap-2 text-center',
        compact ? 'px-4 py-6' : 'h-full flex-1 p-6',
        className
      )}
    >
      {Icon ? <Icon size={compact ? 16 : 24} className="text-text-muted" strokeWidth={1.5} /> : null}
      <p className="text-sm font-medium text-text">{title}</p>
      {description ? <div className="max-w-80 text-balance text-xs text-text-muted">{description}</div> : null}
      {action ? <div className="mt-2 flex gap-2">{action}</div> : null}
    </div>
  )
}

type BannerTone = 'info' | 'success' | 'warning' | 'danger'

const BANNER: Record<BannerTone, { box: string; icon: string; Icon: IconComponent }> = {
  info: { box: 'border-accent-border bg-accent-subtle', icon: 'text-accent', Icon: InfoIcon },
  success: { box: 'border-success-border bg-success-subtle', icon: 'text-success', Icon: SuccessIcon },
  warning: { box: 'border-warning-border bg-warning-subtle', icon: 'text-warning', Icon: WarningIcon },
  danger: { box: 'border-danger-border bg-danger-subtle', icon: 'text-danger', Icon: ErrorIcon },
}

/** A message about the view it sits in. For passing events use a toast. */
export function Banner({
  tone = 'info',
  actions,
  edge = false,
  className,
  children,
  ...rest
}: {
  tone?: BannerTone
  actions?: React.ReactNode
  /** Full-width strip under a header rather than an inset box. */
  edge?: boolean
} & React.HTMLAttributes<HTMLDivElement>) {
  const { box, icon, Icon } = BANNER[tone]
  return (
    <div
      className={cn(
        'flex shrink-0 items-center gap-2 px-3 py-2 text-sm text-text',
        edge ? 'border-b' : 'rounded-md border',
        box,
        className
      )}
      {...rest}
    >
      <Icon className={icon} />
      <div className="min-w-0 flex-1">{children}</div>
      {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
    </div>
  )
}

/** A figure with its name. Only for numbers someone acts on. */
export function Stat({
  label,
  value,
  className,
}: {
  label: string
  value: React.ReactNode
  className?: string
}) {
  return (
    <div className={cn('min-w-0', className)}>
      <div className="truncate text-xs text-text-muted">{label}</div>
      <div className="truncate text-base font-semibold tabular-nums text-text">{value}</div>
    </div>
  )
}

export function Kbd({ children }: { children: React.ReactNode }) {
  return (
    <kbd className="inline-flex h-4 items-center rounded-sm border border-border-strong bg-bg-tertiary px-1 font-mono text-2xs text-text-muted">
      {children}
    </kbd>
  )
}
