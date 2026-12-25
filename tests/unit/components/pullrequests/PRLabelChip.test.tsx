import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { PRLabelChip } from '../../../../src/renderer/components/pullrequests/PRLabelChip'

describe('PRLabelChip', () => {
  it('renders the label name', () => {
    render(<PRLabelChip label={{ name: 'bug', color: 'ff0000', description: '' } as any} />)
    expect(screen.getByText('bug')).toBeInTheDocument()
  })

  it('shows the colour as a dot and leaves the text to the theme', () => {
    render(<PRLabelChip label={{ name: 'feat', color: '00ff00' }} />)
    const chip = screen.getByText('feat').parentElement!
    expect(chip.getAttribute('style')).toBeNull()
    expect((chip.firstElementChild as HTMLElement).style.backgroundColor).toBe('rgb(0, 255, 0)')
  })

  it('has a neutral dot when GitHub sends no colour', () => {
    render(<PRLabelChip label={{ name: 'x', color: '' }} />)
    const dot = screen.getByText('x').parentElement!.firstElementChild as HTMLElement
    expect(dot.style.backgroundColor).toBe('rgb(136, 136, 136)')
  })

  it('explains itself in the tooltip when it has a description', () => {
    render(<PRLabelChip label={{ name: 'enhancement', color: 'cccccc', description: 'a polish task' }} />)
    expect(screen.getByText('enhancement').parentElement).toHaveAttribute('title', 'enhancement: a polish task')
  })
})
