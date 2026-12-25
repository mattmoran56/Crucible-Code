import React from 'react'
import type { CloudViewMode } from '../../../shared/cloud-native'
import type { CloudTeleportState, Session } from '../../../shared/types'
import { Badge, Button, DropdownMenu, IconButton, ToggleGroup } from '../ui'
import { BranchIcon, CloudIcon, CopyIcon, ExternalLinkIcon, MoreIcon, TeleportIcon, VoiceIcon } from '../ui/icons'
import { StoredAgentStatus, agentBar, copyId } from '../visual-agent/SessionBar'
import type { CloudAgentPhase, CloudNativeView } from './types'

const VIEWS: { value: CloudViewMode; label: string }[] = [
  { value: 'native', label: 'Native' },
  { value: 'web', label: 'Page' },
]

/** The header's word for a running teleport: follows the run, not just the phase. */
export function teleportPhaseLabel(run: CloudTeleportState | null): string {
  if (run?.claudeSessionId && run.status === 'needs-input') return 'Saved locally'
  switch (run?.status) {
    case 'needs-input':
      return run.waiting === 'first-message' ? 'Waiting for your message' : 'Waiting for you'
    case 'finishing':
    case 'done':
      return 'Opening in Agent view…'
    default:
      return 'Teleporting…'
  }
}

const PHASE_LABEL: Partial<Record<CloudAgentPhase, string>> = {
  creating: 'Starting…',
  'create-failed': 'Not started',
  'create-interrupted': 'Not started',
  'teleport-checking': 'Checking the worktree…',
  'teleport-ended': 'Teleport stopped',
}

interface CloudBarProps {
  session: Session
  phase: CloudAgentPhase
  run: CloudTeleportState | null
  /** The native view, when the tab can show it. */
  native: CloudNativeView | null
  onOpenInBrowser: () => void
  /** Asks first. */
  onTeleport: () => void
  /** Turn voice chat on or off (Session.cloudVoice); shown only when given. */
  onToggleVoice?: () => void
}

/** The cloud tab's one bar: where the session runs, how it is doing, and what to do with it. */
export function CloudBar({ session, phase, run, native, onOpenInBrowser, onTeleport, onToggleVoice }: CloudBarProps) {
  const { cloud } = session
  const teleported = phase === 'teleported' || phase === 'teleport-ended'
  const label = phase === 'teleported' ? teleportPhaseLabel(run) : PHASE_LABEL[phase]
  return (
    <div className={agentBar}>
      <Badge icon={CloudIcon} title={cloud ? `Cloud session ${cloud.sessionId}` : undefined}>
        Cloud
      </Badge>
      {label ? (
        <span role="status" className="min-w-0 truncate text-sm font-medium text-text">
          {label}
        </span>
      ) : native?.decision.view === 'native' ? (
        <StoredAgentStatus agentId={native.agentId} />
      ) : null}
      {session.branchName ? (
        <span
          className="hidden min-w-0 items-center gap-1 text-text-muted @xl:flex"
          title={`The cloud agent commits and pushes to ${session.branchName}`}
          data-testid="cloud-branch"
        >
          <BranchIcon size={12} />
          <code className="truncate font-mono">{session.branchName}</code>
        </span>
      ) : null}

      <span className="ml-auto flex shrink-0 items-center gap-1.5">
        {onToggleVoice ? (
          <Button
            variant={session.cloudVoice ? 'secondary' : 'ghost'}
            size="sm"
            icon={VoiceIcon}
            role="switch"
            aria-checked={!!session.cloudVoice}
            aria-label="Voice chat"
            onClick={onToggleVoice}
            className={session.cloudVoice ? 'text-accent' : undefined}
            data-testid="cloud-voice-toggle"
            title={
              session.cloudVoice
                ? 'Voice chat on: talk to this session. It goes quiet and stops listening while you are in another session; read what you missed when you come back. Click to turn voice chat off'
                : 'Voice chat off. Click to talk to this session by voice'
            }
          >
            Voice
          </Button>
        ) : null}
        {native ? <ToggleGroup label="Cloud session view" options={VIEWS} value={native.wanted} onChange={native.onWanted} /> : null}
        {cloud && !teleported ? (
          <Button
            variant="secondary"
            size="sm"
            icon={TeleportIcon}
            loading={phase === 'teleport-checking'}
            onClick={onTeleport}
            title="Bring this session down to the local worktree and carry on here"
          >
            Teleport
          </Button>
        ) : null}
        {cloud ? (
          <DropdownMenu
            items={[
              { label: 'Open in browser', icon: ExternalLinkIcon, onClick: onOpenInBrowser },
              {
                label: 'Copy cloud session ID',
                icon: CopyIcon,
                onClick: () => void copyId('cloud session ID', cloud.sessionId),
              },
            ]}
          >
            <IconButton label="Cloud session actions">
              <MoreIcon />
            </IconButton>
          </DropdownMenu>
        ) : null}
      </span>
    </div>
  )
}
