import React from 'react'
import { cn } from '../../lib/cn'
import { Spinner } from './Spinner'
import { Tooltip, type TooltipSide } from './Tooltip'

export interface IconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  /** Accessible name, and the tooltip. */
  label: string
  /** sm in rows and headers, md in toolbars and the activity bar. */
  size?: 'sm' | 'md'
  variant?: 'ghost' | 'danger'
  /** Shows the button as switched on (an open panel, an applied filter). */
  active?: boolean
  tooltipSide?: TooltipSide
  /** Swaps the icon for a spinner and disables the button. */
  loading?: boolean
}

const SIZES = {
  sm: 'w-6 h-6 pointer-coarse:size-10',
  md: 'w-8 h-8 pointer-coarse:size-11',
}

export const IconButton = React.forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  {
    label,
    size = 'sm',
    variant = 'ghost',
    active = false,
    tooltipSide,
    className,
    loading = false,
    disabled,
    children,
    ...rest
  },
  ref
) {
  return (
    <Tooltip content={label} side={tooltipSide}>
      <button
        ref={ref}
        type="button"
        aria-label={label}
        aria-busy={loading || undefined}
        data-active={active || undefined}
        disabled={disabled || loading}
        className={cn(
          'inline-flex shrink-0 items-center justify-center rounded-md transition-colors focus-ring disabled:opacity-50',
          SIZES[size],
          variant === 'danger'
            ? 'text-danger enabled:hover:bg-danger-subtle'
            : active
              ? 'bg-accent-subtle text-accent'
              : 'text-text-muted enabled:hover:bg-hover enabled:hover:text-text',
          className
        )}
        {...rest}
      >
        {loading ? <Spinner /> : children}
      </button>
    </Tooltip>
  )
})
