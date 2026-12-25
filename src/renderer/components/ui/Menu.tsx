import React, { useEffect, useRef } from 'react'
import { cn } from '../../lib/cn'
import { CheckIcon, type IconComponent } from './icons'

export interface MenuItem {
  label: string
  onClick: () => void
  icon?: IconComponent
  /** Quiet text on the right: a shortcut, a count. */
  hint?: string
  variant?: 'default' | 'danger'
  disabled?: boolean
  /** Makes the item a choice; a tick marks the current one. */
  checked?: boolean
  separatorAfter?: boolean
}

interface MenuListProps {
  items: MenuItem[]
  onClose: () => void
  /** Start on the first item, or the ticked one: set when opened from the keyboard. */
  autoFocus?: boolean
}

/** The items inside a DropdownMenu or context menu, with arrow-key movement. */
export function MenuList({ items, onClose, autoFocus = false }: MenuListProps) {
  const list = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = list.current
    const first =
      el?.querySelector<HTMLElement>('[aria-checked="true"]:not(:disabled)') ??
      el?.querySelector<HTMLElement>('button:not(:disabled)')
    // Opened with the mouse, the list itself takes focus so arrow keys work.
    ;(autoFocus && first ? first : el)?.focus()
  }, [autoFocus])

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Tab') {
      e.preventDefault()
      onClose()
      return
    }
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return
    e.preventDefault()
    const buttons = Array.from(
      list.current?.querySelectorAll<HTMLElement>('button:not(:disabled)') ?? []
    )
    const at = buttons.indexOf(document.activeElement as HTMLElement)
    const last = buttons.length - 1
    const next =
      e.key === 'Home' || (e.key === 'ArrowDown' && at === last)
        ? 0
        : e.key === 'End' || (e.key === 'ArrowUp' && at <= 0)
          ? last
          : at + (e.key === 'ArrowDown' ? 1 : -1)
    buttons[next]?.focus()
  }

  const choices = items.some((item) => item.checked !== undefined)

  return (
    <div
      ref={list}
      role="menu"
      tabIndex={-1}
      onKeyDown={onKeyDown}
      className="flex min-w-40 flex-col p-1 outline-none"
    >
      {items.map((item, i) => {
        const Icon = item.icon
        const danger = item.variant === 'danger'
        return (
          <React.Fragment key={`${item.label}-${i}`}>
            <button
              type="button"
              role={item.checked === undefined ? 'menuitem' : 'menuitemradio'}
              aria-checked={item.checked}
              disabled={item.disabled}
              onClick={(e) => {
                e.stopPropagation()
                onClose()
                item.onClick()
              }}
              className={cn(
                'flex h-7 pointer-coarse:h-11 w-full items-center gap-2 whitespace-nowrap rounded-sm px-2 text-left text-sm transition-colors focus-ring-inset disabled:opacity-50',
                danger
                  ? 'text-danger enabled:hover:bg-danger-subtle focus-visible:bg-danger-subtle'
                  : 'text-text enabled:hover:bg-hover focus-visible:bg-hover'
              )}
            >
              {choices ? (
                <CheckIcon size={12} className={cn('text-accent', !item.checked && 'invisible')} />
              ) : null}
              {Icon ? <Icon className={danger ? undefined : 'text-text-muted'} /> : null}
              {item.label}
              {item.hint ? <span className="ml-auto pl-4 text-xs text-text-muted">{item.hint}</span> : null}
            </button>
            {item.separatorAfter ? <div role="separator" className="-mx-1 my-1 border-t border-border" /> : null}
          </React.Fragment>
        )
      })}
    </div>
  )
}
