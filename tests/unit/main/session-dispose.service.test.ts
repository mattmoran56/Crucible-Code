// @vitest-environment node
// A deleted session's main-process state (agents, cloud runs, usage polling,
// notification context) is dropped, so it is not held for the life of the app.
import { beforeEach, describe, expect, it, vi } from 'vitest'

const calls = vi.hoisted(() => [] as string[])

vi.mock('../../../src/main/services/visual-agent/visual-agent.service', () => ({
  disposeVisualAgentsForSession: (id: string) => {
    calls.push(`agents:${id}`)
    throw new Error('boom')
  },
}))
vi.mock('../../../src/main/services/visual-agent/cloud-agent', () => ({
  disposeCloudAgentsForSession: (id: string) => calls.push(`cloud:${id}`),
}))
vi.mock('../../../src/main/services/cloud-create.service', () => ({ forgetCloudCreate: (id: string) => calls.push(`create:${id}`) }))
vi.mock('../../../src/main/services/cloud-teleport.service', () => ({ forgetTeleport: (id: string) => calls.push(`teleport:${id}`) }))
vi.mock('../../../src/main/services/token-usage/cloud-ledger', () => ({ forgetCloudUsage: (id: string) => calls.push(`ledger:${id}`) }))
vi.mock('../../../src/main/services/usage.service', () => ({ unregisterSession: (id: string) => calls.push(`usage:${id}`) }))
vi.mock('../../../src/main/services/notification-server', () => ({ removeContextMapping: (id: string) => calls.push(`context:${id}`) }))

import { disposeSession } from '../../../src/main/services/session-dispose.service'

describe('disposeSession', () => {
  beforeEach(() => {
    calls.length = 0
    vi.spyOn(console, 'warn').mockImplementation(() => {})
  })

  it('drops everything held for the session, even when one step fails', () => {
    disposeSession('s1')
    expect(calls).toEqual(['agents:s1', 'cloud:s1', 'create:s1', 'teleport:s1', 'usage:s1', 'ledger:s1', 'context:s1'])
  })

  it('ignores a missing id', () => {
    disposeSession('')
    disposeSession(undefined as unknown as string)
    expect(calls).toEqual([])
  })
})
