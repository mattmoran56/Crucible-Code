import React from 'react'
import type { CreatingSession } from '../../stores/sessionStore'
import { IconButton, Spinner } from '../ui'
import { CloseIcon, CloudIcon, ErrorIcon } from '../ui/icons'
import { SessionRow } from './SessionRow'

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
 * A session the New session dialog handed off, while its branch and worktree
 * are made. Clicking it opens the session once ready; a failure stays here
 * until dismissed.
 */
export function CreatingSessionCard({ creating, onOpen, onDismiss }: Props) {
  if (creating.error) {
    return (
      <SessionRow
        data-testid="creating-session-card"
        name={creating.label}
        label={creating.label}
        tooltip={creating.error}
        indicator={<ErrorIcon size={12} className="text-danger" />}
        detail={
          <span role="status" className="line-clamp-3 break-words text-danger">
            Couldn&apos;t start: {creating.error}
          </span>
        }
        pinActions
        actions={
          <IconButton label="Dismiss" onClick={onDismiss}>
            <CloseIcon />
          </IconButton>
        }
      />
    )
  }
  const phase = PHASE_TEXT[creating.phase]
  return (
    <SessionRow
      data-testid="creating-session-card"
      aria-busy
      name={creating.label}
      label={`${creating.label}, ${phase}`}
      tooltip={creating.openWhenReady ? 'Opens when ready' : 'Click to open it when ready'}
      selected={creating.openWhenReady}
      onClick={onOpen}
      indicator={<Spinner className="text-accent" />}
      detail={
        <>
          <span role="status" className="truncate">
            {phase}
          </span>
          {creating.location === 'cloud' ? (
            <span role="img" aria-label="Cloud" title="Runs in Claude Code on the web" className="flex shrink-0">
              <CloudIcon size={12} />
            </span>
          ) : null}
        </>
      }
    />
  )
}
