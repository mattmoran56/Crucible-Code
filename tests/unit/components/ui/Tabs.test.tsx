import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Tab, Tabs } from '../../../../src/renderer/components/ui'

const setup = () => {
  const onClick = vi.fn()
  render(
    <Tabs label="Views">
      <Tab active>One</Tab>
      <Tab disabled>Two</Tab>
      <Tab onClick={onClick} trailing={<span>3</span>}>
        Three
      </Tab>
    </Tabs>
  )
  return onClick
}
const tab = (name: string) => screen.getByRole('tab', { name })

describe('Tabs', () => {
  it('names the list and marks the active tab', () => {
    setup()
    expect(screen.getByRole('tablist', { name: 'Views' })).toBeInTheDocument()
    expect(tab('One')).toHaveAttribute('aria-selected', 'true')
    expect(tab('Three 3')).toHaveAttribute('aria-selected', 'false')
  })

  it('moves between enabled tabs with the arrow keys, Home and End, wrapping', async () => {
    const onClick = setup()
    tab('One').focus()
    await userEvent.keyboard('{ArrowRight}')
    expect(tab('Three 3')).toHaveFocus()
    expect(onClick).not.toHaveBeenCalled()
    await userEvent.keyboard('{Enter}')
    expect(onClick).toHaveBeenCalled()
    await userEvent.keyboard('{ArrowRight}')
    expect(tab('One')).toHaveFocus()
    await userEvent.keyboard('{End}')
    expect(tab('Three 3')).toHaveFocus()
    await userEvent.keyboard('{Home}')
    expect(tab('One')).toHaveFocus()
  })
})
