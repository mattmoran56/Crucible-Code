import { useRef, useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Button, Dialog, DropdownMenu, Popover, useContextMenu } from '../../../../src/renderer/components/ui'

function Panel({ autoFocus, children }: { autoFocus?: boolean; children?: React.ReactNode }) {
  const [open, setOpen] = useState(false)
  const anchor = useRef<HTMLButtonElement>(null)
  return (
    <>
      <button ref={anchor} onClick={() => setOpen(!open)}>
        trigger
      </button>
      <p>elsewhere</p>
      <Popover open={open} onClose={() => setOpen(false)} anchorRef={anchor} autoFocus={autoFocus} aria-label="panel">
        <button>inside</button>
        {children}
      </Popover>
    </>
  )
}

const inside = () => screen.queryByRole('button', { name: 'inside' })

describe('Popover', () => {
  it('closes on a click outside but not inside, and toggles from its trigger', async () => {
    render(<Panel />)
    const trigger = screen.getByRole('button', { name: 'trigger' })
    await userEvent.click(trigger)
    await userEvent.click(inside()!)
    expect(inside()).toBeInTheDocument()
    await userEvent.click(trigger)
    expect(inside()).not.toBeInTheDocument()
    await userEvent.click(trigger)
    await userEvent.click(screen.getByText('elsewhere'))
    expect(inside()).not.toBeInTheDocument()
  })

  it('gives focus back when it closes with focus inside', async () => {
    render(<Panel autoFocus />)
    await userEvent.click(screen.getByRole('button', { name: 'trigger' }))
    await userEvent.tab()
    expect(inside()).toHaveFocus()
    await userEvent.keyboard('{Escape}')
    expect(screen.getByRole('button', { name: 'trigger' })).toHaveFocus()
  })

  it('leaves the parent open when a nested one is used or dismissed', async () => {
    const pick = vi.fn()
    render(
      <Panel>
        <DropdownMenu items={[{ label: 'Pick', onClick: pick }]}>
          <button>nested</button>
        </DropdownMenu>
      </Panel>
    )
    await userEvent.click(screen.getByRole('button', { name: 'trigger' }))
    await userEvent.click(screen.getByRole('button', { name: 'nested' }))
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
    expect(inside()).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'nested' }))
    await userEvent.click(screen.getByRole('menuitem', { name: 'Pick' }))
    expect(pick).toHaveBeenCalled()
    expect(inside()).toBeInTheDocument()

    await userEvent.keyboard('{Escape}')
    expect(inside()).not.toBeInTheDocument()
  })

  it('keeps clicks and keys from the row that rendered it', async () => {
    const row = vi.fn()
    const act = vi.fn()
    render(
      <div onClick={row} onKeyDown={row}>
        <DropdownMenu items={[{ label: 'Delete', onClick: act }]}>
          <button>more</button>
        </DropdownMenu>
      </div>
    )
    screen.getByRole('button', { name: 'more' }).focus()
    await userEvent.keyboard('{Enter}')
    await userEvent.keyboard('{Enter}')
    expect(act).toHaveBeenCalledTimes(1)
    expect(row).not.toHaveBeenCalled()
  })
})

describe('menu keyboard', () => {
  const items = [
    { label: 'One', onClick: vi.fn() },
    { label: 'Two', onClick: vi.fn(), disabled: true },
    { label: 'Three', onClick: vi.fn() },
  ]
  const item = (name: string) => screen.getByRole('menuitem', { name })

  it('opens from the keyboard on the first item, and arrows skip disabled ones and wrap', async () => {
    render(
      <DropdownMenu items={items}>
        <button>more</button>
      </DropdownMenu>
    )
    const trigger = screen.getByRole('button', { name: 'more' })
    expect(trigger).toHaveAttribute('aria-expanded', 'false')
    trigger.focus()
    await userEvent.keyboard('{ArrowDown}')
    expect(trigger).toHaveAttribute('aria-expanded', 'true')
    expect(item('One')).toHaveFocus()
    await userEvent.keyboard('{ArrowDown}')
    expect(item('Three')).toHaveFocus()
    await userEvent.keyboard('{ArrowDown}')
    expect(item('One')).toHaveFocus()
    await userEvent.keyboard('{End}')
    expect(item('Three')).toHaveFocus()
    await userEvent.keyboard('{Escape}')
    expect(trigger).toHaveFocus()
  })

  it('starts on the ticked choice', async () => {
    render(
      <DropdownMenu items={[{ label: 'A', checked: false, onClick() {} }, { label: 'B', checked: true, onClick() {} }]}>
        <button>sort</button>
      </DropdownMenu>
    )
    screen.getByRole('button', { name: 'sort' }).focus()
    await userEvent.keyboard('{Enter}')
    expect(screen.getByRole('menuitemradio', { name: 'B' })).toHaveFocus()
  })

  it('takes arrow keys after a mouse opened it, from either end', async () => {
    function Row() {
      const { onContextMenu, menu } = useContextMenu()
      return (
        <div onContextMenu={(e) => onContextMenu(e, items)}>
          row
          {menu}
        </div>
      )
    }
    render(<Row />)
    await userEvent.pointer({ keys: '[MouseRight]', target: screen.getByText('row') })
    await userEvent.keyboard('{ArrowUp}')
    expect(item('Three')).toHaveFocus()
  })

  it('closes on Tab', async () => {
    render(
      <DropdownMenu items={items}>
        <button>more</button>
      </DropdownMenu>
    )
    await userEvent.click(screen.getByRole('button', { name: 'more' }))
    await userEvent.tab()
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
  })
})

describe('Escape with several layers open', () => {
  function Nested({ onOuter }: { onOuter: () => void }) {
    const [inner, setInner] = useState(false)
    return (
      <Dialog open onClose={onOuter} title="Outer">
        <Button onClick={() => setInner(true)}>open inner</Button>
        <DropdownMenu items={[{ label: 'Item', onClick() {} }]}>
          <button>menu</button>
        </DropdownMenu>
        <Dialog open={inner} onClose={() => setInner(false)} title="Inner" />
      </Dialog>
    )
  }

  it('closes only the topmost: menu, then inner dialog, then outer', async () => {
    const onOuter = vi.fn()
    const page = vi.fn()
    window.addEventListener('keydown', page)
    render(<Nested onOuter={onOuter} />)

    await userEvent.click(screen.getByRole('button', { name: 'menu' }))
    page.mockClear()
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
    expect(onOuter).not.toHaveBeenCalled()

    await userEvent.click(screen.getByRole('button', { name: 'open inner' }))
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('dialog', { name: 'Inner' })).not.toBeInTheDocument()
    expect(onOuter).not.toHaveBeenCalled()

    await userEvent.keyboard('{Escape}')
    expect(onOuter).toHaveBeenCalledTimes(1)
    expect(page).not.toHaveBeenCalled()
    window.removeEventListener('keydown', page)
  })
})
