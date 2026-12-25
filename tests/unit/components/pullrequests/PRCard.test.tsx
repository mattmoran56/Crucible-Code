import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { PRCard } from '../../../../src/renderer/components/pullrequests/PRCard'
import { usePRStore } from '../../../../src/renderer/stores/prStore'
import { DEFAULT_PR_LIST_DISPLAY } from '../../../../src/shared/prDisplay'

const basePR = {
  number: 42,
  title: 'Add PR review panel',
  headRefName: 'session/x',
  baseRefName: 'main',
  author: 'alice',
  assignees: ['alice'],
  requestedReviewers: ['carol'],
  createdAt: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(),
  updatedAt: new Date(Date.now() - 60 * 60 * 1000).toISOString(),
  isDraft: false,
  state: 'OPEN',
  ciStatus: 'success',
  labels: [{ name: 'bug', color: 'ff0000' }],
  commentsCount: 3,
  reviews: [],
} as any

beforeEach(() => usePRStore.setState({ currentUser: null, defaultBranch: null }))

describe('PRCard', () => {
  it('renders the title and #number', () => {
    render(<PRCard pr={basePR} isNew={false} isActive={false} onClick={() => {}} />)
    expect(screen.getByText(/Add PR review panel/)).toBeInTheDocument()
    expect(screen.getByText(/#42/)).toBeInTheDocument()
  })

  it('names the base branch only when it is not the default one', () => {
    usePRStore.setState({ defaultBranch: 'develop' })
    const { rerender } = render(<PRCard pr={{ ...basePR, baseRefName: 'develop' }} isNew={false} isActive={false} onClick={() => {}} />)
    expect(screen.queryByText(/into/)).not.toBeInTheDocument()
    rerender(<PRCard pr={basePR} isNew={false} isActive={false} onClick={() => {}} />)
    expect(screen.getByText(/into main/)).toBeInTheDocument()
  })

  it('marks an unseen PR in words too, not with weight alone', () => {
    render(<PRCard pr={basePR} isNew isActive={false} onClick={() => {}} />)
    expect(screen.getByRole('button', { name: /Add PR review panel \(new\)/ })).toBeInTheDocument()
  })

  it('says when my review is what it is waiting for', () => {
    usePRStore.setState({ currentUser: 'carol' })
    render(<PRCard pr={basePR} isNew={false} isActive={false} onClick={() => {}} />)
    expect(screen.getByText('Your review')).toBeInTheDocument()
  })

  it('leaves the usual wait for somebody else unsaid', () => {
    render(<PRCard pr={basePR} isNew={false} isActive={false} onClick={() => {}} />)
    expect(screen.queryByText(/review$/i)).not.toBeInTheDocument()
    expect(screen.queryByText('Awaiting review')).not.toBeInTheDocument()
  })

  it('shows the CI passed indicator for ciStatus=success', () => {
    render(<PRCard pr={basePR} isNew={false} isActive={false} onClick={() => {}} />)
    expect(screen.getByLabelText('CI passed')).toBeInTheDocument()
  })

  it('shows attention badge when needsAttention is true', () => {
    render(<PRCard pr={basePR} isNew={false} isActive={false} needsAttention onClick={() => {}} />)
    expect(screen.getByLabelText('Agent waiting for attention')).toBeInTheDocument()
  })

  it('clicking the card calls onClick', async () => {
    const user = userEvent.setup()
    const onClick = vi.fn()
    render(<PRCard pr={basePR} isNew={false} isActive={false} onClick={onClick} />)
    await user.click(screen.getByText(/Add PR review panel/))
    expect(onClick).toHaveBeenCalled()
  })

  it('hides labels when display.fields.labels is false', () => {
    render(
      <PRCard
        pr={basePR}
        isNew={false}
        isActive={false}
        onClick={() => {}}
        display={{ ...DEFAULT_PR_LIST_DISPLAY, fields: { ...DEFAULT_PR_LIST_DISPLAY.fields, labels: false } }}
      />
    )
    expect(screen.queryByText('bug')).not.toBeInTheDocument()
  })

  it('shows labels when display.fields.labels is true', () => {
    render(
      <PRCard
        pr={basePR}
        isNew={false}
        isActive={false}
        onClick={() => {}}
        display={{ ...DEFAULT_PR_LIST_DISPLAY, fields: { ...DEFAULT_PR_LIST_DISPLAY.fields, labels: true } }}
      />
    )
    expect(screen.getByText('bug')).toBeInTheDocument()
  })

  it('uses the merged icon for merged PRs', () => {
    render(
      <PRCard
        pr={{ ...basePR, state: 'MERGED' }}
        isNew={false}
        isActive={false}
        onClick={() => {}}
      />
    )
    expect(screen.getByTitle('Merged')).toBeInTheDocument()
  })

  it('uses the draft icon for drafts', () => {
    render(
      <PRCard
        pr={{ ...basePR, isDraft: true }}
        isNew={false}
        isActive={false}
        onClick={() => {}}
      />
    )
    expect(screen.getByTitle('Draft')).toBeInTheDocument()
  })
})
