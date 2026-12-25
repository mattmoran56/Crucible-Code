import React from 'react'
import { IconButton, PanelHeader } from '../ui'
import { CloseIcon } from '../ui/icons'

/** What App passes to every right-hand panel. */
export interface RightPanelProps {
  onClose: () => void
}

interface FrameProps
  extends RightPanelProps,
    Pick<React.ComponentProps<typeof PanelHeader>, 'title' | 'count' | 'leading' | 'meta' | 'actions'> {
  children: React.ReactNode
}

/** Frame of a right-hand panel: one header with its actions and Close, then the body. */
export function RightPanel({ onClose, actions, children, ...header }: FrameProps) {
  return (
    <section className="flex min-h-0 flex-1 flex-col">
      <PanelHeader
        {...header}
        actions={
          <>
            {actions}
            <IconButton label="Close panel" onClick={onClose}>
              <CloseIcon />
            </IconButton>
          </>
        }
      />
      {children}
    </section>
  )
}
