import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { SessionCard } from '../../../../src/renderer/components/sessions/SessionCard'

const session = {
  id: 's1',
  name: 'feat/x',
  branchName: 'session/feat-x',
  worktreePath: '/wt',
  projectId: 'p1',
  createdAt: 'now',
  lastActiveAt: 'now',
} as any

const baseProps = {
  session,
  isActive: false,
  isOpenedAsMain: false,
  status: null,
  pr: undefined,
  onClick: () => {},
  onOpenAsMainBranch: () => {},
  onDelete: () => {},
  onRename: async () => {},
} as const

describe('SessionCard', () => {
  it('shows the name, and the branch only when it says something else', () => {
    const { rerender } = render(<SessionCard {...baseProps} session={{ ...session, name: 'dark-mode', branchName: 'session/dark-mode' }} />)
    expect(screen.getByText('dark-mode')).toBeInTheDocument()
    expect(screen.queryByText('session/dark-mode')).not.toBeInTheDocument()
    // Always in the tooltip.
    expect(screen.getByRole('button', { name: 'dark-mode' }).title).toContain('Branch: session/dark-mode')
    rerender(<SessionCard {...baseProps} session={{ ...session, name: 'dark-mode', branchName: 'feat/theme-toggle' }} />)
    expect(screen.getByText('feat/theme-toggle')).toBeInTheDocument()
  })

  it('shows when the session was last active', () => {
    render(<SessionCard {...baseProps} session={{ ...session, lastActiveAt: new Date(Date.now() - 4 * 60_000).toISOString() }} />)
    expect(screen.getByText('4m')).toBeInTheDocument()
  })

  it.each([
    ['running', 'Working'],
    ['attention', 'Needs you'],
    ['completed', 'Finished'],
  ] as const)('says %s in words', (status, words) => {
    render(<SessionCard {...baseProps} status={status} />)
    expect(screen.getByLabelText(words)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: `feat/x, ${words.toLowerCase()}` })).toBeInTheDocument()
  })

  it('marks the selected row', () => {
    render(<SessionCard {...baseProps} isActive />)
    expect(screen.getByRole('button', { name: 'feat/x' })).toHaveAttribute('aria-current', 'true')
  })

  it('Enter on the actions button opens the menu without switching session', async () => {
    const user = userEvent.setup()
    const onClick = vi.fn()
    render(<SessionCard {...baseProps} onClick={onClick} />)
    screen.getByRole('button', { name: 'Actions for feat/x' }).focus()
    await user.keyboard('{Enter}')
    expect(screen.getByRole('menuitem', { name: 'Delete…' })).toBeInTheDocument()
    expect(onClick).not.toHaveBeenCalled()
  })

  it('Notion ticket opens from the menu', async () => {
    const user = userEvent.setup()
    const openTicket = vi.fn()
    ;(window as any).api = { notion: { openTicket } }
    render(<SessionCard {...baseProps} session={{ ...session, notionTicket: { pageId: 'p', url: 'https://notion.so/p', title: 'Fix it' } }} />)
    expect(screen.getByRole('img', { name: 'Notion ticket: Fix it' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Actions for feat/x' }))
    await user.click(screen.getByRole('menuitem', { name: 'Open Notion ticket' }))
    expect(openTicket).toHaveBeenCalledWith('https://notion.so/p')
  })

  it('clicking the row fires onClick', async () => {
    const user = userEvent.setup()
    const onClick = vi.fn()
    render(<SessionCard {...baseProps} onClick={onClick} />)
    await user.click(screen.getByText('feat/x'))
    expect(onClick).toHaveBeenCalled()
  })

  it('says when its branch is checked out in the main repository', () => {
    render(<SessionCard {...baseProps} isOpenedAsMain />)
    expect(screen.getByText('Main checkout')).toBeInTheDocument()
  })

  it('PR information renders when a PR is attached', () => {
    render(
      <SessionCard
        {...baseProps}
        pr={{
          number: 42,
          title: 'Add foo',
          state: 'OPEN',
          isDraft: false,
          ciStatus: 'success',
          headRefName: 'session/feat-x',
          requestedReviewers: [],
          reviews: [{ author: 'carol', state: 'APPROVED' }],
          commentsCount: 2,
        } as any}
      />
    )
    expect(screen.getByText('#42')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Open' })).toBeInTheDocument()
    expect(screen.getByText('Approved')).toHaveAttribute('title', 'Approved by carol')
    expect(screen.getByTitle('2 comments')).toHaveTextContent('2')
    const row = screen.getByRole('button', { name: 'feat/x, pull request #42 open, checks passed' })
    expect(row.title).toContain('#42 Add foo')
  })

  it('Delete shows a confirmation dialog and only fires onDelete after confirming', async () => {
    const user = userEvent.setup()
    const onDelete = vi.fn()
    render(<SessionCard {...baseProps} onDelete={onDelete} />)
    await user.click(screen.getByRole('button', { name: /Actions for feat\/x/ }))
    await user.click(screen.getByRole('menuitem', { name: 'Delete…' }))
    // Confirm dialog appears
    expect(screen.getByRole('dialog', { name: 'Delete session?' })).toBeInTheDocument()
    expect(onDelete).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Delete session' }))
    expect(onDelete).toHaveBeenCalled()
  })

  it('shows a Cloud indicator for cloud sessions', () => {
    render(
      <SessionCard
        {...baseProps}
        session={{ ...session, location: 'cloud', cloud: { sessionId: 'cs1', url: 'https://claude.ai/code/cs1' } }}
      />
    )
    expect(screen.getByRole('img', { name: 'Running in Claude Code on the web' })).toBeInTheDocument()
  })

  it('does not show the Cloud indicator for local sessions', () => {
    const { rerender } = render(<SessionCard {...baseProps} />)
    expect(screen.queryByTitle('Running in Claude Code on the web')).not.toBeInTheDocument()
    rerender(<SessionCard {...baseProps} session={{ ...session, location: 'local' }} />)
    expect(screen.queryByTitle('Running in Claude Code on the web')).not.toBeInTheDocument()
  })

  it('delete confirm offers no remote-branch option for a local session', async () => {
    const user = userEvent.setup()
    const onDelete = vi.fn()
    render(<SessionCard {...baseProps} onDelete={onDelete} />)
    await user.click(screen.getByRole('button', { name: /Actions for feat\/x/ }))
    await user.click(screen.getByRole('menuitem', { name: 'Delete…' }))
    expect(screen.getByText(/remove the worktree and local branch/)).toBeInTheDocument()
    expect(screen.queryByRole('checkbox')).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Delete session' }))
    expect(onDelete).toHaveBeenCalledWith(undefined)
  })

  it('delete confirm for a cloud session can also delete the remote branch (off by default)', async () => {
    const user = userEvent.setup()
    const onDelete = vi.fn()
    const cloudSession = {
      ...session,
      location: 'cloud',
      cloud: { sessionId: 'session_1', url: 'u', branch: 'session/feat-x' },
    }
    render(<SessionCard {...baseProps} session={cloudSession} onDelete={onDelete} />)
    await user.click(screen.getByRole('button', { name: /Actions for feat\/x/ }))
    await user.click(screen.getByRole('menuitem', { name: 'Delete…' }))
    const box = screen.getByRole('checkbox', { name: 'Also delete the remote branch origin/session/feat-x' })
    expect(box).not.toBeChecked()
    await user.click(box)
    await user.click(screen.getByRole('button', { name: 'Delete session' }))
    expect(onDelete).toHaveBeenCalledWith({ deleteRemoteBranch: true })
  })

  it('delete confirm for a cloud session leaves the remote branch when unchecked', async () => {
    const user = userEvent.setup()
    const onDelete = vi.fn()
    const cloudSession = { ...session, cloud: { sessionId: 'session_1', url: 'u' } }
    render(<SessionCard {...baseProps} session={cloudSession} onDelete={onDelete} />)
    await user.click(screen.getByRole('button', { name: /Actions for feat\/x/ }))
    await user.click(screen.getByRole('menuitem', { name: 'Delete…' }))
    expect(screen.getByRole('checkbox', { name: /origin\/session\/feat-x/ })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Delete session' }))
    expect(onDelete).toHaveBeenCalledWith(undefined)
  })

  it('delete confirm does not promise to delete a branch the app did not create', async () => {
    const user = userEvent.setup()
    render(<SessionCard {...baseProps} session={{ ...session, branchName: 'feature/theirs' }} />)
    await user.click(screen.getByRole('button', { name: /Actions for feat\/x/ }))
    await user.click(screen.getByRole('menuitem', { name: 'Delete…' }))
    expect(screen.getByText(/remove the worktree for/)).toBeInTheDocument()
  })

  describe('assigning a PR to a no-worktree session', () => {
    const root = { ...session, name: 'Planning chat', branchName: '', repoRoot: true }
    const prs = [
      { number: 42, title: 'Add foo', state: 'OPEN', isDraft: false, headRefName: 'foo' },
      { number: 7, title: 'Fix bar', state: 'OPEN', isDraft: true, headRefName: 'bar' },
    ] as any

    it('is not offered without onAssignPR (worktree sessions)', async () => {
      const user = userEvent.setup()
      render(<SessionCard {...baseProps} />)
      await user.click(screen.getByRole('button', { name: /Actions for feat\/x/ }))
      expect(screen.queryByRole('menuitem', { name: /pull request/ })).toBeNull()
    })

    it('picks a PR from the list', async () => {
      const user = userEvent.setup()
      const onAssignPR = vi.fn(async () => {})
      render(<SessionCard {...baseProps} session={root} assignablePRs={prs} onAssignPR={onAssignPR} />)
      await user.click(screen.getByRole('button', { name: /Actions for Planning chat/ }))
      await user.click(screen.getByRole('menuitem', { name: 'Assign pull request…' }))
      await user.type(screen.getByLabelText('Search or PR number'), 'bar')
      expect(screen.queryByText('Add foo')).toBeNull()
      await user.click(screen.getByRole('option', { name: /Fix bar/ }))
      expect(onAssignPR).toHaveBeenCalledWith(7)
    })

    it('assigns a typed number on Enter', async () => {
      const user = userEvent.setup()
      const onAssignPR = vi.fn(async () => {})
      render(<SessionCard {...baseProps} session={root} assignablePRs={prs} onAssignPR={onAssignPR} />)
      await user.click(screen.getByRole('button', { name: /Actions for Planning chat/ }))
      await user.click(screen.getByRole('menuitem', { name: 'Assign pull request…' }))
      await user.type(screen.getByLabelText('Search or PR number'), '#123{Enter}')
      expect(onAssignPR).toHaveBeenCalledWith(123)
    })

    it('shows the assigned number and can unassign it', async () => {
      const user = userEvent.setup()
      const onAssignPR = vi.fn(async () => {})
      render(<SessionCard {...baseProps} session={{ ...root, prNumber: 99 }} assignablePRs={prs} onAssignPR={onAssignPR} />)
      expect(screen.getByText('#99')).toBeInTheDocument()
      await user.click(screen.getByRole('button', { name: /Actions for Planning chat/ }))
      expect(screen.getByRole('menuitem', { name: 'Change pull request…' })).toBeInTheDocument()
      await user.click(screen.getByRole('menuitem', { name: 'Unassign pull request' }))
      expect(onAssignPR).toHaveBeenCalledWith(null)
    })
  })

  it("shows the latest claude.ai notification on a cloud session's card", () => {
    render(
      <SessionCard
        {...baseProps}
        notice={{ title: 'Claude needs your input', body: 'Approve running npm test?', kind: 'attention', at: 0 }}
      />,
    )
    expect(screen.getByTestId('session-cloud-notice')).toHaveTextContent('Claude needs your input — Approve running npm test?')
  })

  it('a cloud notice replaces the pull request line', () => {
    render(
      <SessionCard
        {...baseProps}
        pr={{ number: 42, title: 'Add foo', state: 'OPEN', isDraft: false, ciStatus: 'none', reviews: [], requestedReviewers: [], commentsCount: 0 } as any}
        notice={{ title: 'Claude finished', body: '', kind: 'completed', at: 0 }}
      />,
    )
    expect(screen.getByText('Claude finished')).toBeInTheDocument()
    expect(screen.queryByText('#42')).not.toBeInTheDocument()
  })
})
