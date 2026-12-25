import { describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { SettingsSidebar } from '../../../../src/renderer/components/settings/SettingsSidebar'

const projects = [
  { id: 'p1', name: 'Alpha', repoPath: '/a' },
  { id: 'p2', name: 'Beta', repoPath: '/b' },
]

function setup(overrides: Partial<React.ComponentProps<typeof SettingsSidebar>> = {}) {
  const props = {
    active: 'appearance' as const,
    onChange: vi.fn(),
    projects,
    projectId: 'p1',
    onProjectChange: vi.fn(),
    ...overrides,
  }
  render(<SettingsSidebar {...props} />)
  return { ...props, user: userEvent.setup() }
}
const labels = () => within(screen.getByRole('navigation')).getAllByRole('button').map((b) => b.textContent)

describe('SettingsSidebar', () => {
  it('groups every section, in order', () => {
    setup()
    expect(screen.getAllByRole('heading').map((h) => h.textContent)).toEqual([
      'General',
      'Claude',
      'Sessions',
      'Project settings',
    ])
    expect(labels()).toEqual([
      'Appearance',
      'Dictation',
      'Custom buttons',
      'About',
      'Accounts',
      'Usage & limits',
      'Cloud sessions',
      'Cleanup after merge',
      'Projects',
      'New session defaults',
      'Startup prompts',
      'Pull request list',
      'Review loop',
      'Notion',
      'Sandboxer',
    ])
  })

  it('without projects, keeps only what has defaults to edit and drops the picker', () => {
    setup({ projects: [], projectId: '' })
    expect(within(screen.getByRole('region', { name: 'Project settings' })).getAllByRole('button').map((b) => b.textContent)).toEqual([
      'Pull request list',
      'Review loop',
    ])
    expect(screen.queryByRole('button', { name: 'Projects' })).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Project')).not.toBeInTheDocument()
  })

  it('reports the section clicked and marks the current one', async () => {
    const { user, onChange } = setup({ active: 'review-loop' })
    expect(screen.getByRole('button', { name: 'Review loop' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('button', { name: 'About' })).not.toHaveAttribute('aria-current')
    await user.click(screen.getByRole('button', { name: 'About' }))
    expect(onChange).toHaveBeenCalledWith('about')
  })

  it('has one project picker for the whole group', async () => {
    const { user, onProjectChange } = setup()
    const picker = screen.getByLabelText('Project')
    expect(picker).toHaveValue('p1')
    await user.selectOptions(picker, 'Beta')
    expect(onProjectChange).toHaveBeenCalledWith('p2')
  })

  it('says whether the optional integrations are on', () => {
    setup({ enabled: { notion: true, sandboxer: false } })
    expect(screen.getByRole('button', { name: /^Notion/ })).toHaveTextContent('On')
    expect(screen.getByRole('button', { name: /^Sandboxer/ })).toHaveTextContent('Off')
  })

  it('filters by page name and by setting name', async () => {
    const { user, onChange } = setup()
    const filter = screen.getByLabelText('Filter settings')
    await user.type(filter, 'reset delay')
    expect(labels()).toEqual(['Usage & limitsReset delay'])
    await user.keyboard('{Enter}')
    expect(onChange).toHaveBeenCalledWith('usage')

    await user.clear(filter)
    await user.type(filter, 'nothing like this')
    expect(screen.getByText(/No setting matches/)).toBeInTheDocument()
  })

  it('Escape clears the filter before it can close settings', async () => {
    const onEscape = vi.fn()
    window.addEventListener('keydown', onEscape)
    const { user } = setup()
    const filter = screen.getByLabelText('Filter settings')
    await user.type(filter, 'x')
    onEscape.mockClear()
    await user.keyboard('{Escape}')
    expect(filter).toHaveValue('')
    expect(onEscape).not.toHaveBeenCalled()
    await user.keyboard('{Escape}')
    expect(onEscape).toHaveBeenCalledTimes(1)
    window.removeEventListener('keydown', onEscape)
  })
})
