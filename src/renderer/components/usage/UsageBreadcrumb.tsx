import React from 'react'
import type { TokenUsageNode } from '../../../shared/types'
import { Pressable } from '../ui'
import { ChevronRightIcon } from '../ui/icons'

/** The levels above the one on screen, each a way back to it. */
export function UsageBreadcrumb({
  ancestors,
  onSelect,
}: {
  ancestors: TokenUsageNode[]
  onSelect: (depth: number) => void
}) {
  return (
    <nav aria-label="Usage levels" className="-mb-2">
      <ol className="flex flex-wrap items-center gap-x-1 text-xs text-text-muted">
        {ancestors.map((node, depth) => (
          <li key={node.id} className="flex min-w-0 max-w-full items-center gap-1">
            <Pressable
              className="min-w-0 truncate py-0.5 hover:text-text hover:underline"
              title={node.label}
              onClick={() => onSelect(depth)}
            >
              {node.label}
            </Pressable>
            <ChevronRightIcon size={12} />
          </li>
        ))}
      </ol>
    </nav>
  )
}
