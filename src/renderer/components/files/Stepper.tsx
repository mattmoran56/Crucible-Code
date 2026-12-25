import React from 'react'
import { IconButton } from '../ui'
import { ChevronLeftIcon, ChevronRightIcon } from '../ui/icons'

/** "2 of 6", with buttons to the one before and after. */
export function Stepper({
  label,
  position,
  total,
  onStep,
}: {
  label: 'file' | 'commit'
  position: number
  total: number
  onStep: (step: 1 | -1) => void
}) {
  return (
    <span className="flex shrink-0 items-center gap-0.5 text-xs text-text-muted">
      <IconButton label={`Previous ${label}`} disabled={position <= 1} onClick={() => onStep(-1)}>
        <ChevronLeftIcon />
      </IconButton>
      <span className="whitespace-nowrap tabular-nums">
        {position} of {total}
      </span>
      <IconButton label={`Next ${label}`} disabled={position >= total} onClick={() => onStep(1)}>
        <ChevronRightIcon />
      </IconButton>
    </span>
  )
}
