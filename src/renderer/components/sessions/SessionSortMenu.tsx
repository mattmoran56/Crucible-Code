import React, { useRef, useState } from 'react'
import { useSessionViewStore, type SessionGroupKey, type SessionSortKey } from '../../stores/sessionViewStore'
import { IconButton, MenuList, Popover, SectionLabel } from '../ui'
import { SortIcon } from '../ui/icons'

const SORT_OPTIONS: { key: SessionSortKey; label: string }[] = [
  { key: 'recent', label: 'Last active' },
  { key: 'created', label: 'Created' },
  { key: 'name', label: 'Name' },
]

const GROUP_OPTIONS: { key: SessionGroupKey; label: string }[] = [
  { key: 'none', label: 'None' },
  { key: 'prStatus', label: 'PR status' },
]

// Choosing one leaves the menu open, to set the other.
const stayOpen = () => {}

export function SessionSortMenu() {
  const { sortBy, groupBy, setSortBy, setGroupBy } = useSessionViewStore()
  const [open, setOpen] = useState<false | 'mouse' | 'keyboard'>(false)
  const trigger = useRef<HTMLButtonElement>(null)

  return (
    <>
      <IconButton
        ref={trigger}
        label="Sort & group sessions"
        aria-haspopup="menu"
        aria-expanded={!!open}
        active={sortBy !== 'created' || groupBy !== 'none'}
        onClick={(e) => {
          const how = e.detail === 0 ? 'keyboard' : 'mouse'
          setOpen((was) => (was ? false : how))
        }}
      >
        <SortIcon />
      </IconButton>
      <Popover open={!!open} onClose={() => setOpen(false)} anchorRef={trigger} align="end">
        <SectionLabel className="px-3 pt-2">Sort by</SectionLabel>
        <MenuList
          onClose={stayOpen}
          autoFocus={open === 'keyboard'}
          items={SORT_OPTIONS.map(({ key, label }) => ({ label, checked: sortBy === key, onClick: () => setSortBy(key) }))}
        />
        <SectionLabel className="border-t border-border px-3 pt-2">Group by</SectionLabel>
        <MenuList
          onClose={stayOpen}
          items={GROUP_OPTIONS.map(({ key, label }) => ({ label, checked: groupBy === key, onClick: () => setGroupBy(key) }))}
        />
      </Popover>
    </>
  )
}
