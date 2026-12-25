import React from 'react'
import { IconButton, Pressable } from '../../ui'
import { ArrowDownIcon, ArrowUpIcon, UnfoldIcon } from '../../ui/icons'
import type { ExpanderMeta } from './parsePatch'

export type ExpandDirection = 'up' | 'down' | 'all'
export type OnExpand = (direction: ExpandDirection, meta: ExpanderMeta) => void | Promise<void>

const BUTTONS = {
  up: { label: 'Expand 20 lines up', Icon: ArrowUpIcon },
  down: { label: 'Expand 20 lines down', Icon: ArrowDownIcon },
  all: { label: 'Expand all unchanged lines', Icon: UnfoldIcon },
}

/**
 * The gap between hunks. The strip itself shows all of a gap, or the next 20
 * lines below the last hunk, whose end isn't known; the arrows go step by step.
 */
export function ExpanderRow({
  meta,
  onExpand,
  enabled,
}: {
  meta: ExpanderMeta
  onExpand: OnExpand
  enabled: boolean
}) {
  const gap = meta.nextNewStart != null && !meta.isTail ? meta.nextNewStart - meta.prevNewEnd - 1 : null
  const label = gap === null ? 'Show more lines below' : `Show ${gap} unchanged ${gap === 1 ? 'line' : 'lines'}`
  const directions: ExpandDirection[] = gap === null ? ['down'] : ['up', 'down', 'all']

  return (
    <div data-expander-row="true" className="flex h-7 items-center bg-bg-secondary font-sans text-xs text-text-muted">
      <span className="flex w-25 shrink-0 items-center justify-center">
        {directions.map((direction) => {
          const { label: name, Icon } = BUTTONS[direction]
          return (
            <IconButton
              key={direction}
              label={name}
              data-expand-direction={direction}
              disabled={!enabled}
              onClick={() => void onExpand(direction, meta)}
            >
              <Icon size={12} />
            </IconButton>
          )
        })}
      </span>
      <Pressable
        disabled={!enabled}
        onClick={() => void onExpand(gap === null ? 'down' : 'all', meta)}
        className="h-full min-w-0 flex-1 truncate rounded-none px-2 enabled:hover:bg-hover enabled:hover:text-text"
      >
        {label}
      </Pressable>
    </div>
  )
}
