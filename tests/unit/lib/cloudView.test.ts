import { describe, expect, it } from 'vitest'
import type { CloudNativeStatus } from '../../../src/shared/cloud-native'
import type { Session } from '../../../src/shared/types'
import {
  CHALLENGE_ASK_MS,
  cloudAgentId,
  cloudAgentStartOptions,
  decideCloudView,
  wantsCloudAgent,
  type CloudViewInput,
} from '../../../src/renderer/lib/cloudView'
import { visualAgentId } from '../../../src/renderer/lib/visualAgents'

const input = (over: Partial<CloudViewInput> = {}): CloudViewInput => ({
  mode: 'native',
  override: null,
  status: { kind: 'live' },
  checkOpened: false,
  pageSettledAt: null,
  now: 100_000,
  ...over,
})

const challenge: CloudNativeStatus = { kind: 'challenge', since: '2026-10-21T08:50:00.000Z' }

describe('decideCloudView', () => {
  it('shows native while the link is live, connecting or not reported yet', () => {
    for (const status of [{ kind: 'live' }, { kind: 'connecting' }, undefined] as const) {
      expect(decideCloudView(input({ status }))).toEqual({ view: 'native', banner: null })
    }
  })

  it('shows the page, with no banner, when the setting or the session asks for it', () => {
    expect(decideCloudView(input({ mode: 'web' }))).toEqual({ view: 'page', banner: null })
    expect(decideCloudView(input({ override: 'web' }))).toEqual({ view: 'page', banner: null })
    // Even when native couldn't work.
    expect(decideCloudView(input({ mode: 'web', status: { kind: 'unsupported', reason: 'x' } }))).toEqual({ view: 'page', banner: null })
  })

  it("a session's toggle wins over the setting", () => {
    expect(decideCloudView(input({ mode: 'web', override: 'native' })).view).toBe('native')
  })

  it('falls back to the page for an unsupported session, naming why', () => {
    expect(decideCloudView(input({ status: { kind: 'unsupported', reason: 'events endpoint 404' } }))).toEqual({
      view: 'page',
      banner: { kind: 'unsupported', reason: 'events endpoint 404' },
    })
  })

  it('shows the page to sign in', () => {
    expect(decideCloudView(input({ status: { kind: 'signed-out' } }))).toEqual({ view: 'page', banner: { kind: 'signed-out' } })
  })

  it('keeps the transcript up through a browser check, asking only once the page has had its time', () => {
    expect(decideCloudView(input({ status: challenge }))).toEqual({ view: 'native', banner: { kind: 'challenge-checking' } })
    const settled = 100_000
    expect(decideCloudView(input({ status: challenge, pageSettledAt: settled, now: settled + CHALLENGE_ASK_MS - 1 })).banner).toEqual({
      kind: 'challenge-checking',
    })
    expect(decideCloudView(input({ status: challenge, pageSettledAt: settled, now: settled + CHALLENGE_ASK_MS }))).toEqual({
      view: 'native',
      banner: { kind: 'challenge-ask' },
    })
  })

  it('shows the check once the user opens it', () => {
    expect(decideCloudView(input({ status: challenge, checkOpened: true }))).toEqual({ view: 'page', banner: { kind: 'challenge-open' } })
  })

  it('stays native while reconnecting', () => {
    expect(decideCloudView(input({ status: { kind: 'error', message: '503', retryingAt: null } }))).toEqual({
      view: 'native',
      banner: { kind: 'reconnecting', message: '503' },
    })
  })
})

const session: Session = {
  id: 's1',
  name: 'feat',
  branchName: 'session/feat',
  worktreePath: '/wt/feat',
  projectId: 'p1',
  createdAt: '2026-10-21T00:00:00Z',
  location: 'cloud',
  cloud: { sessionId: 'session_01abc', url: 'https://claude.ai/code/session_01abc' },
}

describe('the cloud agent', () => {
  it("has its own id, never the Agent tab's (a teleport resumes the local agent there)", () => {
    expect(cloudAgentId('s1')).toBe('s1:cloud')
    expect(cloudAgentId('s1')).not.toBe(visualAgentId('s1', 'agent'))
  })

  it('starts on the cloud session, with no resume or effort', () => {
    const opts = cloudAgentStartOptions(session, { id: 'p1', name: 'acme', repoPath: '/repo' } as never, [])
    expect(opts).toMatchObject({ agentId: 's1:cloud', sessionId: 's1', cwd: '/wt/feat', repoPath: '/repo', cloud: { cloudSessionId: 'session_01abc' } })
    expect(opts?.resumeClaudeSessionId).toBeUndefined()
    expect(cloudAgentStartOptions({ ...session, cloud: undefined }, null, [])).toBeNull()
  })

  it('runs only for a live cloud session that is not teleporting', () => {
    expect(wantsCloudAgent(session, false)).toBe(true)
    expect(wantsCloudAgent(session, true)).toBe(false)
    expect(wantsCloudAgent({ ...session, location: 'local' }, false)).toBe(false)
    expect(wantsCloudAgent({ ...session, cloud: undefined }, false)).toBe(false)
  })
})
