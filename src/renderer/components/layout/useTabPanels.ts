import { useEffect, useMemo, useRef, type RefObject } from 'react'
import { isDynamicTab, type WorkspaceColumn, type WorkspaceTab } from '../../stores/workspaceLayoutStore'

function createPanel(tab: WorkspaceTab): HTMLDivElement {
  const el = document.createElement('div')
  // Scrolls sideways when its column is narrower than the panel can go, rather than spilling over what is beside it.
  el.className = 'absolute inset-0 flex min-h-0 flex-col overflow-x-auto overflow-y-hidden'
  el.dataset.panelTarget = tab
  return el
}

/**
 * An element per tab to portal that tab's panel into, moved between columns
 * as the layout changes. The panels themselves never unmount, which keeps
 * terminals, scroll positions and drafts alive. Hidden ones keep their size,
 * so a terminal doesn't reflow when it is shown again.
 */
export function useTabPanels(
  columns: WorkspaceColumn[],
  container: RefObject<HTMLElement | null>,
  coreTabs: readonly WorkspaceTab[]
) {
  const panels = useRef(new Map<WorkspaceTab, HTMLDivElement>())
  const dynamicTabs = useMemo(() => columns.flatMap((c) => c.tabs).filter(isDynamicTab), [columns])

  // While rendering, so a new tab's panel portals in on the render that adds it.
  for (const tab of [...coreTabs, ...dynamicTabs]) {
    if (!panels.current.has(tab)) panels.current.set(tab, createPanel(tab))
  }

  useEffect(() => {
    for (const [tab, el] of panels.current) {
      if (isDynamicTab(tab) && !dynamicTabs.includes(tab)) {
        el.remove()
        panels.current.delete(tab)
      }
    }
  }, [dynamicTabs])

  useEffect(() => {
    if (!container.current) return
    const show = (el: HTMLElement, shown: boolean) => {
      el.style.visibility = shown ? 'visible' : 'hidden'
      el.style.pointerEvents = shown ? 'auto' : 'none'
      el.style.zIndex = shown ? '1' : '0'
    }
    for (const el of panels.current.values()) show(el, false)
    for (const col of columns) {
      const slot = container.current.querySelector(`[data-column-id="${col.id}"] [data-column-content]`)
      for (const tab of col.tabs) {
        const el = panels.current.get(tab)
        if (!slot || !el) continue
        show(el, tab === col.activeTab)
        slot.appendChild(el)
      }
    }
  }, [columns, container])

  return { panelFor: (tab: WorkspaceTab) => panels.current.get(tab)!, dynamicTabs }
}
