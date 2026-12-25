import React, { cloneElement, useRef, useState } from 'react'
import { MenuList, type MenuItem } from './Menu'
import { Popover } from './Popover'

export type { MenuItem } from './Menu'

interface DropdownMenuProps {
  items: MenuItem[]
  children: React.ReactElement<React.AriaAttributes>
  align?: 'start' | 'end'
}

/** A menu that opens from its child, usually an IconButton. */
export function DropdownMenu({ items, children, align = 'end' }: DropdownMenuProps) {
  const [open, setOpen] = useState<false | 'mouse' | 'keyboard'>(false)
  const trigger = useRef<HTMLDivElement>(null)
  const close = () => setOpen(false)

  return (
    <>
      <div
        ref={trigger}
        className="inline-flex"
        onClick={(e) => {
          e.stopPropagation()
          // detail is 0 when Enter or Space made the click.
          const how = e.detail === 0 ? 'keyboard' : 'mouse'
          setOpen((was) => (was ? false : how))
        }}
        // The row behind the trigger may handle Enter and Space itself.
        onKeyDown={(e) => {
          e.stopPropagation()
          if (e.key !== 'ArrowDown' || open) return
          e.preventDefault()
          setOpen('keyboard')
        }}
      >
        {cloneElement(children, { 'aria-haspopup': 'menu', 'aria-expanded': !!open })}
      </div>
      <Popover open={!!open} onClose={close} anchorRef={trigger} align={align}>
        <MenuList items={items} onClose={close} autoFocus={open === 'keyboard'} />
      </Popover>
    </>
  )
}
