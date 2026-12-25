import React, { useCallback, useEffect, useState } from 'react'
import { MenuList, type MenuItem } from './Menu'
import { Popover } from './Popover'

export type ContextMenuItem = MenuItem

interface MenuState {
  x: number
  y: number
  items: MenuItem[]
}

export interface UseContextMenuResult {
  onContextMenu: (e: React.MouseEvent, items: MenuItem[]) => void
  menu: React.ReactNode
}

/** Right-click menu. Render `menu` once and call `onContextMenu` from each row. */
export function useContextMenu(): UseContextMenuResult {
  const [state, setState] = useState<MenuState | null>(null)
  const close = useCallback(() => setState(null), [])

  const onContextMenu = useCallback((e: React.MouseEvent, items: MenuItem[]) => {
    if (items.length === 0) return
    e.preventDefault()
    e.stopPropagation()
    setState({ x: e.clientX, y: e.clientY, items })
  }, [])

  // The point it was opened at means nothing once the page moves.
  useEffect(() => {
    if (!state) return
    window.addEventListener('scroll', close, true)
    window.addEventListener('resize', close)
    return () => {
      window.removeEventListener('scroll', close, true)
      window.removeEventListener('resize', close)
    }
  }, [state, close])

  const menu = state ? (
    <Popover open onClose={close} at={state}>
      <MenuList items={state.items} onClose={close} />
    </Popover>
  ) : null

  return { onContextMenu, menu }
}
