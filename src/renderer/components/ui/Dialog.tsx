import React, { useId } from 'react'
import { createPortal } from 'react-dom'
import { useFocusTrap } from '../../hooks/useFocusTrap'

interface DialogProps {
  open: boolean
  onClose: () => void
  title: string
  children: React.ReactNode
  /** Action buttons kept in view below the body while it scrolls. */
  footer?: React.ReactNode
  width?: string
}

export function Dialog({ open, onClose, title, children, footer, width = '24rem' }: DialogProps) {
  const titleId = useId()
  const containerRef = useFocusTrap(open)

  if (!open) return null

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/50"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Panel */}
      <div
        ref={containerRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onKeyDown={(e) => {
          if (e.key === 'Escape') onClose()
        }}
        className="relative flex flex-col bg-bg-secondary border border-border shadow-2xl"
        style={{ width, maxHeight: 'calc(100vh - 32px)', padding: '16px 0' }}
      >
        <h2 id={titleId} className="shrink-0 text-sm font-semibold" style={{ padding: '0 20px 8px' }}>
          {title}
        </h2>
        {/* The side padding is inside the scroller so its scrollbar sits at the
            panel edge. The 2px of vertical padding (cancelled by the margin)
            keeps focus rings from being clipped. */}
        <div
          data-testid="dialog-body"
          className="min-h-0 overflow-y-auto"
          style={{ padding: '2px 20px', margin: '-2px 0' }}
        >
          {children}
        </div>
        {footer && (
          <div className="shrink-0" style={{ padding: '16px 20px 0' }}>
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body
  )
}
