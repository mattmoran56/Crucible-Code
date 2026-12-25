// What the cloud tab has to say, one message at a time: the most pressing
// first, the rest a click away.

import React, { useState } from 'react'
import type { CloudNotice } from '../../../shared/cloud-session'
import type { CloudViewBanner } from '../../lib/cloudView'
import { absoluteTime, timeAgo } from '../../lib/time'
import { Banner, Button, ConfirmDialog } from '../ui'
import { ExternalLinkIcon, TeleportIcon } from '../ui/icons'
import type { BranchNotice, CloudAgentPhase, CloudNativeView } from './types'

interface Notice {
  key: string
  tone: 'info' | 'success' | 'warning' | 'danger'
  body: React.ReactNode
  actions?: React.ReactNode
  /** data-testid, and data-kind where one notice has several. */
  testId?: string
  kind?: string
}

const Action = ({ children, ...rest }: React.ComponentProps<typeof Button>) => (
  <Button variant="secondary" size="sm" {...rest}>
    {children}
  </Button>
)

const Dismiss = ({ onClick }: { onClick: () => void }) => (
  <Button variant="ghost" size="sm" onClick={onClick}>
    Dismiss
  </Button>
)

const Code = ({ children }: { children: React.ReactNode }) => <code className="font-mono text-xs">{children}</code>

export interface CloudNoticesProps {
  phase: CloudAgentPhase
  error?: string | null
  dirtyFiles?: string[]
  onOpenInBrowser?: () => void
  /** Dismiss an error and go back to the session. */
  onDismissError: () => void
  /**
   * After the teleport ends: close it. The Agent tab resumes the conversation
   * locally if Claude saved it, else the session goes back to the cloud.
   */
  onOpenLocally?: () => void
  /** create-failed: Claude was cancelled after sending the request, so a session may exist. */
  mayExist?: boolean
  /** Start the interactive create again. */
  onRetryCreate?: () => void
  /** Open claude.ai/code (the session list). */
  onOpenCloudHome?: () => void
  /** Remove the pending session (worktree, branch). Offered while it has no cloud session. */
  onDeleteSession?: () => Promise<void> | void
  /** The native view, while it could be shown. */
  native?: CloudNativeView | null
  /** An earlier teleport was abandoned before anything was saved locally. */
  teleportIncomplete?: boolean
  onTeleportAgain: () => void
  onDismissIncomplete?: () => void
  /** The latest notification the session's claude.ai page raised, relayed into Crucible. */
  notice?: CloudNotice | null
  onDismissNotice?: () => void
  branchNotice?: BranchNotice | null
  /** Delete the now-unused branch the app created (local + origin). Resolves to a status line. */
  onCleanupBranch?: (branch: string) => Promise<string>
  /** The create CLI is still running after the session was created. */
  cliAttached?: boolean
  /** Whether the attached CLI's terminal is shown instead of the session. */
  showingCli?: boolean
  onToggleCli?: () => void
  /** End the local CLI (the cloud session keeps running). */
  onCloseCli?: () => void
}

function phaseNotice(p: CloudNoticesProps, onDelete: () => void): Notice | null {
  const createActions = (retry: string) => (
    <>
      {p.onDeleteSession ? (
        <Button variant="ghost" size="sm" onClick={onDelete}>
          Delete session…
        </Button>
      ) : null}
      {p.onOpenCloudHome ? (
        <Button variant="ghost" size="sm" icon={ExternalLinkIcon} onClick={p.onOpenCloudHome}>
          Open claude.ai/code
        </Button>
      ) : null}
      {p.onRetryCreate ? <Action onClick={p.onRetryCreate}>{retry}</Action> : null}
    </>
  )
  switch (p.phase) {
    case 'creating':
      return { key: 'creating', tone: 'info', body: 'Answer anything Claude asks below. This tab moves to the session once it exists.' }
    case 'create-failed':
      return {
        key: 'create-failed',
        tone: 'danger',
        body: (
          <>
            <span className="block whitespace-pre-wrap font-mono text-xs">{p.error ?? 'Claude did not create a cloud session.'}</span>
            <span className="mt-1 block">
              {p.mayExist ? 'It was stopped after the request went out, so the session may exist. Check claude.ai/code before retrying. ' : ''}
              The worktree and branch are kept.
            </span>
          </>
        ),
        actions: createActions('Retry'),
      }
    case 'create-interrupted':
      return {
        key: 'create-interrupted',
        tone: 'warning',
        body: 'This cloud session was never confirmed: the app closed before Claude reported it. If it started, it is listed on claude.ai/code.',
        actions: createActions('Retry start'),
      }
    case 'teleport-blocked': {
      const files = p.dirtyFiles ?? []
      return {
        key: 'teleport-blocked',
        tone: 'danger',
        body: (
          <>
            The worktree has uncommitted changes, so it can't be teleported into. Commit or discard them, then try again
            {files.length > 0 ? (
              <>
                :{' '}
                <Code>
                  {files.slice(0, 5).join(', ')}
                  {files.length > 5 ? ` and ${files.length - 5} more` : ''}
                </Code>
              </>
            ) : (
              '.'
            )}
          </>
        ),
        actions: <Dismiss onClick={p.onDismissError} />,
      }
    }
    case 'teleport-ended':
      return {
        key: 'teleport-ended',
        tone: 'danger',
        body: (
          <span className="block whitespace-pre-wrap font-mono text-xs">
            {p.error ?? 'The teleport ended before the conversation came down.'}
          </span>
        ),
        actions: p.onOpenLocally ? <Action onClick={p.onOpenLocally}>Close teleport</Action> : null,
      }
    case 'error':
      return {
        key: 'error',
        tone: 'danger',
        body: p.error ?? 'Something went wrong with the cloud session.',
        actions: (
          <>
            <Dismiss onClick={p.onDismissError} />
            {p.onOpenInBrowser ? (
              <Action icon={ExternalLinkIcon} onClick={p.onOpenInBrowser}>
                Open in browser
              </Action>
            ) : null}
          </>
        ),
      }
    default:
      return null
  }
}

/** Why the native view isn't (fully) working right now, and what to do. */
function nativeNotice(banner: CloudViewBanner, view: CloudNativeView): Notice {
  const notice = (tone: Notice['tone'], body: React.ReactNode, actions?: React.ReactNode): Notice => ({
    key: `native-${banner.kind}`,
    testId: 'cloud-native-banner',
    kind: banner.kind,
    tone,
    body,
    actions,
  })
  switch (banner.kind) {
    case 'unsupported':
      return notice(
        'warning',
        <span title={banner.reason}>
          Couldn't read this session natively, so this is its claude.ai page <span className="text-text-muted">({banner.reason})</span>
        </span>,
        <Action onClick={view.onRetryNative}>Try native again</Action>
      )
    case 'signed-out':
      return notice('warning', 'Sign in to claude.ai below. The native view comes back once you are signed in.')
    case 'challenge-checking':
      return notice('info', 'claude.ai is running a browser check. This view catches up once it clears.')
    case 'challenge-ask':
      return notice(
        'warning',
        'claude.ai wants a quick browser check before this view can update.',
        <Action onClick={view.onOpenCheck}>Open the check</Action>
      )
    case 'challenge-open':
      return notice(
        'warning',
        'Pass the browser check below. The native view comes back once it clears.',
        <Action onClick={view.onCloseCheck}>Back to native</Action>
      )
    case 'reconnecting':
      return notice('info', <span title={banner.message}>Reconnecting to claude.ai…</span>)
  }
}

/** Native notices that only say to wait: nothing to act on, so they come last. */
const PASSIVE = new Set<CloudViewBanner['kind']>(['challenge-checking', 'reconnecting'])

export function CloudNotices(props: CloudNoticesProps) {
  const { native, notice, branchNotice, onCleanupBranch } = props
  const [confirming, setConfirming] = useState<'delete' | 'branch' | null>(null)
  const [cleanup, setCleanup] = useState<string | null>(null)
  const [at, setAt] = useState(0)

  const banner = native?.decision.banner
  const link = native && banner ? nativeNotice(banner, native) : null
  const passive = !!banner && PASSIVE.has(banner.kind)

  // Most pressing first.
  const notices = [
    phaseNotice(props, () => setConfirming('delete')),
    passive ? null : link,
    props.teleportIncomplete
      ? {
          key: 'incomplete',
          testId: 'teleport-incomplete',
          tone: 'warning',
          body: "Teleport didn't finish, and nothing was saved locally. The session is still in the cloud.",
          actions: (
            <>
              {props.onDismissIncomplete ? <Dismiss onClick={props.onDismissIncomplete} /> : null}
              <Action icon={TeleportIcon} onClick={props.onTeleportAgain}>
                Teleport again
              </Action>
            </>
          ),
        }
      : null,
    notice
      ? {
          key: `notice-${notice.at}`,
          testId: 'cloud-notice',
          tone: notice.kind === 'completed' ? 'success' : 'warning',
          body: (
            <span className="flex min-w-0 items-baseline gap-2" title={notice.body || notice.title}>
              <span className="shrink-0 font-medium">{notice.title || 'Claude Code on the web'}</span>
              <span className="min-w-0 truncate">{notice.body}</span>
              <span className="ml-auto shrink-0 text-xs text-text-muted" title={absoluteTime(notice.at)}>
                {timeAgo(notice.at)}
              </span>
            </span>
          ),
          actions: props.onDismissNotice ? <Dismiss onClick={props.onDismissNotice} /> : null,
        }
      : null,
    branchNotice
      ? {
          key: 'branch',
          tone: 'info',
          body: (
            <>
              Teleport checked out <Code>{branchNotice.actual}</Code>, not <Code>{branchNotice.expected}</Code>, and this session now
              follows it. {cleanup}
            </>
          ),
          actions:
            onCleanupBranch && !cleanup ? <Action onClick={() => setConfirming('branch')}>Delete unused branch…</Action> : null,
        }
      : null,
    props.cliAttached
      ? {
          key: 'cli',
          testId: 'cloud-cli-attached',
          tone: 'info',
          body: 'The terminal that started this session is still attached. Closing it leaves the session running in the cloud.',
          actions: (
            <>
              {props.onCloseCli ? (
                <Button variant="ghost" size="sm" onClick={props.onCloseCli}>
                  Close
                </Button>
              ) : null}
              {props.onToggleCli ? (
                <Action onClick={props.onToggleCli}>{props.showingCli ? 'Show session' : 'Show terminal'}</Action>
              ) : null}
            </>
          ),
        }
      : null,
    passive ? link : null,
  ].filter((n) => n !== null) as Notice[]

  // A new most-pressing notice takes over from whichever one was being read.
  const top = notices[0]?.key
  const [wasTop, setWasTop] = useState(top)
  if (top !== wasTop) {
    setWasTop(top)
    setAt(0)
  }
  const index = Math.min(at, notices.length - 1)
  const shown = notices[index]

  return (
    <>
      {shown ? (
        <Banner
          edge
          tone={shown.tone}
          role={shown.tone === 'danger' ? 'alert' : 'status'}
          data-testid={shown.testId}
          data-kind={shown.kind}
          actions={
            <>
              {notices.length > 1 ? (
                <Button variant="ghost" size="sm" className="tabular-nums" title="Next message" onClick={() => setAt((index + 1) % notices.length)}>
                  {index + 1} of {notices.length}
                </Button>
              ) : null}
              {shown.actions}
            </>
          }
        >
          {shown.body}
        </Banner>
      ) : null}

      <ConfirmDialog
        open={confirming === 'delete'}
        onClose={() => setConfirming(null)}
        action="Delete session"
        onConfirm={async () => props.onDeleteSession?.()}
      >
        This removes the session with its worktree and branch, here and on origin.
      </ConfirmDialog>
      <ConfirmDialog
        open={confirming === 'branch'}
        onClose={() => setConfirming(null)}
        action="Delete branch"
        onConfirm={async () => {
          if (!branchNotice || !onCleanupBranch) return
          setCleanup(await onCleanupBranch(branchNotice.expected).catch((err) => (err instanceof Error ? err.message : String(err))))
        }}
      >
        <Code>{branchNotice?.expected}</Code> will be deleted here and on origin.
      </ConfirmDialog>
    </>
  )
}
