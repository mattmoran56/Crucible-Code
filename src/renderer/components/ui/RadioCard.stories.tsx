import { useState } from 'react'
import type { Meta, StoryObj } from '@storybook/react'
import { RadioCard } from './RadioCard'

const meta: Meta<typeof RadioCard> = {
  title: 'UI/RadioCard',
  component: RadioCard,
  parameters: { layout: 'centered' },
}
export default meta

const MODES = [
  { id: 'fast', label: 'Efficient', description: 'One reviewer; stops at the first clean round' },
  { id: 'full', label: 'Thorough', description: 'Several reviewers, and a second look at every fix' },
]

export const Default: StoryObj = {
  render: function Default() {
    const [mode, setMode] = useState('fast')
    return (
      <div role="radiogroup" aria-label="Mode" className="grid w-96 grid-cols-2 gap-2">
        {MODES.map(({ id, ...card }) => (
          <RadioCard key={id} {...card} checked={id === mode} onSelect={() => setMode(id)} />
        ))}
      </div>
    )
  },
}
