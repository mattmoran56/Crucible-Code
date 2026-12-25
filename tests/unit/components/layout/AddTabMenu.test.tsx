import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AddTabMenu } from '../../../../src/renderer/components/layout/WorkspaceColumn'

describe('AddTabMenu', () => {
  it('offers New agent and New terminal, and no separate visual entry', async () => {
    render(<AddTabMenu columnId="c1" onAdd={vi.fn()} />)
    await userEvent.click(screen.getByRole('button', { name: 'Add tab' }))
    expect(screen.getByText('New agent')).toBeInTheDocument()
    expect(screen.getByText('New terminal')).toBeInTheDocument()
    expect(screen.queryByText('New Visual Agent')).not.toBeInTheDocument()
  })

  it('New agent adds an agent tab (rendered as a visual agent) and closes the menu', async () => {
    const onAdd = vi.fn()
    render(<AddTabMenu columnId="c1" onAdd={onAdd} />)
    await userEvent.click(screen.getByRole('button', { name: 'Add tab' }))
    await userEvent.click(screen.getByText('New agent'))
    expect(onAdd).toHaveBeenCalledWith('c1', 'agent')
    expect(screen.queryByText('New agent')).not.toBeInTheDocument()
  })

  it('closes on Escape', async () => {
    render(<AddTabMenu columnId="c1" onAdd={vi.fn()} />)
    await userEvent.click(screen.getByRole('button', { name: 'Add tab' }))
    expect(screen.getByRole('menu')).toBeInTheDocument()
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
  })

  it('New terminal still adds a plain terminal tab', async () => {
    const onAdd = vi.fn()
    render(<AddTabMenu columnId="c1" onAdd={onAdd} />)
    await userEvent.click(screen.getByRole('button', { name: 'Add tab' }))
    await userEvent.click(screen.getByText('New terminal'))
    expect(onAdd).toHaveBeenCalledWith('c1', 'terminal')
  })
})
