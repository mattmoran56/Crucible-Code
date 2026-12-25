import { describe, expect, it, vi } from 'vitest'
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ConfirmDialog, Dialog } from '../../../../src/renderer/components/ui'

const button = (name: string) => screen.getByRole('button', { name })

describe('ConfirmDialog', () => {
  it('asks with the action, and confirms with it', async () => {
    const onConfirm = vi.fn()
    const onClose = vi.fn()
    render(<ConfirmDialog open action="Delete note" onConfirm={onConfirm} onClose={onClose} />)
    expect(screen.getByRole('dialog', { name: 'Delete note?' })).toBeInTheDocument()
    await userEvent.click(button('Delete note'))
    expect(onConfirm).toHaveBeenCalledTimes(1)
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('does nothing on Cancel', async () => {
    const onConfirm = vi.fn()
    const onClose = vi.fn()
    render(<ConfirmDialog open action="Delete note" onConfirm={onConfirm} onClose={onClose} />)
    await userEvent.click(button('Cancel'))
    expect(onConfirm).not.toHaveBeenCalled()
    expect(onClose).toHaveBeenCalled()
  })

  it('stays open and busy until the work is done, whatever is pressed', async () => {
    let finish = () => {}
    const onConfirm = vi.fn(() => new Promise<void>((resolve) => (finish = resolve)))
    const onClose = vi.fn()
    render(<ConfirmDialog open action="Delete note" onConfirm={onConfirm} onClose={onClose} />)
    await userEvent.click(button('Delete note'))
    expect(button('Delete note')).toHaveAttribute('aria-busy', 'true')
    expect(button('Cancel')).toBeDisabled()
    await userEvent.keyboard('{Escape}')
    expect(onClose).not.toHaveBeenCalled()
    await act(async () => finish())
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})

describe('Dialog without a body', () => {
  it('leaves no empty padded area', () => {
    render(<Dialog open onClose={() => {}} title="Done" />)
    expect(screen.queryByTestId('dialog-body')).not.toBeInTheDocument()
  })
})
