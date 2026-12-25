import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { PRCheck, PRDetail } from '../../../../src/shared/types'
import { checkInfo, checksStatus, groupChecks } from '../../../../src/renderer/components/pullrequests/checks'
import { mergeReadiness } from '../../../../src/renderer/components/pullrequests/mergeReadiness'
import { ChecksSection } from '../../../../src/renderer/components/pullrequests/MergeReadinessCard'

const check = (name: string, conclusion: PRCheck['conclusion'], over: Partial<PRCheck> = {}): PRCheck => ({
  name,
  status: 'completed',
  conclusion,
  startedAt: '2026-01-01T10:00:00Z',
  completedAt: '2026-01-01T10:06:00Z',
  detailsUrl: null,
  ...over,
})

const openExternal = vi.fn()
beforeEach(() => {
  openExternal.mockReset().mockResolvedValue(undefined)
  ;(window as any).api = { agentBrowser: { openExternal } }
})

describe('check outcomes', () => {
  it.each(['failure', 'timed_out', 'cancelled', 'action_required'] as const)('counts %s as not passed', (conclusion) => {
    expect(checkInfo(check('x', conclusion)).outcome).toBe('failed')
    expect(checksStatus([check('a', 'success'), check('x', conclusion)])).toBe('failure')
  })

  it('never takes a conclusion it does not know for a pass', () => {
    expect(checkInfo(check('x', 'startup_failure' as never))).toMatchObject({ outcome: 'failed', label: 'startup failure' })
  })

  it('treats skipped, neutral and stale as neither passed nor failed', () => {
    const groups = groupChecks([check('a', 'skipped'), check('b', 'neutral'), check('c', 'stale'), check('d', 'success')])
    expect(groups.skipped).toHaveLength(3)
    expect(checksStatus([...groups.skipped, ...groups.passed])).toBe('success')
    expect(checksStatus([])).toBe('none')
  })

  it('measures how long a check took, or has been running', () => {
    expect(checkInfo(check('x', 'success')).durationMs).toBe(360_000)
    const running = check('x', null, { status: 'in_progress', completedAt: null })
    expect(checkInfo(running, Date.parse('2026-01-01T10:02:00Z'))).toMatchObject({ outcome: 'running', durationMs: 120_000 })
    expect(checkInfo(check('x', null, { status: 'queued' }))).toMatchObject({ outcome: 'running', durationMs: null })
  })
})

describe('ChecksSection', () => {
  it('lists what did not pass, and folds the rest into a count', async () => {
    render(<ChecksSection checks={[check('lint', 'success'), check('build', 'success'), check('e2e', 'timed_out')]} />)
    expect(screen.getByText('e2e')).toBeInTheDocument()
    expect(screen.getByText('Timed out')).toBeInTheDocument()
    expect(screen.queryByText('lint')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: '2 passed' }))
    expect(screen.getByText('lint')).toBeInTheDocument()
  })

  it('opens a check’s page in the browser', async () => {
    render(<ChecksSection checks={[check('e2e', 'failure', { detailsUrl: 'https://ci.example.com/7' })]} />)
    await userEvent.click(screen.getByRole('button', { name: /e2e/ }))
    expect(openExternal).toHaveBeenCalledWith('https://ci.example.com/7')
  })

  it('does not link to anything but web pages', () => {
    render(<ChecksSection checks={[check('e2e', 'failure', { detailsUrl: 'file:///etc/passwd' })]} />)
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })
})

describe('mergeReadiness', () => {
  const detail = (over: Partial<PRDetail> = {}): PRDetail => ({
    body: '', author: 'alice', title: 't', createdAt: '2026-01-01T00:00:00Z', baseRefName: 'main', headRefName: 'feat',
    requestedReviewers: [],
    reviews: [{ author: 'bob', state: 'APPROVED', submittedAt: '2026-01-01T00:00:00Z' }],
    ...over,
  })
  const pr = { state: 'OPEN' as const, isDraft: false }
  const ask = (over: Partial<Parameters<typeof mergeReadiness>[0]> = {}) =>
    mergeReadiness({ pr, detail: detail(), checks: [check('a', 'success')], mergeable: 'MERGEABLE', ...over })

  it('is ready once approved, passing and free of conflicts', () => {
    expect(ask()).toEqual({ ready: true, canMerge: true, blockers: [] })
  })

  it('can still be merged without an approval or with checks running, but says so', () => {
    const result = ask({
      detail: detail({ reviews: [], requestedReviewers: ['carol'] }),
      checks: [check('a', null, { status: 'in_progress' })],
    })
    expect(result).toMatchObject({ ready: false, canMerge: true })
    expect(result.blockers.map((b) => b.text)).toEqual(['1 check running', 'Waiting for carol to review'])
  })

  it.each([
    ['conflicts', { mergeable: 'CONFLICTING' as const }, 'Conflicts with main'],
    ['a draft', { pr: { ...pr, isDraft: true } }, 'Still a draft'],
    ['an unknown state', { mergeable: 'UNKNOWN' as const }, 'GitHub is checking for conflicts'],
  ])('cannot be merged with %s', (_, over, reason) => {
    const result = ask(over)
    expect(result.canMerge).toBe(false)
    expect(result.blockers[0].text).toBe(reason)
  })
})
