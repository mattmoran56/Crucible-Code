import React from 'react'
import { cn } from '../../lib/cn'
import type { IconComponent } from './icons'

interface ToggleOption<T extends string> {
  value: T
  label: string
  icon?: IconComponent
}

interface ToggleGroupProps<T extends string> {
  options: ToggleOption<T>[]
  value: T
  onChange: (value: T) => void
  className?: string
  /** Accessible name of the group. */
  label?: string
}

/**
 * Pick one of a few (two to four) views or modes. For on/off use Switch. The
 * selected option is a raised chip, not a solid accent: it is state, and must
 * not compete with the primary action beside it.
 */
export function ToggleGroup<T extends string>({
  options,
  value,
  onChange,
  className,
  label,
}: ToggleGroupProps<T>) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cn('inline-flex shrink-0 gap-0.5 rounded-md bg-bg-tertiary p-0.5', className)}
    >
      {options.map((option) => {
        const active = option.value === value
        const Icon = option.icon
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(option.value)}
            className={cn(
              'inline-flex h-5 items-center gap-1 whitespace-nowrap rounded-sm px-2 text-xs transition-colors focus-ring',
              active
                ? 'bg-bg font-medium text-text ring-1 ring-border-strong'
                : 'text-text-muted hover:text-text'
            )}
          >
            {Icon ? <Icon size={12} /> : null}
            {option.label}
          </button>
        )
      })}
    </div>
  )
}
