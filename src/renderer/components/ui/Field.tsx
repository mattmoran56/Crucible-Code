import React, { useId } from 'react'
import { cn } from '../../lib/cn'
import { ChevronDownIcon, SearchIcon } from './icons'

/** Shared look of every text-like control. */
export const controlClass = (invalid = false) =>
  cn(
    'w-full rounded-md border bg-bg px-2.5 text-sm text-text transition-colors placeholder:text-text-muted outline-none disabled:opacity-50',
    invalid
      ? 'border-danger focus:border-danger'
      : 'border-border-strong focus:border-accent'
  )

export interface ControlIds {
  id: string
  'aria-describedby'?: string
  'aria-invalid'?: true
}

interface FieldProps {
  label: React.ReactNode
  hint?: React.ReactNode
  error?: string
  className?: string
  /** Receives the ids that tie the control to its label and hint. */
  children: (ids: ControlIds) => React.ReactNode
}

/** Label above, control, then hint or error. Wraps any control. */
export function Field({ label, hint, error, className, children }: FieldProps) {
  const id = useId()
  const descId = useId()
  const described = !!(error || hint)
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <label htmlFor={id} className="text-xs font-medium text-text-muted">
        {label}
      </label>
      {children({
        id,
        'aria-describedby': described ? descId : undefined,
        'aria-invalid': error ? true : undefined,
      })}
      {described ? (
        <p id={descId} className={cn('text-xs', error ? 'text-danger' : 'text-text-muted')}>
          {error || hint}
        </p>
      ) : null}
    </div>
  )
}

/** A text input without a label of its own: use inside Field, or with aria-label. */
export const TextInput = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  function TextInput({ className, ...rest }, ref) {
    return (
      <input
        ref={ref}
        className={cn(controlClass(!!rest['aria-invalid']), 'h-7', className)}
        {...rest}
      />
    )
  }
)

export const TextArea = React.forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement>
>(function TextArea({ className, ...rest }, ref) {
  return (
    <textarea
      ref={ref}
      className={cn(controlClass(!!rest['aria-invalid']), 'resize-y py-1.5 leading-relaxed', className)}
      {...rest}
    />
  )
})

/** Native select, styled. Pass <option>s. */
export const Select = React.forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement>>(
  function Select({ className, children, ...rest }, ref) {
    return (
      <span className={cn('relative inline-flex min-w-0', className)}>
        <select
          ref={ref}
          className={cn(controlClass(!!rest['aria-invalid']), 'h-7 appearance-none truncate pr-7')}
          {...rest}
        >
          {children}
        </select>
        <ChevronDownIcon
          size={12}
          className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-text-muted"
        />
      </span>
    )
  }
)

export const SearchInput = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement>
>(function SearchInput({ className, ...rest }, ref) {
  return (
    <span className={cn('relative flex w-full items-center', className)}>
      <SearchIcon size={12} className="pointer-events-none absolute left-2 text-text-muted" />
      <input ref={ref} type="text" className={cn(controlClass(), 'h-7 pl-7')} {...rest} />
    </span>
  )
})

interface NumberInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'min' | 'max'> {
  value: number
  min: number
  max: number
  onChange: (value: number) => void
}

/**
 * A number that is always valid once committed. The text is free while typing;
 * only in-range numbers are reported, and leaving the field clamps the rest.
 */
export function NumberInput({ value, min, max, onChange, className, onBlur, ...rest }: NumberInputProps) {
  const [draft, setDraft] = React.useState<string | null>(null)
  const parse = (text: string) => (text.trim() === '' ? NaN : Number(text))
  return (
    <input
      type="number"
      min={min}
      max={max}
      value={draft ?? value}
      className={cn(controlClass(), 'h-7 w-20', className)}
      {...rest}
      onChange={(e) => {
        setDraft(e.target.value)
        const next = parse(e.target.value)
        if (Number.isFinite(next) && next >= min && next <= max) onChange(next)
      }}
      onBlur={(e) => {
        const next = parse(e.target.value)
        if (Number.isFinite(next)) {
          const clamped = Math.min(max, Math.max(min, next))
          if (clamped !== value) onChange(clamped)
        }
        setDraft(null)
        onBlur?.(e)
      }}
    />
  )
}
