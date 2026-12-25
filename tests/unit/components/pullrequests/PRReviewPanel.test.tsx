import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { PRReviewPanel } from '../../../../src/renderer/components/pullrequests/PRReviewPanel'
import { usePRReviewStore } from '../../../../src/renderer/stores/prReviewStore'
import { usePRStore } from '../../../../src/renderer/stores/prStore'
import { useProjectStore } from '../../../../src/renderer/stores/projectStore'
import { useSessionStore } from '../../../../src/renderer/stores/sessionStore'
import { mockPullRequests, mockPRDetail, mockPRFiles, mockUnifiedDiff } from '../../../../mock/mockData'

const REPO = '/repos/proj'
const COMMITS = ['one', 'two'].map((hash) => ({ hash, message: `Commit ${hash}`, author: 'alice', date: '2026-01-01T00:00:00Z' }))

const api = {
  submitReview: vi.fn(),
  merge: vi.fn(),
  getDetail: vi.fn(),
  getCommitDiff: vi.fn(),
  listCollaborators: vi.fn(),
  setViewedFiles: vi.fn(),
}
const clearActiveContext = vi.fn()

beforeEach(() => {
  for (const fn of Object.values(api)) fn.mockReset().mockResolvedValue(undefined)
  api.getCommitDiff.mockResolvedValue(mockUnifiedDiff)
  api.listCollaborators.mockResolvedValue([])
  clearActiveContext.mockReset().mockResolvedValue(undefined)
  ;(window as any).api = { github: api, git: { fetchAndPull: vi.fn().mockResolvedValue(undefined) } }

  useProjectStore.setState({ projects: [{ id: 'p', name: 'proj', repoPath: REPO }], activeProjectId: 'p' } as any)
  useSessionStore.setState({ sessions: [], activeSessionId: null, activePRNumber: 42, didStash: false, clearActiveContext } as any)
  usePRStore.setState({ pullRequests: mockPullRequests, currentUser: 'zoe', loadPRs: vi.fn() } as any)
  usePRReviewStore.getState().clear()
  usePRReviewStore.setState({
    prNumber: 42, repoPath: REPO, detail: mockPRDetail, files: mockPRFiles, fullDiff: mockUnifiedDiff,
    commits: COMMITS, mergeable: 'MERGEABLE', selectedFilePath: mockPRFiles[0].path,
  })
})

const button = (name: string) => screen.getByRole('button', { name })
const press = (key: string, target: Element = document.body) => act(() => void fireEvent.keyDown(target, { key }))

describe('PR header', () => {
  it('stays put on every inner tab', async () => {
    render(<PRReviewPanel />)
    for (const tab of [/^Conversation/, /^Files/, /^Commits/]) {
      await userEvent.click(screen.getByRole('tab', { name: tab }))
      expect(screen.getByRole('heading', { name: mockPRDetail.title })).toBeInTheDocument()
      expect(screen.getByText('Open')).toBeInTheDocument()
    }
  })

  it('offers no review of your own pull request', () => {
    usePRStore.setState({ currentUser: 'alice' })
    render(<PRReviewPanel />)
    expect(screen.queryByRole('button', { name: 'Approve' })).not.toBeInTheDocument()
    expect(button('Merge')).toBeEnabled()
  })

  it('says why it cannot merge', () => {
    usePRReviewStore.setState({ mergeable: 'CONFLICTING' })
    render(<PRReviewPanel />)
    expect(button('Merge')).toBeDisabled()
    expect(within(screen.getByRole('region', { name: 'Pull request #42' })).getByText('Conflicts with main')).toBeInTheDocument()
  })
})

describe('writes GitHub refuses', () => {
  it('keeps the review open with its text and shows the reason', async () => {
    api.submitReview.mockRejectedValue(new Error('GraphQL: not allowed'))
    render(<PRReviewPanel />)
    await userEvent.click(button('Request changes'))
    const dialog = screen.getByRole('dialog')
    await userEvent.type(within(dialog).getByRole('textbox'), 'Please rename this')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Request changes' }))
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('GraphQL: not allowed')
    expect(within(dialog).getByRole('textbox')).toHaveValue('Please rename this')

    api.submitReview.mockResolvedValue(undefined)
    await userEvent.click(within(dialog).getByRole('button', { name: 'Request changes' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('stays on the pull request when the merge fails', async () => {
    api.merge.mockRejectedValue(new Error('Required status check is expected'))
    render(<PRReviewPanel />)
    await userEvent.click(button('Merge'))
    await userEvent.click(button('Merge pull request'))
    expect(await screen.findByRole('alert')).toHaveTextContent('Required status check is expected')
    expect(clearActiveContext).not.toHaveBeenCalled()
  })

  it('leaves the pull request once it is merged', async () => {
    render(<PRReviewPanel />)
    await userEvent.click(button('Merge'))
    await userEvent.click(button('Merge pull request'))
    await vi.waitFor(() => expect(clearActiveContext).toHaveBeenCalled())
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})

describe('Files and Commits', () => {
  it('does not narrow the Files tab after a visit to Commits', async () => {
    render(<PRReviewPanel />)
    await userEvent.click(screen.getByRole('tab', { name: /^Commits/ }))
    expect(await screen.findByRole('treeitem', { name: /PRReviewPanel\.tsx/ })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('option', { name: /Commit two/ }))
    await userEvent.click(screen.getByRole('tab', { name: /^Files/ }))
    expect(screen.getByRole('combobox', { name: 'Changes from' })).toHaveValue('')
    expect(screen.getByText(/of 6/)).toBeInTheDocument()
  })

  it('steps through files with [ and ], in the order of the tree', async () => {
    usePRReviewStore.setState({ activeTab: 'files' })
    render(<PRReviewPanel />)
    const selected = () => usePRReviewStore.getState().selectedFilePath
    act(() => usePRReviewStore.getState().selectFile('src/renderer/components/layout/SessionWorkspace.tsx'))
    press(']')
    expect(selected()).toBe('src/renderer/components/pullrequests/FileTree.tsx')
    press('[')
    expect(selected()).toBe('src/renderer/components/layout/SessionWorkspace.tsx')
  })

  it('leaves the keys alone while typing, or while the panel is behind another tab', () => {
    usePRReviewStore.setState({ activeTab: 'files' })
    const { container } = render(
      <div>
        <div data-testid="editor" contentEditable suppressContentEditableWarning>
          <p>text</p>
        </div>
        <PRReviewPanel />
      </div>
    )
    const before = usePRReviewStore.getState().selectedFilePath
    press(']', screen.getByText('text'))
    expect(usePRReviewStore.getState().selectedFilePath).toBe(before)
    container.style.visibility = 'hidden'
    press(']')
    expect(usePRReviewStore.getState().selectedFilePath).toBe(before)
    container.style.visibility = 'visible'
    press(']')
    expect(usePRReviewStore.getState().selectedFilePath).not.toBe(before)
  })
})
