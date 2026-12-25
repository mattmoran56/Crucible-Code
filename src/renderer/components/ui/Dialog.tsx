import React, { useEffect, useId, useRef } from 'react'
import { createPortal } from 'react-dom'
import { useFocusTrap } from '../../hooks/useFocusTrap'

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

// Open dialogs, oldest first. Escape belongs to the last one only.
const stack: symbol[] = []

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
  const containerRef = useFocusTrap(open)
  const close = useRef(onClose)
  close.current = onClose

  // On the document, not the panel: focus can leave the panel (a click on
  // plain text blurs to body) and Escape must still work. Stopping it here
  // keeps the page behind, which may close itself on Escape, open.
  useEffect(() => {
    if (!open) return
    const id = Symbol('dialog')
    stack.push(id)
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || stack[stack.length - 1] !== id) return
      // An open menu inside the dialog closes first.
      if (document.querySelector('[data-popover]')) return
      e.stopPropagation()
      close.current()
    }
    document.addEventListener('keydown', onKey, true)
    return () => {
      document.removeEventListener('keydown', onKey, true)
      stack.splice(stack.indexOf(id), 1)
    }
  }, [open])

  if (!open) return null

  return createPortal(
    <div className="fixed inset-0 z-dialog flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-overlay" onClick={onClose} aria-hidden="true" />
      <div
        ref={containerRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="relative flex max-w-full animate-pop flex-col rounded-lg border border-border bg-bg-secondary shadow-dialog"
        style={{ width, maxHeight: 'calc(100vh - 32px)' }}
      >
        <header className="flex shrink-0 items-start gap-3 px-5 pb-3 pt-4">
          <div className="min-w-0 flex-1">
            <h2 id={titleId} className="text-base font-semibold text-text">
              {title}
            </h2>
            {description ? <p className="mt-0.5 text-sm text-text-muted">{description}</p> : null}
          </div>
        </header>
        {/* The padding is inside the scroller so its scrollbar sits at the
            panel edge and focus rings aren't clipped. */}
        <div data-testid="dialog-body" className="min-h-0 overflow-y-auto px-5 pb-4 pt-0.5 text-sm">
          {children}
        </div>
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
