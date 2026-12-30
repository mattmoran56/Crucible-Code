// @vitest-environment node
// A real cloud turn's counts, from its events to dollars at the real prices.
import { afterEach, expect, it, vi } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const h = vi.hoisted(() => ({ userData: '' }))
vi.mock('electron', () => ({ app: { getPath: () => h.userData } }))
vi.mock('../../../src/main/services/terminal.service', () => ({ AUTO_PERMISSION_MODE_ARGS: [], shellQuote: String }))

import { __resetCloudLedgersForTest, recordCloudEvents } from '../../../src/main/services/token-usage/cloud-ledger'
import { getTokenUsage } from '../../../src/main/services/token-usage/report'

afterEach(async () => {
  await __resetCloudLedgersForTest()
  rmSync(h.userData, { recursive: true, force: true })
})

it('prices a cloud turn the same split up as whole', async () => {
  h.userData = mkdtempSync(join(tmpdir(), 'cc-priced-'))
  const at = '2026-12-29T16:53:58.000Z'
  const input = { input_tokens: 2, cache_read_input_tokens: 57957, cache_creation_input_tokens: 20204, cache_creation: { ephemeral_1h_input_tokens: 20204 } }
  recordCloudEvents(
    { cloudSessionId: 'session_01REAL', sessionId: 's1' },
    [
      { at, payload: { type: 'assistant', message: { id: 'msg_1', model: 'claude-opus-5-6', usage: { ...input, output_tokens: 1 } } } },
      {
        at,
        payload: {
          type: 'result',
          uuid: 'r1',
          time_origin_ms: 1_798_563_000_000,
          usage: { ...input, output_tokens: 25 },
          modelUsage: {
            'claude-opus-5-6': {
              inputTokens: 2,
              outputTokens: 25,
              cacheReadInputTokens: 57957,
              cacheCreationInputTokens: 20204,
              cacheCreationEphemeral1hInputTokens: 20204,
              cacheCreationEphemeral5mInputTokens: 0,
              webSearchRequests: 0,
            },
          },
        },
      },
    ],
    'whole'
  )
  const { root } = await getTokenUsage({
    projectId: 'p',
    projectName: 'P',
    repoPath: h.userData,
    configDir: h.userData,
    sessions: [{ id: 's1', name: 'One', worktreePath: '', conversations: [], cloudSessionId: 'session_01REAL' }],
  })
  expect(root.models).toHaveLength(1)
  expect(root.models[0].cost!.total).toBeCloseTo(0.1737314, 7)
  expect(root.children[0].children[0].children).toEqual([])
})
