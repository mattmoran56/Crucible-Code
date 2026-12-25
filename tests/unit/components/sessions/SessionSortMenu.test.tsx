import { beforeEach, describe, expect, it } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { SessionSortMenu } from '../../../../src/renderer/components/sessions/SessionSortMenu'
import { useSessionViewStore } from '../../../../src/renderer/stores/sessionViewStore'

const TRIGGER = { name: 'Sort & group sessions' }

const option = (name: string) => screen.getByRole('menuitemradio', { name })

async function openMenu(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', TRIGGER))
}

describe('SessionSortMenu', () => {
  beforeEach(() => {
    localStorage.clear()
    useSessionViewStore.setState({ sortBy: 'created', groupBy: 'none', collapsedGroups: {} })
  })

  it('renders the trigger icon button', () => {
    render(<SessionSortMenu />)
    expect(screen.getByRole('button', TRIGGER)).toBeInTheDocument()
  })

  it('keeps the menu closed initially', () => {
    render(<SessionSortMenu />)
    expect(screen.queryByText('Sort by')).not.toBeInTheDocument()
    expect(screen.queryByText('Group by')).not.toBeInTheDocument()
  })

  it('clicking the trigger opens the menu with both section headings', async () => {
    const user = userEvent.setup()
    render(<SessionSortMenu />)
    await openMenu(user)
    expect(screen.getByText('Sort by')).toBeInTheDocument()
    expect(screen.getByText('Group by')).toBeInTheDocument()
  })

  it('lists all sort and group options', async () => {
    const user = userEvent.setup()
    render(<SessionSortMenu />)
    await openMenu(user)
    expect(screen.getAllByRole('menuitemradio').map((o) => o.textContent)).toEqual([
      'Last active',
      'Created',
      'Name',
      'None',
      'PR status',
    ])
  })

  it('checkmarks the current sort option', async () => {
    const user = userEvent.setup()
    render(<SessionSortMenu />)
    await openMenu(user)
    expect(option('Created')).toBeChecked()
    // Name option has no checkmark
    expect(option('Name')).not.toBeChecked()
  })

  it('checkmarks the current group option', async () => {
    const user = userEvent.setup()
    render(<SessionSortMenu />)
    await openMenu(user)
    expect(option('None')).toBeChecked()
    expect(option('PR status')).not.toBeChecked()
  })

  it('clicking Name sets sortBy in the store', async () => {
    const user = userEvent.setup()
    render(<SessionSortMenu />)
    await openMenu(user)
    await user.click(option('Name'))
    expect(useSessionViewStore.getState().sortBy).toBe('name')
  })

  it('clicking PR Status sets groupBy in the store', async () => {
    const user = userEvent.setup()
    render(<SessionSortMenu />)
    await openMenu(user)
    await user.click(option('PR status'))
    expect(useSessionViewStore.getState().groupBy).toBe('prStatus')
  })

  it('keeps the menu open after picking an option', async () => {
    const user = userEvent.setup()
    render(<SessionSortMenu />)
    await openMenu(user)
    await user.click(option('Name'))
    expect(screen.getByText('Sort by')).toBeInTheDocument()
  })

  it('moves the checkmark when the sort changes', async () => {
    const user = userEvent.setup()
    render(<SessionSortMenu />)
    await openMenu(user)
    await user.click(option('Name'))
    expect(option('Name')).toBeChecked()
    expect(option('Created')).not.toBeChecked()
  })

  it('persists the selection to localStorage', async () => {
    const user = userEvent.setup()
    render(<SessionSortMenu />)
    await openMenu(user)
    await user.click(option('Name'))
    const persisted = JSON.parse(localStorage.getItem('codecrucible-session-view')!)
    expect(persisted.sortBy).toBe('name')
  })

  it('Escape closes the menu', async () => {
    const user = userEvent.setup()
    render(<SessionSortMenu />)
    await openMenu(user)
    await user.keyboard('{Escape}')
    expect(screen.queryByText('Sort by')).not.toBeInTheDocument()
  })

  it('a mousedown outside closes the menu', async () => {
    const user = userEvent.setup()
    render(<SessionSortMenu />)
    await openMenu(user)
    fireEvent.mouseDown(document.body)
    expect(screen.queryByText('Sort by')).not.toBeInTheDocument()
  })

  it('clicking the trigger again toggles the menu shut', async () => {
    const user = userEvent.setup()
    render(<SessionSortMenu />)
    await openMenu(user)
    expect(screen.getByText('Sort by')).toBeInTheDocument()
    await openMenu(user)
    expect(screen.queryByText('Sort by')).not.toBeInTheDocument()
  })

  it('shows as switched on only when the list is not in its default order', () => {
    render(<SessionSortMenu />)
    const trigger = screen.getByRole('button', TRIGGER)
    expect(trigger).not.toHaveAttribute('data-active')
    act(() => useSessionViewStore.setState({ sortBy: 'name' }))
    expect(trigger).toHaveAttribute('data-active', 'true')
    act(() => useSessionViewStore.setState({ sortBy: 'created', groupBy: 'prStatus' }))
    expect(trigger).toHaveAttribute('data-active', 'true')
  })

  it('reflects store state set before opening the menu', async () => {
    const user = userEvent.setup()
    useSessionViewStore.setState({ sortBy: 'name', groupBy: 'prStatus' })
    render(<SessionSortMenu />)
    await openMenu(user)
    expect(option('Name')).toBeChecked()
    expect(option('PR status')).toBeChecked()
  })
})
