/**
 * Forget everything the main process holds for a session that was deleted:
 * its visual agents (process, forks, in-memory transcript), its cloud-backed
 * agents (their pollers), its cloud create
 * and teleport runs, its usage polling, its cloud token usage (the saved file
 * too) and its notification context. Each of
 * these is otherwise kept for the life of the app, so a long-running app that
 * creates and deletes many sessions grows without bound.
 *
 * Called by the renderer once a session is removed (SESSION_DISPOSE). Not for
 * "close terminals": the session lives on after that.
 */
import { forgetCloudCreate } from './cloud-create.service'
import { forgetTeleport } from './cloud-teleport.service'
import { removeContextMapping } from './notification-server'
import { forgetCloudUsage } from './token-usage/cloud-ledger'
import { unregisterSession } from './usage.service'
import { disposeVisualAgentsForSession } from './visual-agent/visual-agent.service'
import { disposeCloudAgentsForSession } from './visual-agent/cloud-agent'

export function disposeSession(sessionId: string): void {
  if (typeof sessionId !== 'string' || !sessionId) return
  const steps: [string, () => unknown][] = [
    ['visual agents', () => disposeVisualAgentsForSession(sessionId)],
    ['cloud agents', () => disposeCloudAgentsForSession(sessionId)],
    ['cloud create', () => forgetCloudCreate(sessionId)],
    ['teleport', () => forgetTeleport(sessionId)],
    ['usage', () => unregisterSession(sessionId)],
    ['cloud token usage', () => forgetCloudUsage(sessionId)],
    ['notifications', () => removeContextMapping(sessionId)],
  ]
  for (const [what, step] of steps) {
    try {
      step()
    } catch (err) {
      console.warn(`[session-dispose] ${what} for ${sessionId} failed:`, (err as Error)?.message ?? err)
    }
  }
}
