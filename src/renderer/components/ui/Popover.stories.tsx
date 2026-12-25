import { useRef, useState } from 'react'
import type { Meta, StoryObj } from '@storybook/react'
import { BranchCombobox } from './BranchCombobox'
import { Button } from './Button'
import { SectionLabel } from './Layout'
import { Popover } from './Popover'
import { Checkbox } from './Switch'

const meta: Meta<typeof Popover> = {
  title: 'UI/Popover',
  component: Popover,
  parameters: { layout: 'centered' },
}
export default meta

export const Default: StoryObj = {
  render: function Default() {
    const [open, setOpen] = useState(true)
    const [draft, setDraft] = useState(false)
    const anchor = useRef<HTMLButtonElement>(null)
    return (
      <>
        <Button ref={anchor} variant="secondary" onClick={() => setOpen(!open)}>
          Filter
        </Button>
        <Popover open={open} onClose={() => setOpen(false)} anchorRef={anchor} autoFocus aria-label="Filter" className="w-56 p-3">
          <SectionLabel className="mb-2">Show</SectionLabel>
          <Checkbox label="Drafts" checked={draft} onChange={setDraft} />
        </Popover>
      </>
    )
  },
}

export const Branches: StoryObj = {
  render: function Branches() {
    const [value, setValue] = useState('main')
    return (
      <BranchCombobox
        className="w-72"
        label="Base branch"
        value={value}
        onChange={setValue}
        onSelect={setValue}
        branches={['main', 'develop', 'session/fix-auth-bug', 'session/a-branch-with-a-name-longer-than-the-field']}
      />
    )
  },
}
