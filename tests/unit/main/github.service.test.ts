import { describe, expect, it } from 'vitest'
import { toPRCheck } from '../../../src/main/services/github.service'
import { deriveCIStatus } from '../../../src/shared/ci'

const status = (state: string) =>
  toPRCheck({
    __typename: 'StatusContext',
    context: 'ci/circleci: build',
    state,
    targetUrl: 'https://circleci.com/7',
    startedAt: '2026-01-01T00:00:00Z',
  })

describe('toPRCheck', () => {
  it('maps a check run', () => {
    expect(
      toPRCheck({
        __typename: 'CheckRun',
        name: 'build',
        status: 'COMPLETED',
        conclusion: 'TIMED_OUT',
        startedAt: 'a',
        completedAt: 'b',
        detailsUrl: 'https://x.test',
      })
    ).toEqual({
      name: 'build',
      status: 'completed',
      conclusion: 'timed_out',
      startedAt: 'a',
      completedAt: 'b',
      detailsUrl: 'https://x.test',
    })
  })

  it('names and links a commit status', () => {
    expect(status('SUCCESS')).toMatchObject({ name: 'ci/circleci: build', detailsUrl: 'https://circleci.com/7' })
  })

  it.each([
    ['SUCCESS', 'completed', 'success', 'success'],
    ['FAILURE', 'completed', 'failure', 'failure'],
    ['ERROR', 'completed', 'failure', 'failure'],
    ['PENDING', 'pending', null, 'pending'],
    ['EXPECTED', 'pending', null, 'pending'],
  ])('reads the state %s', (state, checkStatus, conclusion, ci) => {
    const check = status(state)
    expect(check).toMatchObject({ status: checkStatus, conclusion })
    expect(deriveCIStatus([check])).toBe(ci)
  })
})
