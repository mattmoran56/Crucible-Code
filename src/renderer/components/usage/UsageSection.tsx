import React from 'react'
import { SectionLabel } from '../ui'

/** A titled block of the usage panel, with a quiet note opposite the title. */
export function UsageSection({
  title,
  note,
  children,
}: {
  title: string
  note?: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <section aria-label={title} className="flex flex-col gap-3 p-3">
      <div className="flex items-baseline justify-between gap-2">
        <SectionLabel>{title}</SectionLabel>
        {note ? <span className="truncate text-xs tabular-nums text-text-muted">{note}</span> : null}
      </div>
      {children}
    </section>
  )
}
