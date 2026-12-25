import React from 'react'
import type { PRLabel } from '../../../shared/types'

const NO_COLOR = '888888'

/** A GitHub label: its own colour as a dot, so the name is readable in every theme. */
export function PRLabelChip({ label }: { label: PRLabel }) {
  return (
    <span
      className="inline-flex h-4 max-w-36 items-center gap-1 rounded-full border border-border px-1.5 text-xs text-text-muted"
      title={label.description ? `${label.name}: ${label.description}` : label.name}
    >
      <span
        aria-hidden="true"
        className="size-2 shrink-0 rounded-full"
        style={{ backgroundColor: `#${label.color || NO_COLOR}` }}
      />
      <span className="truncate">{label.name}</span>
    </span>
  )
}
