import type { CloudViewMode } from '../../../shared/cloud-native'
import type { VisualAgentStartOptions } from '../../../shared/visual-agent'
import type { CloudViewDecision } from '../../lib/cloudView'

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
  /** The session itself is shown. */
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

/** The session's cloud agent and how its tab shows it. */
export interface CloudNativeView {
  agentId: string
  startOptions: VisualAgentStartOptions
  decision: CloudViewDecision
  /** What the bar's toggle shows: this session's choice, else the setting. */
  wanted: CloudViewMode
  onWanted: (mode: CloudViewMode) => void
  /** Ask the agent to try claude.ai again (after unsupported, a sign-in). */
  onRetryNative: () => void
  /** Show the browser check (the page) in the tab. */
  onOpenCheck: () => void
  onCloseCheck: () => void
}
