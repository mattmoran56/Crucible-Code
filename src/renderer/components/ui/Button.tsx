import React from 'react'
import { cn } from '../../lib/cn'
import { Spinner } from './Spinner'
import type { IconComponent } from './icons'

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger'

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  /**
   * primary: the one action a view is for. secondary: everything else that is
   * a button. ghost: toolbars and dismissals. danger: destroys something.
   */
  variant?: ButtonVariant
  size?: 'sm' | 'md'
  /** Leading icon; swapped for a spinner while loading. */
  icon?: IconComponent
  loading?: boolean
}

const VARIANTS: Record<ButtonVariant, string> = {
  primary: 'bg-accent text-on-accent enabled:hover:bg-accent-hover',
  secondary:
    'border border-border-strong text-text enabled:hover:bg-hover enabled:active:bg-pressed',
  ghost: 'text-text-muted enabled:hover:bg-hover enabled:hover:text-text enabled:active:bg-pressed',
  danger: 'bg-danger text-on-accent enabled:hover:brightness-110',
}

// On a touch screen (the web receiver) every control grows to a finger's size.
const SIZES = {
  sm: 'h-6 gap-1.5 px-2 text-xs pointer-coarse:h-10 pointer-coarse:px-3',
  md: 'h-7 gap-1.5 px-3 text-sm pointer-coarse:h-11 pointer-coarse:px-4',
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'primary', size = 'md', icon: Icon, loading = false, disabled, className, children, ...rest },
  ref
) {
  return (
    <button
      ref={ref}
      type="button"
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(
        'inline-flex shrink-0 items-center justify-center whitespace-nowrap rounded-md font-medium transition-colors focus-ring disabled:opacity-50',
        SIZES[size],
        VARIANTS[variant],
        className
      )}
      {...rest}
    >
      {loading ? <Spinner /> : Icon ? <Icon size={size === 'sm' ? 12 : 14} /> : null}
      {children}
    </button>
  )
})
