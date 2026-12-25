import { describe, expect, it } from 'vitest'
import { groupByPRStatus, mergedSessions, sortSessions } from '../../../../src/renderer/components/sessions/groupSessions'

const session = (name: string, extra = {}) =>
  ({ id: name, name, branchName: `b/${name}`, createdAt: '2026-01-01T00:00:00Z', ...extra }) as any
const pr = (number: number, headRefName: string, extra = {}) =>
  ({ number, headRefName, state: 'OPEN', isDraft: false, ...extra }) as any

const sessions = [
  session('c', { createdAt: '2026-01-03T00:00:00Z' }),
  session('a', { lastActiveAt: '2026-01-05T00:00:00Z' }),
  session('b', { createdAt: '2026-01-02T00:00:00Z', lastActiveAt: '2026-01-04T00:00:00Z' }),
]
const names = (list: any[]) => list.map((s) => s.name).join('')

describe('sortSessions', () => {
  it('sorts by activity (falling back to creation), creation or name', () => {
    expect(names(sortSessions(sessions, 'recent'))).toBe('abc')
    expect(names(sortSessions(sessions, 'created'))).toBe('cba')
    expect(names(sortSessions(sessions, 'name'))).toBe('abc')
  })
})

describe('grouping by pull request', () => {
  const prs = [pr(1, 'b/a', { state: 'MERGED' }), pr(2, 'b/b', { isDraft: true })]
  it('leaves empty groups out', () => {
    expect(groupByPRStatus(sessions, prs).map((g) => [g.label, names(g.sessions)])).toEqual([
      ['No PR', 'c'],
      ['Draft PR', 'b'],
      ['Merged PR', 'a'],
    ])
  })
  it('never offers to clean up a repo-root session', () => {
    const root = session('root', { repoRoot: true, branchName: '', prNumber: 1 })
    expect(mergedSessions([...sessions, root], prs).map(({ session: s }) => s.name)).toEqual(['a'])
  })
})
