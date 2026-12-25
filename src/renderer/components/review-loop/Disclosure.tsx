import React, { useId, useState } from 'react'
import { cn } from '../../lib/cn'
import { Pressable } from '../ui'
import { ChevronRightIcon } from '../ui/icons'

/**
 * A heading that shows and hides what is under it. `open` is the default and
 * may change (a round finishing closes it) until the person toggles it.
 */
export function Disclosure({
  heading,
  open: openByDefault = false,
  boxed = false,
  children,
}: {
  heading: React.ReactNode
  open?: boolean
  /** Draw it as a card. */
  boxed?: boolean
  children: React.ReactNode
}) {
  const bodyId = useId()
  const [chosen, setChosen] = useState<boolean | null>(null)
  const open = chosen ?? openByDefault
  return (
    <div className={cn('shrink-0', boxed && 'overflow-hidden rounded-lg border border-border')}>
      <Pressable
        aria-expanded={open}
        aria-controls={open ? bodyId : undefined}
        onClick={() => setChosen(!open)}
        className={cn(
          'flex items-center gap-2',
          boxed ? 'h-9 w-full rounded-none bg-bg-secondary px-3 hover:bg-hover' : 'pr-1'
        )}
      >
        <ChevronRightIcon size={12} className={cn('text-text-muted', open && 'rotate-90')} />
        {heading}
      </Pressable>
      {open ? (
        <div id={bodyId} className={boxed ? 'border-t border-border' : undefined}>
          {children}
        </div>
      ) : null}
    </div>
  )
}
