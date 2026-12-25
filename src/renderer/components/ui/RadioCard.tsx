import React, { useId } from 'react'
import { cn } from '../../lib/cn'
import { CheckIcon } from './icons'
import { Pressable } from './Pressable'

/** One of a few choices worth a picture or a sentence. Wrap in a radiogroup. */
export function RadioCard({
  label,
  description,
  preview,
  checked,
  onSelect,
}: {
  label: string
  description?: string
  preview?: React.ReactNode
  checked: boolean
  onSelect: () => void
}) {
  const descId = useId()
  return (
    <Pressable
      role="radio"
      aria-checked={checked}
      aria-label={label}
      aria-describedby={description ? descId : undefined}
      onClick={onSelect}
      className={cn(
        'flex min-w-0 flex-col overflow-hidden rounded-md border',
        checked ? 'border-accent bg-accent-subtle' : 'border-border-strong hover:bg-hover'
      )}
    >
      {preview}
      <span className="px-2 py-1.5">
        <span className="flex items-start gap-1 text-sm font-medium text-text">
          <span className="min-w-0 flex-1">{label}</span>
          {checked ? <CheckIcon size={12} className="mt-0.5 text-accent" /> : null}
        </span>
        {description ? (
          <span id={descId} className="mt-0.5 block text-xs text-text-muted">
            {description}
          </span>
        ) : null}
      </span>
    </Pressable>
  )
}
