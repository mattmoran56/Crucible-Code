import React, { useId } from 'react'
import { cn } from '../../lib/cn'
import { CheckIcon } from './icons'

interface SwitchProps {
  checked: boolean
  onChange: (checked: boolean) => void
  disabled?: boolean
  /** Accessible name. Not drawn; the row next to it carries the visible label. */
  label: string
  className?: string
}

/** On/off that applies immediately. Use Checkbox inside forms that are submitted. */
export function Switch({ checked, onChange, disabled, label, className }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        'inline-flex h-[18px] w-8 shrink-0 items-center rounded-full border p-0.5 transition-colors focus-ring disabled:opacity-50',
        checked ? 'border-accent bg-accent' : 'border-border-strong bg-bg-tertiary',
        className
      )}
    >
      <span
        className={cn(
          'size-3 rounded-full transition-transform',
          checked ? 'translate-x-3.5 bg-on-accent' : 'bg-text-muted'
        )}
      />
    </button>
  )
}

interface CheckboxProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type' | 'onChange'> {
  checked: boolean
  onChange: (checked: boolean) => void
  label: React.ReactNode
  hint?: React.ReactNode
}

export function Checkbox({ checked, onChange, label, hint, disabled, className, ...rest }: CheckboxProps) {
  const id = useId()
  return (
    <label
      htmlFor={id}
      className={cn('flex items-start gap-2 text-sm text-text', disabled && 'opacity-50', className)}
    >
      <span className="relative mt-0.5 inline-flex size-3.5 shrink-0">
        <input
          id={id}
          type="checkbox"
          checked={checked}
          disabled={disabled}
          onChange={(e) => onChange(e.target.checked)}
          className="peer size-3.5 appearance-none rounded-sm border border-border-strong bg-bg transition-colors checked:border-accent checked:bg-accent focus-ring"
          {...rest}
        />
        <CheckIcon
          size={10}
          strokeWidth={3}
          className="pointer-events-none absolute left-0.5 top-0.5 text-on-accent opacity-0 peer-checked:opacity-100"
        />
      </span>
      <span className="min-w-0">
        {label}
        {hint ? <span className="block text-xs text-text-muted">{hint}</span> : null}
      </span>
    </label>
  )
}
