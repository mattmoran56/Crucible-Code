import React from 'react'
import type { CreatingSession } from '../../stores/sessionStore'

const PHASE_TEXT: Record<CreatingSession['phase'], string> = {
  naming: 'Naming from the task…',
  branch: 'Creating branch…',
  starting: 'Starting session…',
}

interface Props {
  creating: CreatingSession
  /** Open the session as soon as it is ready. */
  onOpen: () => void
  onDismiss: () => void
}

/**
 * A session the New Session dialog handed off, while its branch and worktree
 * are made. Clicking it opens the session once ready; a failure stays here
 * until dismissed.
 */
export function CreatingSessionCard({ creating, onOpen, onDismiss }: Props) {
  const failed = !!creating.error
  return (
    <div
      role={failed ? undefined : 'button'}
      tabIndex={failed ? undefined : 0}
      aria-busy={!failed}
      data-testid="creating-session-card"
      onClick={failed ? undefined : onOpen}
      onKeyDown={(e) => {
        if (!failed && (e.key === 'Enter' || e.key === ' ')) onOpen()
      }}
      title={failed ? creating.error : creating.openWhenReady ? 'Opens when ready' : 'Click to open it when ready'}
      className={`w-full text-left text-xs relative focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-inset ${
        creating.openWhenReady && !failed ? 'bg-accent/10' : 'hover:bg-bg-tertiary'
      }`}
      style={{ padding: '8px 12px' }}
    >
      <div className="flex items-center gap-2">
        <div className="font-medium truncate flex-1 text-text">{creating.label}</div>
        {failed ? (
          <button
            type="button"
            aria-label="Dismiss"
            onClick={(e) => {
              e.stopPropagation()
              onDismiss()
            }}
            className="shrink-0 text-text-muted hover:text-text"
          >
            ×
          </button>
        ) : (
          <svg className="shrink-0 w-3 h-3 text-accent animate-spin" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <circle cx="8" cy="8" r="6" stroke="currentColor" strokeWidth="2" opacity="0.25" />
            <path d="M14 8a6 6 0 0 0-6-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
        )}
      </div>
      <div className={`text-[10px] mt-1 truncate ${failed ? 'text-danger' : 'text-text-muted'}`} role="status">
        {failed ? `Couldn't start: ${creating.error}` : `${PHASE_TEXT[creating.phase]}${creating.location === 'cloud' ? ' · Cloud' : ''}`}
      </div>
    </div>
  )
}
