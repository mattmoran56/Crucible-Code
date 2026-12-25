// The slash-command menu: opens above the composer while the draft is a
// bare `/word`, and is driven from the textarea's keydown (↑/↓/Enter/Tab/Esc)
// as an ARIA combobox so focus never leaves the composer. Tab inserts the
// command; Enter inserts and sends it.

import React, { useEffect, useId, useRef, useState, type KeyboardEvent, type RefObject } from 'react'
import { cn } from '../../lib/cn'
import { commandQuery, matchCommands, type SlashCommand } from './commands'

export interface CommandMenuState {
  open: boolean
  items: SlashCommand[]
  at: number
  listId: string
  listRef: RefObject<HTMLUListElement | null>
  field: {
    role: 'combobox'
    'aria-expanded': boolean
    'aria-haspopup': 'listbox'
    'aria-autocomplete': 'list'
    'aria-controls'?: string
    'aria-activedescendant'?: string
  }
  /** Returns true when the menu consumed the key. */
  onKeyDown: (event: KeyboardEvent<HTMLTextAreaElement>) => boolean
  choose: (index: number) => void
  hover: (index: number) => void
  close: () => void
}

export function useCommandMenu({
  commands,
  draft,
  onAccept,
}: {
  commands: readonly SlashCommand[]
  draft: string
  /** `insert` fills the composer (Tab, click); `send` runs the command too (Enter). */
  onAccept: (command: SlashCommand, how: 'insert' | 'send') => void
}): CommandMenuState {
  const [at, setAt] = useState(0)
  const [dismissed, setDismissed] = useState(false)
  const listId = useId()
  const list = useRef<HTMLUListElement>(null)

  const query = commandQuery(draft)
  const [was, setWas] = useState(query)
  if (query !== was) {
    setWas(query)
    setAt(0)
    setDismissed(false)
  }

  const items = query === null ? [] : matchCommands(commands, query)
  const open = query !== null && !dismissed && items.length > 0
  const active = items.length ? Math.min(at, items.length - 1) : -1

  useEffect(() => {
    if (!open || active < 0) return
    list.current?.children[active]?.scrollIntoView({ block: 'nearest' })
  }, [open, active])

  const choose = (index: number): void => {
    const command = items[index]
    if (command) onAccept(command, 'insert')
  }

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>): boolean => {
    if (!open) return false
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      const step = event.key === 'ArrowDown' ? 1 : -1
      setAt((held) => (Math.min(held, items.length - 1) + step + items.length) % items.length)
      return true
    }
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      setDismissed(true)
      return true
    }
    if (event.key === 'Tab' && !event.shiftKey) {
      event.preventDefault()
      choose(active)
      return true
    }
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault()
      const command = items[active]
      if (command) onAccept(command, 'send')
      return true
    }
    return false
  }

  return {
    open,
    items,
    at: active,
    listId,
    listRef: list,
    field: {
      role: 'combobox',
      'aria-haspopup': 'listbox',
      'aria-autocomplete': 'list',
      'aria-expanded': open,
      ...(open ? { 'aria-controls': listId } : {}),
      ...(open && active >= 0 ? { 'aria-activedescendant': `${listId}-o${active}` } : {}),
    },
    onKeyDown,
    choose,
    hover: setAt,
    close: () => setDismissed(true),
  }
}

export function CommandMenu({ menu }: { menu: CommandMenuState }) {
  // Keep the last list while it fades out.
  const last = useRef<SlashCommand[]>([])
  if (menu.items.length) last.current = menu.items
  const items = menu.open ? menu.items : last.current

  return (
    <div
      aria-hidden={!menu.open}
      className={cn(
        'absolute inset-x-0 bottom-full z-sticky mb-1.5 overflow-hidden rounded-md border border-border bg-bg-secondary shadow-popover transition-opacity',
        menu.open ? 'opacity-100' : 'pointer-events-none opacity-0',
      )}
    >
      <ul id={menu.listId} ref={menu.listRef} role="listbox" aria-label="Slash commands" className="max-h-64 overflow-y-auto p-1">
        {items.map((command, index) => {
          const chosen = menu.open && index === menu.at
          return (
            <li
              key={command.name}
              id={`${menu.listId}-o${index}`}
              role="option"
              aria-selected={chosen}
              onMouseMove={() => menu.hover(index)}
              onMouseDown={(event) => {
                event.preventDefault()
                menu.choose(index)
              }}
              className={cn('flex items-baseline gap-2 rounded-sm px-2 py-1 text-sm', chosen && 'bg-hover')}
            >
              <span className="shrink-0 font-mono text-text">{command.name}</span>
              {command.args ? <span className="shrink-0 font-mono text-xs text-text-muted">{command.args}</span> : null}
              <span className="min-w-0 flex-1 truncate text-text-muted">{command.description}</span>
            </li>
          )
        })}
      </ul>
      <p className="border-t border-border px-3 py-1.5 text-xs text-text-muted">Enter to run · Tab to insert · Esc to close</p>
    </div>
  )
}
