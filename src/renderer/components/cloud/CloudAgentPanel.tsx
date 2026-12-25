// The Agent tab for a cloud session: a slim toolbar (styled like the visual
// agent's session bar) over, in turn: the `claude --cloud` terminal that
// creates the cloud session, the session itself — natively in the visual
// agent's view, or the embedded claude.ai/code page (lib/cloudView picks) —
// and, while teleporting, the progress view over the `claude --teleport` PTY
// (TeleportProgress). Once the conversation is local the Agent tab becomes
// the local visual agent.

import React, { useState } from 'react'
import type { CloudViewMode } from '../../../shared/cloud-native'
import type { CloudTeleportState, Session } from '../../../shared/types'
import type { VisualAgentEvent, VisualAgentStartOptions } from '../../../shared/visual-agent'
import { shortCloudId, type CloudNotice } from '../../../shared/cloud-session'
import { cn } from '../../lib/cn'
import type { CloudViewBanner, CloudViewDecision } from '../../lib/cloudView'
import { TerminalView } from '../terminal/TerminalView'
import { Mic, Spinner, VoiceWave } from '../visual-agent/icons'
import type { VoiceCallState } from '../../stores/cloudVoiceStore'
import { VisualAgentPanel } from '../visual-agent/VisualAgentPanel'
import { CloudWebView } from './CloudWebView'
import { TeleportProgress } from './TeleportProgress'
import { BranchIcon, CloudIcon, ExternalIcon, TeleportIcon } from './icons'

/** Teleport checked out a different branch than the one the app created. */
export interface BranchNotice {
  /** The branch the app created for the cloud session. */
  expected: string
  /** The branch the worktree is on after the teleport (now session.branchName). */
  actual: string
}

export type CloudAgentPhase =
  /** `claude --cloud <task>` is running in the terminal; no session id yet. */
  | 'creating'
  /** The create CLI exited (or the push failed) without a session id. */
  | 'create-failed'
  /** A pending session with no create run (the app restarted mid-create). */
  | 'create-interrupted'
  /** The embedded claude.ai/code page is shown. */
  | 'web'
  /** Checking the worktree before a teleport. */
  | 'teleport-checking'
  /** The worktree has changes; teleport refused. */
  | 'teleport-blocked'
  /** `claude --teleport <id>` is pulling the session down (progress view over its PTY). */
  | 'teleported'
  /** The teleport ended before the conversation was local; see `error`. */
  | 'teleport-ended'
  /** Something failed; see `error`. */
  | 'error'

const BAR_BTN =
  'inline-flex items-center gap-1 rounded-md border border-transparent px-1.5! py-[2px]! text-[11px] text-text-muted transition-colors hover:border-border hover:text-text focus:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-50 disabled:pointer-events-none'

const TELEPORT_BTN =
  'inline-flex items-center gap-1 rounded-md border border-accent/60 bg-accent/10 px-2! py-[2px]! text-[11px] font-medium text-accent transition-colors hover:bg-accent/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-50 disabled:pointer-events-none'

/** The session's cloud agent and how its tab shows it (CloudAgentHost). */
export interface CloudNativeView {
  agentId: string
  startOptions: VisualAgentStartOptions
  decision: CloudViewDecision
  /** What the toolbar toggle shows: this session's choice, else the setting. */
  wanted: CloudViewMode
  onWanted: (mode: CloudViewMode) => void
  /** Ask the agent to try claude.ai again (after unsupported, a sign-in). */
  onRetryNative: () => void
  /** Show the browser check (the page) in the tab. */
  onOpenCheck: () => void
  onCloseCheck: () => void
}

const VIEW_TOGGLE: { value: CloudViewMode; label: string; title: string }[] = [
  { value: 'native', label: 'Native', title: 'Show this session in the Agent view' },
  { value: 'web', label: 'Page', title: 'Show the claude.ai page for this session' },
]

export interface CloudAgentPanelProps {
  session: Session
  visible: boolean
  phase: CloudAgentPhase
  /** The teleport PTY, once a teleport is running. */
  terminalId: string | null
  /** The main process's teleport run (steps, needs-input, done/failed). */
  teleportRun?: CloudTeleportState | null
  /** Close the teleport PTY now and open the conversation in the Agent view. */
  onFinishTeleport?: () => void
  error?: string | null
  dirtyFiles?: string[]
  onOpenInBrowser: () => void
  /** Called once the user has confirmed. */
  onTeleport: () => void
  /** Dismiss an error and go back to the embedded page. */
  onDismissError: () => void
  /**
   * After the teleport ends: close it. The Agent tab resumes the conversation
   * locally if Claude saved it, else the session goes back to the cloud.
   */
  onOpenLocally?: () => void
  /** An earlier teleport was abandoned before anything was saved locally. */
  teleportIncomplete?: boolean
  /** Hide the incomplete-teleport notice. */
  onDismissIncomplete?: () => void
  branchNotice?: BranchNotice | null
  /** Delete the now-unused branch the app created (local + origin). Resolves to a status line. */
  onCleanupBranch?: (branch: string) => Promise<string>
  /** Force the real <webview> (tests) or its stub (stories). */
  embedWebview?: boolean
  /** create-failed: Claude was cancelled after sending the request, so a session may exist. */
  mayExist?: boolean
  /** Start the interactive create again. */
  onRetryCreate?: () => void
  /** Open claude.ai/code (the session list). */
  onOpenCloudHome?: () => void
  /** Remove the pending session (worktree, branch). Offered while it has no cloud session. */
  onDeleteSession?: () => Promise<void> | void
  /** The create CLI is still running after the session was created. */
  cliAttached?: boolean
  /** Whether the attached CLI's terminal is shown instead of the page. */
  showingCli?: boolean
  onToggleCli?: () => void
  /** End the local CLI (the cloud session keeps running). */
  onCloseCli?: () => void
  /** The latest notification the session's claude.ai page raised, relayed into Crucible. */
  notice?: CloudNotice | null
  /** Hide the notice. */
  onDismissNotice?: () => void
  /** The native view; without it the tab shows the claude.ai page. */
  native?: CloudNativeView | null
  /** Turn voice chat on or off for this session (Session.cloudVoice). */
  onToggleVoice?: () => void
  /** The voice bar above the native view of a voice session; the call runs in the hidden page. */
  voice?: CloudVoiceBarProps | null
}

export interface CloudVoiceBarProps {
  /** The call as last read from the page; null until it has been read. */
  call: VoiceCallState | null
  /** The call's spoken turns as transcript events, for the native view. */
  turns?: readonly VisualAgentEvent[]
  onStart: () => void
  onEnd: () => void
  onToggleMic: () => void
}

const formatNoticeTime = (at: number): string =>
  new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })

export function CloudAgentPanel({
  session,
  visible,
  phase,
  terminalId,
  teleportRun,
  onFinishTeleport,
  error,
  dirtyFiles,
  onOpenInBrowser,
  onTeleport,
  onDismissError,
  onOpenLocally,
  teleportIncomplete,
  onDismissIncomplete,
  branchNotice,
  onCleanupBranch,
  embedWebview,
  mayExist,
  onRetryCreate,
  onOpenCloudHome,
  onDeleteSession,
  cliAttached,
  showingCli,
  onToggleCli,
  onCloseCli,
  notice,
  onDismissNotice,
  native,
  onToggleVoice,
  voice,
}: CloudAgentPanelProps) {
  const [confirming, setConfirming] = useState(false)
  const cloud = session.cloud
  const teleported = phase === 'teleported' || phase === 'teleport-ended'
  const canTeleport = !teleported && phase !== 'teleport-checking' && !!cloud

  return (
    <div
      className={cn('relative flex min-h-0 flex-1 flex-col overflow-hidden bg-bg text-text', !visible && 'hidden')}
      data-testid="cloud-agent-panel"
    >
      <div className="flex h-8 shrink-0 items-center gap-2.5 border-b border-border bg-bg-secondary px-3! text-[11px]">
        <span className="flex items-center gap-1.5 font-medium text-text">
          <CloudIcon size={13} className={teleported ? 'text-text-muted' : 'text-accent'} />
          {teleported ? (
            <span className="rounded-full border border-border px-1.5! text-[10px] text-text-muted">Teleported · Local</span>
          ) : (
            <span className="rounded-full border border-accent/50 bg-accent/10 px-1.5! text-[10px] text-accent">Cloud</span>
          )}
        </span>
        {cloud ? (
          <>
            <span className="text-text-muted" aria-hidden="true">
              ·
            </span>
            <code className="font-mono text-[10.5px] text-text-muted" title={`Cloud session ${cloud.sessionId}`}>
              {shortCloudId(cloud.sessionId)}
            </code>
          </>
        ) : null}
        {session.branchName ? (
          <span
            className="flex min-w-0 items-center gap-1 text-text-muted"
            title={`The cloud agent commits and pushes to ${session.branchName}`}
            data-testid="cloud-branch"
          >
            <BranchIcon size={11} />
            <code className="truncate font-mono text-[10.5px]">{session.branchName}</code>
          </span>
        ) : null}
        <PhaseLabel phase={phase} run={teleportRun ?? null} />

        <span className="flex-1" />

        {onToggleVoice && cloud && !teleported && !terminalId ? (
          <VoiceToggle on={!!session.cloudVoice} onToggle={onToggleVoice} />
        ) : null}
        {native && cloud && !teleported && !terminalId ? <ViewToggle value={native.wanted} onChange={native.onWanted} /> : null}
        {cloud ? (
          <button type="button" onClick={onOpenInBrowser} className={BAR_BTN} title={cloud.url}>
            <ExternalIcon size={11} /> Open in browser
          </button>
        ) : null}
        {confirming ? (
          <span className="flex items-center gap-1" role="group" aria-label="Confirm teleport">
            <span className="text-text" title={session.worktreePath}>
              Bring this session down to your machine? It will continue locally in{' '}
              <code className="font-mono text-[10.5px]">{session.worktreePath}</code>
            </span>
            <button
              type="button"
              autoFocus
              onClick={() => {
                setConfirming(false)
                onTeleport()
              }}
              className={TELEPORT_BTN}
            >
              Teleport
            </button>
            <button type="button" onClick={() => setConfirming(false)} className={BAR_BTN}>
              Cancel
            </button>
          </span>
        ) : !teleported && cloud ? (
          <button
            type="button"
            onClick={() => setConfirming(true)}
            disabled={!canTeleport}
            className={TELEPORT_BTN}
            title="Pull this session down to the local worktree and continue it here"
          >
            {phase === 'teleport-checking' ? <Spinner /> : <TeleportIcon size={12} />} Teleport
          </button>
        ) : null}
      </div>

      <Banner
        phase={phase}
        error={error}
        dirtyFiles={dirtyFiles}
        onOpenInBrowser={cloud ? onOpenInBrowser : undefined}
        onDismissError={onDismissError}
        onOpenLocally={onOpenLocally}
        mayExist={mayExist}
        onRetryCreate={onRetryCreate}
        onOpenCloudHome={onOpenCloudHome}
        onDeleteSession={onDeleteSession}
      />
      {teleportIncomplete && !teleported && !confirming ? (
        <div
          role="status"
          className="flex shrink-0 items-center gap-2 border-b border-accent/50 bg-accent/10 px-3! py-1.5! text-[11.5px] text-text"
          data-testid="teleport-incomplete"
        >
          <span className="min-w-0 flex-1">
            Teleport didn't finish — nothing was saved locally. The session is still in the cloud.
          </span>
          <button type="button" onClick={() => setConfirming(true)} disabled={!canTeleport} className={TELEPORT_BTN}>
            <TeleportIcon size={12} /> Teleport again
          </button>
          {onDismissIncomplete ? (
            <button type="button" onClick={onDismissIncomplete} className={BAR_BTN}>
              Dismiss
            </button>
          ) : null}
        </div>
      ) : null}
      {notice && !teleported ? (
        <div
          role="status"
          className={cn(
            'flex shrink-0 items-center gap-2 border-b px-3! py-1.5! text-[11.5px] text-text',
            notice.kind === 'completed' ? 'border-success/50 bg-success/10' : 'border-warning/50 bg-warning/10',
          )}
          data-testid="cloud-notice"
        >
          <span className="min-w-0 flex-1 truncate" title={notice.body || notice.title}>
            <span className="font-medium">{notice.title || 'Claude Code on the web'}</span>
            {notice.body ? <span className="text-text-muted"> — {notice.body}</span> : null}
          </span>
          <span className="shrink-0 text-[10.5px] text-text-muted tabular-nums">{formatNoticeTime(notice.at)}</span>
          {onDismissNotice ? (
            <button type="button" onClick={onDismissNotice} className={BAR_BTN}>
              Dismiss
            </button>
          ) : null}
        </div>
      ) : null}
      {cliAttached ? (
        <div
          role="status"
          className="flex shrink-0 items-center gap-2 border-b border-border bg-bg-secondary px-3! py-1! text-[11px] text-text-muted"
          data-testid="cloud-cli-attached"
        >
          <span className="min-w-0 flex-1">
            Local CLI still attached to this cloud session. Closing it leaves the session running in the cloud.
          </span>
          {onToggleCli ? (
            <button type="button" onClick={onToggleCli} className={BAR_BTN}>
              {showingCli ? 'Show claude.ai' : 'Show terminal'}
            </button>
          ) : null}
          {onCloseCli ? (
            <button type="button" onClick={onCloseCli} className={BAR_BTN}>
              Close
            </button>
          ) : null}
        </div>
      ) : null}
      {branchNotice ? <BranchNoticeBar notice={branchNotice} onCleanup={onCleanupBranch} /> : null}
      {native?.decision.banner && cloud && !teleported && !terminalId ? (
        <NativeBanner banner={native.decision.banner} view={native} />
      ) : null}

      {terminalId && teleported ? (
        <TeleportProgress
          run={teleportRun ?? null}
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
      ) : cloud && !teleported && native?.decision.view === 'native' ? (
        // The composer is the only writer while it is shown; the page is hidden
        // (a voice session's page stays loaded behind it and carries the call).
        <>
          {voice && session.cloudVoice ? <VoiceBar {...voice} /> : null}
          <VisualAgentPanel
            agentId={native.agentId}
            startOptions={native.startOptions}
            visible={visible}
            extraEvents={session.cloudVoice ? voice?.turns : undefined}
          />
        </>
      ) : cloud && !teleported ? (
        // The page goes away (and its guest is torn down) once teleported.
        <CloudWebView sessionId={session.id} url={cloud.url} visible={visible} embed={embedWebview} />
      ) : (
        <div className="relative min-h-0 flex-1" />
      )}
    </div>
  )
}

/**
 * The native view's voice call controls: claude.ai's voice mode runs in the
 * session's hidden page, so its state and buttons are mirrored here.
 */
export function VoiceBar({ call, onStart, onEnd, onToggleMic }: Omit<CloudVoiceBarProps, 'turns'>) {
  const inCall = !!call?.inCall
  const muted = call?.micOn === false
  const status = !call ? 'Connecting to voice…' : inCall ? (muted ? 'Microphone off' : call.status ?? 'In call') : 'Not in a call'
  return (
    <div
      role="status"
      aria-label="Voice call"
      className="flex shrink-0 items-center gap-2 border-b border-border bg-bg-secondary px-3! py-1! text-[11px]"
      data-testid="cloud-voice-bar"
      data-in-call={inCall ? 'true' : 'false'}
    >
      <VoiceWave size={12} className={cn(inCall && !muted ? 'animate-pulse text-accent' : 'text-text-muted')} />
      <span className="font-medium text-text">Voice</span>
      <span className="text-text-muted" data-testid="cloud-voice-status">
        {status}
      </span>
      {inCall && (call?.heard || call?.saying) ? (
        <span className="min-w-0 truncate text-text" data-testid="cloud-voice-live" title={(call.heard ?? call.saying) ?? undefined}>
          · {call.heard ? `You: ${call.heard}` : `Claude: ${call.saying}`}
        </span>
      ) : null}
      {inCall && call?.hint ? (
        <span className="min-w-0 truncate text-warning" title={call.hint}>
          · {call.hint}
        </span>
      ) : null}
      <span className="flex-1" />
      {inCall ? (
        <>
          <button
            type="button"
            onClick={onToggleMic}
            aria-pressed={muted}
            className={cn(BAR_BTN, muted && 'border-warning/60 text-warning')}
            title={muted ? 'Turn the microphone back on' : 'Turn the microphone off (the call stays up)'}
          >
            <Mic size={11} /> {muted ? 'Unmute' : 'Mute'}
          </button>
          <button type="button" onClick={onEnd} className={BAR_BTN} title="End the voice call (the session keeps running)">
            End call
          </button>
        </>
      ) : call ? (
        <button type="button" onClick={onStart} className={BAR_BTN} title="Start talking to this session">
          <VoiceWave size={11} /> Start call
        </button>
      ) : null}
    </div>
  )
}

/** The toolbar's voice chat switch for this session. */
function VoiceToggle({ on, onToggle }: { on: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label="Voice chat"
      title={
        on
          ? 'Voice chat on: talk to this session. It goes quiet and stops listening while you are in another session; read what you missed when you come back. Click to turn voice chat off'
          : 'Voice chat off. Click to talk to this session by voice'
      }
      onClick={onToggle}
      data-testid="cloud-voice-toggle"
      className={cn(
        'inline-flex items-center gap-1 rounded-md border px-1.5! py-[1px]! text-[10.5px] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent',
        on ? 'border-accent/60 bg-accent/15 text-text' : 'border-border text-text-muted hover:text-text',
      )}
    >
      <VoiceWave size={10} className={on ? 'text-accent' : undefined} /> Voice
    </button>
  )
}

/** The toolbar's "Native | Page" switch for this session. */
function ViewToggle({ value, onChange }: { value: CloudViewMode; onChange: (mode: CloudViewMode) => void }) {
  return (
    <span className="inline-flex overflow-hidden rounded-md border border-border" role="radiogroup" aria-label="Cloud session view">
      {VIEW_TOGGLE.map((option) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={value === option.value}
          title={option.title}
          onClick={() => onChange(option.value)}
          className={cn(
            'px-1.5! py-[1px]! text-[10.5px] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent',
            value === option.value ? 'bg-accent/15 text-text' : 'text-text-muted hover:text-text',
          )}
        >
          {option.label}
        </button>
      ))}
    </span>
  )
}

/** Why the native view isn't (fully) working right now, and what to do. */
function NativeBanner({ banner, view }: { banner: CloudViewBanner; view: CloudNativeView }) {
  let body: React.ReactNode
  let action: React.ReactNode = null
  let tone: 'warning' | 'muted' = 'warning'
  switch (banner.kind) {
    case 'unsupported':
      body = (
        <>
          Couldn&apos;t read this session natively <span className="text-text-muted">({banner.reason})</span> — showing the
          claude.ai page.
        </>
      )
      action = (
        <button type="button" onClick={view.onRetryNative} className={BAR_BTN}>
          Try native again
        </button>
      )
      break
    case 'signed-out':
      body = "Sign in to claude.ai below. The native view comes back once you're signed in."
      break
    case 'challenge-checking':
      tone = 'muted'
      body = (
        <span className="flex items-center gap-1.5">
          <Spinner className="size-2.5 text-accent" /> claude.ai is running a browser check. This view catches up once it
          clears.
        </span>
      )
      break
    case 'challenge-ask':
      body = 'claude.ai wants a quick browser check before this view can update.'
      action = (
        <button type="button" onClick={view.onOpenCheck} className={TELEPORT_BTN}>
          Open the check
        </button>
      )
      break
    case 'challenge-open':
      body = 'Pass the browser check below. The native view comes back once it clears.'
      action = (
        <button type="button" onClick={view.onCloseCheck} className={BAR_BTN}>
          Back to native
        </button>
      )
      break
    case 'reconnecting':
      tone = 'muted'
      body = (
        <span className="flex items-center gap-1.5" title={banner.message}>
          <Spinner className="size-2.5 text-text-muted" /> Reconnecting to claude.ai…
        </span>
      )
      break
  }
  return (
    <div
      role="status"
      className={cn(
        'flex shrink-0 items-center gap-2 border-b px-3! py-1! text-[11.5px]',
        tone === 'warning' ? 'border-warning/50 bg-warning/10 text-text' : 'border-border bg-bg-secondary text-text-muted',
      )}
      data-testid="cloud-native-banner"
      data-kind={banner.kind}
    >
      <span className="min-w-0 flex-1">{body}</span>
      {action}
    </div>
  )
}

/** Delete a pending session (worktree + branch), after a confirm. */
function DeleteSessionButton({ onDelete }: { onDelete: () => Promise<void> | void }) {
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  if (!confirming) {
    return (
      <button type="button" onClick={() => setConfirming(true)} className={BAR_BTN}>
        Delete session…
      </button>
    )
  }
  return (
    <span className="flex items-center gap-1" role="group" aria-label="Confirm delete session">
      <span>Delete the worktree and branch?</span>
      <button
        type="button"
        disabled={busy}
        onClick={async () => {
          setBusy(true)
          try {
            await onDelete()
          } finally {
            setBusy(false)
            setConfirming(false)
          }
        }}
        className={TELEPORT_BTN}
      >
        {busy ? <Spinner /> : null} Delete
      </button>
      <button type="button" onClick={() => setConfirming(false)} disabled={busy} className={BAR_BTN}>
        Cancel
      </button>
    </span>
  )
}

/**
 * Teleport put the worktree on a different branch than the app created. The
 * session now follows the real branch; cleanup of the old one is offered,
 * never run on its own.
 */
function BranchNoticeBar({ notice, onCleanup }: { notice: BranchNotice; onCleanup?: (branch: string) => Promise<string> }) {
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState<string | null>(null)
  const run = async () => {
    if (!onCleanup) return
    setBusy(true)
    try {
      setStatus(await onCleanup(notice.expected))
    } catch (err) {
      setStatus(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
      setConfirming(false)
    }
  }
  return (
    <div role="status" className="flex shrink-0 flex-wrap items-center gap-2 border-b border-border bg-bg-secondary px-3! py-1.5! text-[11.5px] text-text">
      <span className="min-w-0 flex-1">
        Teleport checked out <code className="font-mono text-[10.5px]">{notice.actual}</code>, not{' '}
        <code className="font-mono text-[10.5px]">{notice.expected}</code>. This session now follows{' '}
        <code className="font-mono text-[10.5px]">{notice.actual}</code>.
      </span>
      {status ? <span className="text-text-muted">{status}</span> : null}
      {onCleanup && !status ? (
        confirming ? (
          <span className="flex items-center gap-1" role="group" aria-label="Confirm branch cleanup">
            <span>
              Delete <code className="font-mono text-[10.5px]">{notice.expected}</code> locally and on origin?
            </span>
            <button type="button" onClick={() => void run()} disabled={busy} className={TELEPORT_BTN}>
              {busy ? <Spinner /> : null} Delete
            </button>
            <button type="button" onClick={() => setConfirming(false)} disabled={busy} className={BAR_BTN}>
              Cancel
            </button>
          </span>
        ) : (
          <button type="button" onClick={() => setConfirming(true)} className={BAR_BTN}>
            Delete unused branch…
          </button>
        )
      ) : null}
    </div>
  )
}

/** The header's word for a running teleport: follows the run, not just the phase. */
export function teleportPhaseLabel(run: CloudTeleportState | null): string {
  if (run?.claudeSessionId && run.status === 'needs-input') return 'saved locally — open in Agent view'
  switch (run?.status) {
    case 'needs-input':
      return run.waiting === 'first-message' ? 'waiting for your message' : 'waiting for you'
    case 'finishing':
    case 'done':
      return 'opening in Agent view…'
    default:
      return 'teleporting…'
  }
}

function PhaseLabel({ phase, run }: { phase: CloudAgentPhase; run: CloudTeleportState | null }) {
  const text: Partial<Record<CloudAgentPhase, string>> = {
    creating: 'starting cloud session…',
    'create-failed': 'not started',
    'create-interrupted': 'not started',
    'teleport-checking': 'checking worktree…',
    teleported: teleportPhaseLabel(run),
    'teleport-ended': 'teleport stopped',
  }
  const label = text[phase]
  if (!label) return null
  return (
    <span className="text-text-muted" role="status">
      · {label}
    </span>
  )
}

function Banner({
  phase,
  error,
  dirtyFiles,
  onOpenInBrowser,
  onDismissError,
  onOpenLocally,
  mayExist,
  onRetryCreate,
  onOpenCloudHome,
  onDeleteSession,
}: {
  phase: CloudAgentPhase
  error?: string | null
  dirtyFiles?: string[]
  onOpenInBrowser?: () => void
  onDismissError: () => void
  onOpenLocally?: () => void
  mayExist?: boolean
  onRetryCreate?: () => void
  onOpenCloudHome?: () => void
  onDeleteSession?: () => Promise<void> | void
}) {
  let tone: 'danger' | 'info' = 'info'
  let body: React.ReactNode = null
  let actions: React.ReactNode = null
  const openBtn = onOpenInBrowser ? (
    <button type="button" onClick={onOpenInBrowser} className={BAR_BTN}>
      <ExternalIcon size={11} /> Open in browser
    </button>
  ) : null

  const createActions = (retryLabel: string) => (
    <>
      {onRetryCreate ? (
        <button type="button" onClick={onRetryCreate} className={TELEPORT_BTN}>
          {retryLabel}
        </button>
      ) : null}
      {onOpenCloudHome ? (
        <button type="button" onClick={onOpenCloudHome} className={BAR_BTN}>
          <ExternalIcon size={11} /> Open claude.ai/code
        </button>
      ) : null}
      {onDeleteSession ? <DeleteSessionButton onDelete={onDeleteSession} /> : null}
    </>
  )

  switch (phase) {
    case 'creating':
      body = 'Starting the cloud session. Answer anything Claude asks in the terminal below; this tab switches to claude.ai once the session exists.'
      break
    case 'create-failed':
      tone = 'danger'
      body = (
        <>
          <span className="block whitespace-pre-wrap font-mono text-[10.5px]">
            {error ?? 'Claude did not create a cloud session.'}
          </span>
          {mayExist ? (
            <span className="mt-1 block">
              Claude was stopped after sending the request, so the session may exist anyway. Check claude.ai/code before retrying.
            </span>
          ) : null}
          <span className="mt-1 block text-text-muted">The worktree and branch are kept.</span>
        </>
      )
      actions = createActions('Retry')
      break
    case 'create-interrupted':
      body =
        'This cloud session was never confirmed: the app closed before Claude reported it. If it started, it is listed on claude.ai/code. Otherwise start it again.'
      actions = createActions('Retry start')
      break
    case 'teleport-blocked':
      tone = 'danger'
      body = (
        <>
          The worktree has uncommitted changes, so it can't be teleported into. Commit or discard them, then try again
          {dirtyFiles && dirtyFiles.length > 0 ? (
            <>
              :{' '}
              <code className="font-mono text-[10.5px]">
                {dirtyFiles.slice(0, 5).join(', ')}
                {dirtyFiles.length > 5 ? ` and ${dirtyFiles.length - 5} more` : ''}
              </code>
            </>
          ) : (
            '.'
          )}
        </>
      )
      break
    case 'teleport-ended':
      tone = 'danger'
      body = (
        <span className="block whitespace-pre-wrap font-mono text-[10.5px]">
          {error ?? 'The teleport ended before the conversation came down.'}
        </span>
      )
      actions = onOpenLocally ? (
        <button type="button" onClick={onOpenLocally} className={BAR_BTN}>
          Close teleport
        </button>
      ) : null
      break
    case 'error':
      tone = 'danger'
      body = error ?? 'Something went wrong with the cloud session.'
      actions = (
        <>
          <button type="button" onClick={onDismissError} className={BAR_BTN}>
            Dismiss
          </button>
          {openBtn}
        </>
      )
      break
    default:
      return null
  }

  return (
    <div
      role={tone === 'danger' ? 'alert' : 'status'}
      className={cn(
        'flex shrink-0 items-center gap-2 border-b px-3! py-1.5! text-[11.5px]',
        tone === 'danger' ? 'border-danger/40 bg-danger/10 text-text' : 'border-border bg-bg-secondary text-text-muted'
      )}
    >
      <span className="min-w-0 flex-1">{body}</span>
      {actions}
    </div>
  )
}
