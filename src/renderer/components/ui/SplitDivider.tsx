import React from 'react'

interface SplitDividerProps {
  /** Accessible name: what it resizes. */
  label: string
  title: string
  /** aria-valuenow/min/max, in whatever unit the split uses. */
  value: number
  min: number
  max?: number
  /** The split both sides sit in. */
  container: React.RefObject<HTMLDivElement | null>
  /** The panel on the right is now this wide, of `total`. */
  onResize: (width: number, total: number) => void
  /** Arrow keys: 1 widens the panel on the right, -1 narrows it. */
  onStep: (direction: 1 | -1) => void
  onReset: () => void
  onDragging: (dragging: boolean) => void
  testId: string
}

/** The divider beside a panel on the right: drags, steps with the arrow keys, resets on double-click. */
export function SplitDivider({
  label,
  title,
  value,
  min,
  max,
  container,
  onResize,
  onStep,
  onReset,
  onDragging,
  testId,
}: SplitDividerProps) {
  const onPointerDown = (e: React.PointerEvent): void => {
    if (e.button !== 0) return
    const box = container.current?.getBoundingClientRect()
    if (!box || box.width <= 0) return
    e.preventDefault()
    onDragging(true)
    const move = (ev: PointerEvent): void => onResize(box.right - ev.clientX, box.width)
    const up = (): void => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
      onDragging(false)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
  }

  const onKeyDown = (e: React.KeyboardEvent): void => {
    // The panel is on the right: moving the divider left widens it.
    if (e.key === 'ArrowLeft') onStep(1)
    else if (e.key === 'ArrowRight') onStep(-1)
    else if (e.key === 'Home' || e.key === 'Enter') onReset()
    else return
    e.preventDefault()
  }

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={label}
      aria-valuenow={Math.round(value)}
      aria-valuemin={min}
      aria-valuemax={max}
      tabIndex={0}
      title={title}
      onPointerDown={onPointerDown}
      onDoubleClick={onReset}
      onKeyDown={onKeyDown}
      className="group relative z-sticky -mx-1 w-2 shrink-0 cursor-col-resize outline-none"
      data-testid={testId}
    >
      <span
        aria-hidden="true"
        className="absolute inset-y-0 left-1/2 w-0.5 -translate-x-1/2 transition-colors group-hover:bg-accent group-focus-visible:bg-accent"
      />
    </div>
  )
}
