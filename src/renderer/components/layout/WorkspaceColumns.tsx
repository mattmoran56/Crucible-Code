import React, { useEffect, useRef, useState, type RefObject } from 'react'
import { useWorkspaceLayoutStore } from '../../stores/workspaceLayoutStore'
import { ResizeHandle } from '../ui'
import { ColumnPanel, type DropPoint } from './WorkspaceColumn'

const MIN_WIDTH = 200

type Shared = Pick<
  React.ComponentProps<typeof ColumnPanel>,
  | 'disabledTabs'
  | 'disabledTooltip'
  | 'onAddDynamicTab'
  | 'onCloseDynamicTab'
  | 'badge'
  | 'tabStatus'
  | 'onTabStatusClear'
>

/** The workspace's columns side by side, with handles to resize them. */
export function WorkspaceColumns({ containerRef, ...shared }: Shared & { containerRef: RefObject<HTMLDivElement | null> }) {
  const { columns, splitRight, canSplit, setColumnFlex } = useWorkspaceLayoutStore()
  const [dragOver, setDragOver] = useState<DropPoint | null>(null)
  const stopResize = useRef<(() => void) | null>(null)
  useEffect(() => () => stopResize.current?.(), [])

  const startResize = (e: React.MouseEvent, leftId: string, rightId: string) => {
    e.preventDefault()
    const width = (id: string) =>
      containerRef.current?.querySelector<HTMLElement>(`[data-column-id="${id}"]`)?.offsetWidth ?? 0
    const startX = e.clientX
    const startLeft = width(leftId)
    const total = startLeft + width(rightId)

    const onMove = (ev: MouseEvent) => {
      const left = Math.max(MIN_WIDTH, Math.min(total - MIN_WIDTH, startLeft + ev.clientX - startX))
      setColumnFlex(leftId, left)
      setColumnFlex(rightId, total - left)
    }
    const stop = () => {
      stopResize.current = null
      document.removeEventListener('mousemove', onMove)
      document.removeEventListener('mouseup', stop)
      document.body.style.cursor = ''
      document.body.style.userSelect = ''
    }
    stopResize.current = stop
    document.body.style.cursor = 'col-resize'
    document.body.style.userSelect = 'none'
    document.addEventListener('mousemove', onMove)
    document.addEventListener('mouseup', stop)
  }

  return (
    <div ref={containerRef} className="relative flex min-h-0 min-w-0 flex-1">
      {columns.map((col, i) => (
        <React.Fragment key={col.id}>
          {i > 0 ? (
            <ResizeHandle direction="horizontal" onMouseDown={(e) => startResize(e, columns[i - 1].id, col.id)} />
          ) : null}
          <ColumnPanel
            column={col}
            canClose={columns.length > 1}
            canSplit={canSplit()}
            onSplit={splitRight}
            dragOverInfo={dragOver}
            setDragOverInfo={setDragOver}
            {...shared}
          />
        </React.Fragment>
      ))}
    </div>
  )
}
