import { useState } from 'react'
import type { Meta, StoryObj } from '@storybook/react'
import { ListBox, ListItem } from './ListBox'

const meta: Meta<typeof ListBox> = {
  title: 'UI/ListBox',
  component: ListBox,
  parameters: { layout: 'centered' },
}
export default meta

const ITEMS = [
  'Add PR review panel',
  'Fix terminal resize',
  'Add syntax highlighting',
  'Implement session indicators',
  'Add notification badges',
]

export const Default: StoryObj = {
  render: function Default() {
    const [selected, setSelected] = useState(0)
    return (
      <ListBox label="Commits" className="w-72" onSelect={setSelected}>
        {ITEMS.map((item, i) => (
          <ListItem
            key={item}
            selected={i === selected}
            onClick={() => setSelected(i)}
            className="px-3 py-1.5 text-sm text-text"
          >
            {item}
          </ListItem>
        ))}
      </ListBox>
    )
  },
}
