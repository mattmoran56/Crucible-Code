import { useState } from 'react'
import type { Meta, StoryObj } from '@storybook/react'
import { CountBadge } from './Badge'
import { AgentIcon, ReviewIcon, TerminalIcon } from './icons'
import { Tab, Tabs } from './Tabs'

// The title keeps the story ids the screenshot tests use.
const meta: Meta<typeof Tabs> = {
  title: 'UI/TabBar',
  component: Tabs,
  parameters: { layout: 'padded' },
}
export default meta

const TABS = [
  { id: 'agent', label: 'Agent', icon: AgentIcon, count: 0 },
  { id: 'review', label: 'Review', icon: ReviewIcon, count: 2 },
  { id: 'terminal', label: 'Terminal', icon: TerminalIcon, count: 0 },
]

export const Default: StoryObj = {
  render: function Default() {
    const [active, setActive] = useState('agent')
    return (
      <Tabs label="Session views" className="border-b border-border">
        {TABS.map(({ id, label, icon, count }) => (
          <Tab
            key={id}
            active={id === active}
            icon={icon}
            trailing={<CountBadge count={count} />}
            onClick={() => setActive(id)}
          >
            {label}
          </Tab>
        ))}
      </Tabs>
    )
  },
}
