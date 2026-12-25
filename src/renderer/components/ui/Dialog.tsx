import React, { useId, useRef } from 'react'
import { createPortal } from 'react-dom'
import { cn } from '../../lib/cn'
import { useFocusTrap } from '../../hooks/useFocusTrap'
import { useLayer } from './layers'

interface DialogProps {
  open: boolean
  onClose: () => void
  /** Sentence case, and says what will happen: "Merge pull request". */
  title: string
  /** One line under the title. */
  description?: React.ReactNode
  children?: React.ReactNode
  /** Action buttons, kept in view below the body while it scrolls. Cancel first, then the action. */
  footer?: React.ReactNode
  width?: string
}

export function Dialog({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  width = '26rem',
}: DialogProps) {
  const titleId = useId()
  const descriptionId = useId()
  const containerRef = useFocusTrap(open)
  const root = useRef<HTMLDivElement>(null)
  useLayer(open, onClose, root)

  if (!open) return null

  return createPortal(
    <div
      ref={root}
      className="fixed inset-0 z-dialog flex items-center justify-center p-4"
      // React events bubble through the portal to the row that rendered this.
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <div className="absolute inset-0 bg-overlay" onClick={onClose} aria-hidden="true" />
      <div
        ref={containerRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        tabIndex={-1}
        className="relative outline-none flex max-w-full animate-pop flex-col rounded-lg border border-border bg-raised shadow-dialog"
        style={{ width, maxHeight: 'calc(100vh - 32px)' }}
      >
        <header className={cn('shrink-0 px-5 pt-4', children ? 'pb-3' : 'pb-4')}>
          <h2 id={titleId} className="text-base font-semibold text-text">
            {title}
          </h2>
          {description ? (
            <p id={descriptionId} className="mt-0.5 text-sm text-text-muted">
              {description}
            </p>
          ) : null}
        </header>
        {/* The padding is inside the scroller so its scrollbar sits at the
            panel edge and focus rings aren't clipped. */}
        {children ? (
          <div data-testid="dialog-body" className="min-h-0 overflow-y-auto px-5 pb-4 pt-0.5 text-sm">
            {children}
          </div>
        ) : null}
        {footer ? (
          <footer className="flex shrink-0 items-center justify-end gap-2 border-t border-border px-5 py-3">
            {footer}
          </footer>
        ) : null}
      </div>
    </div>,
    document.body
  )
}
