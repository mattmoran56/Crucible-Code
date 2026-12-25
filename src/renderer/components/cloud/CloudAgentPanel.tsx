// The Agent tab for a cloud session: one bar and at most one notice over, in
// turn: the `claude --cloud` terminal that creates the cloud session, the
// session itself (natively in the visual agent's view, or the embedded
// claude.ai/code page; lib/cloudView picks), and, while teleporting, the
// progress view over the `claude --teleport` PTY (TeleportProgress). Once the
// conversation is local the Agent tab becomes the local visual agent.

import React, { useState } from 'react'
import type { CloudTeleportState, Session } from '../../../shared/types'
import type { VisualAgentEvent } from '../../../shared/visual-agent'
import { cn } from '../../lib/cn'
import { TerminalView } from '../terminal/TerminalView'
import { VisualAgentPanel } from '../visual-agent/VisualAgentPanel'
import { ConfirmDialog } from '../ui'
import { CloudBar } from './CloudBar'
import { CloudVoiceBar, type CloudVoiceBarProps } from './CloudVoiceBar'
import { CloudNotices, type CloudNoticesProps } from './CloudNotices'
import { CloudWebView } from './CloudWebView'
import { TeleportProgress } from './TeleportProgress'
import type { CloudAgentPhase } from './types'

export type { BranchNotice, CloudAgentPhase, CloudNativeView } from './types'

export interface CloudAgentPanelProps extends Omit<CloudNoticesProps, 'onTeleportAgain' | 'onOpenInBrowser'> {
  session: Session
  visible: boolean
  phase: CloudAgentPhase
  /** The PTY to show: a create, a teleport, or the still-attached CLI. */
  terminalId: string | null
  /** The main process's teleport run (steps, needs-input, done/failed). */
  teleportRun?: CloudTeleportState | null
  /** Close the teleport PTY now and open the conversation in the Agent view. */
  onFinishTeleport?: () => void
  onOpenInBrowser: () => void
  /** Called once the user has confirmed. */
  onTeleport: () => void
  /** Force the real <webview> (tests) or its stub (stories). */
  embedWebview?: boolean
  /** Turn voice chat on or off for this session (Session.cloudVoice). */
  onToggleVoice?: () => void
  /** A voice session's call, mirrored over its native view; the call runs in the hidden page. */
  voice?: (CloudVoiceBarProps & { turns?: readonly VisualAgentEvent[] }) | null
}

export function CloudAgentPanel({
  session,
  visible,
  terminalId,
  teleportRun = null,
  onFinishTeleport,
  onOpenInBrowser,
  onTeleport,
  embedWebview,
  onToggleVoice,
  voice,
  native,
  notice,
  teleportIncomplete,
  ...notices
}: CloudAgentPanelProps) {
  const [confirming, setConfirming] = useState(false)
  const { cloud } = session
  const { phase } = notices
  const teleported = phase === 'teleported' || phase === 'teleport-ended'
  const inCloud = !!cloud && !teleported
  // The native view, unless a terminal is up in its place.
  const view = inCloud && !terminalId ? native : null
  const askTeleport = () => setConfirming(true)

  return (
    <div
      className={cn('relative flex min-h-0 flex-1 flex-col overflow-hidden bg-bg text-text', !visible && 'hidden')}
      data-testid="cloud-agent-panel"
    >
      <CloudBar
        session={session}
        phase={phase}
        run={teleportRun}
        native={view ?? null}
        onOpenInBrowser={onOpenInBrowser}
        onTeleport={askTeleport}
        onToggleVoice={inCloud && !terminalId ? onToggleVoice : undefined}
      />
      <CloudNotices
        {...notices}
        native={view}
        notice={teleported ? null : notice}
        teleportIncomplete={teleportIncomplete && !teleported}
        onOpenInBrowser={cloud ? onOpenInBrowser : undefined}
        onTeleportAgain={askTeleport}
      />

      {terminalId && teleported ? (
        <TeleportProgress
          run={teleportRun}
          terminalId={terminalId}
          sessionId={session.id}
          sessionName={session.name}
          visible={visible}
          onFinish={onFinishTeleport}
        />
      ) : terminalId ? (
        <div className="relative min-h-0 flex-1">
          <TerminalView terminalId={terminalId} sessionId={session.id} sessionName={session.name} visible={visible} />
        </div>
      ) : inCloud && view?.decision.view === 'native' ? (
        // The composer is the only writer while it is shown; the page is hidden
        // (a voice session's page stays loaded behind it and carries the call).
        <>
          {voice && session.cloudVoice ? <CloudVoiceBar {...voice} /> : null}
          <VisualAgentPanel
            agentId={view.agentId}
            startOptions={view.startOptions}
            visible={visible}
            extraEvents={session.cloudVoice ? voice?.turns : undefined}
          />
        </>
      ) : inCloud ? (
        // The page goes away (and its guest is torn down) once teleported.
        <CloudWebView sessionId={session.id} url={cloud.url} visible={visible} embed={embedWebview} />
      ) : null}

      <ConfirmDialog
        open={confirming}
        onClose={() => setConfirming(false)}
        action="Teleport session"
        variant="primary"
        onConfirm={onTeleport}
      >
        It comes down to your machine and continues in{' '}
        <code className="break-all font-mono text-xs">{session.worktreePath}</code>
      </ConfirmDialog>
    </div>
  )
}
