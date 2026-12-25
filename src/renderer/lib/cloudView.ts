// The native cloud session view, renderer side: which agent backs a cloud
// session's Agent tab, and whether the tab shows that agent natively or the
// embedded claude.ai page (see shared/cloud-native).
//
// The cloud agent runs whichever is shown, so notifications always come from
// its state; only the view switches. The page is the fallback: when the agent
// can't read the session (unsupported), when claude.ai wants a sign-in, and,
// if loading the page in the background didn't clear it, for claude.ai's
// browser check.

import type { CloudNativeStatus, CloudViewMode } from '../../shared/cloud-native'
import type { ClaudeAccount, Project, Session } from '../../shared/types'
import { DEFAULT_VISUAL_AGENT_MODEL, type VisualAgentStartOptions } from '../../shared/visual-agent'
import { projectConfigDir } from './visualAgents'

/**
 * The cloud agent's id. Not visualAgentId(sessionId, 'agent'): the local agent
 * a teleport resumes takes that one, and must not find this agent there.
 */
export const CLOUD_AGENT_SUFFIX = ':cloud'
export const cloudAgentId = (sessionId: string): string => `${sessionId}${CLOUD_AGENT_SUFFIX}`

/** Start options for a cloud session's agent; null until the cloud session exists. */
export function cloudAgentStartOptions(
  session: Session,
  project: Project | null | undefined,
  accounts: ClaudeAccount[],
): VisualAgentStartOptions | null {
  if (!session.cloud) return null
  return {
    agentId: cloudAgentId(session.id),
    sessionId: session.id,
    cwd: session.worktreePath,
    repoPath: project?.repoPath,
    model: DEFAULT_VISUAL_AGENT_MODEL,
    claudeConfigDir: projectConfigDir(project, accounts),
    cloud: { cloudSessionId: session.cloud.sessionId },
  }
}

/** Whether a session should have a cloud agent polling it (a live cloud session). */
export const wantsCloudAgent = (session: Session, teleporting: boolean): boolean =>
  session.location === 'cloud' && !!session.cloud && !session.cloudPending && !teleporting

/** How long after the page loaded a still-pending browser check is put to the user. */
export const CHALLENGE_ASK_MS = 10_000

/** The slim line above the Agent tab's view, if any. */
export type CloudViewBanner =
  | { kind: 'unsupported'; reason: string }
  | { kind: 'signed-out' }
  /** The browser check: the page is loading in the background to clear it. */
  | { kind: 'challenge-checking' }
  /** The browser check didn't clear on its own: offer to show it. */
  | { kind: 'challenge-ask' }
  /** The check is on screen (the user opened it). */
  | { kind: 'challenge-open' }
  | { kind: 'reconnecting'; message: string }

/**
 * The view a session follows when its toolbar toggle isn't set: the setting,
 * except that a voice chat session opens on the claude.ai page, where voice
 * mode's controls are.
 */
export const defaultCloudView = (mode: CloudViewMode, voice: boolean | undefined): CloudViewMode => (voice ? 'web' : mode)

export interface CloudViewInput {
  /** Settings → Cloud sessions, or the page for a voice session (defaultCloudView). */
  mode: CloudViewMode
  /** This session's toolbar toggle (runtime only); null follows the setting. */
  override: CloudViewMode | null
  status: CloudNativeStatus | undefined
  /** The user asked to see the browser check (Open the check). */
  checkOpened: boolean
  /** When the background page finished loading (or failed to) in this check, ms; null: not yet. */
  pageSettledAt: number | null
  now: number
}

export interface CloudViewDecision {
  view: 'native' | 'page'
  banner: CloudViewBanner | null
}

/**
 * What a cloud session's Agent tab shows. Asking for the page always gets it,
 * with no banner. Asking for native gets it unless it can't work: the page
 * stands in (with a notice) for an unsupported session or a sign-in, and for
 * the browser check only once the user opens it — the transcript stays up
 * meanwhile so the view never flips back and forth.
 */
export function decideCloudView(input: CloudViewInput): CloudViewDecision {
  const wanted = input.override ?? input.mode
  if (wanted === 'web') return { view: 'page', banner: null }
  const status = input.status
  switch (status?.kind) {
    case 'unsupported':
      return { view: 'page', banner: { kind: 'unsupported', reason: status.reason } }
    case 'signed-out':
      return { view: 'page', banner: { kind: 'signed-out' } }
    case 'challenge': {
      if (input.checkOpened) return { view: 'page', banner: { kind: 'challenge-open' } }
      const asked = input.pageSettledAt !== null && input.now - input.pageSettledAt >= CHALLENGE_ASK_MS
      return { view: 'native', banner: { kind: asked ? 'challenge-ask' : 'challenge-checking' } }
    }
    case 'error':
      return { view: 'native', banner: { kind: 'reconnecting', message: status.message } }
    default:
      return { view: 'native', banner: null }
  }
}
