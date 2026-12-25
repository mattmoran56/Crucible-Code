import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Checkbox, Switch } from '../../../../src/renderer/components/ui'

describe('Switch', () => {
  it('reports the opposite of what it shows, by mouse and keyboard', async () => {
    const onChange = vi.fn()
    const { rerender } = render(<Switch label="Sandbox" checked={false} onChange={onChange} />)
    const control = screen.getByRole('switch', { name: 'Sandbox' })
    expect(control).not.toBeChecked()
    await userEvent.click(control)
    expect(onChange).toHaveBeenLastCalledWith(true)
    rerender(<Switch label="Sandbox" checked onChange={onChange} />)
    expect(control).toBeChecked()
    await userEvent.keyboard(' ')
    expect(onChange).toHaveBeenLastCalledWith(false)
  })

  it('does nothing while disabled', async () => {
    const onChange = vi.fn()
    render(<Switch label="Sandbox" checked={false} disabled onChange={onChange} />)
    await userEvent.click(screen.getByRole('switch'))
    expect(onChange).not.toHaveBeenCalled()
  })
})

describe('Checkbox', () => {
  it('is named by its label alone and described by its hint', () => {
    render(<Checkbox label="Start in auto mode" hint="Asks before risky steps" checked onChange={() => {}} />)
    const box = screen.getByRole('checkbox', { name: 'Start in auto mode' })
    expect(box).toBeChecked()
    expect(box).toHaveAccessibleDescription('Asks before risky steps')
  })

  it('toggles from a click on the label or the hint', async () => {
    const onChange = vi.fn()
    render(<Checkbox label="Auto" hint="Hint" checked={false} onChange={onChange} id="mine" />)
    await userEvent.click(screen.getByText('Auto'))
    await userEvent.click(screen.getByText('Hint'))
    expect(onChange.mock.calls).toEqual([[true], [true]])
  })
})
