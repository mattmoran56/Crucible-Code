import React from 'react'
import type { Meta, StoryObj } from '@storybook/react'
import { CreatingSessionCard } from './CreatingSessionCard'

const meta: Meta<typeof CreatingSessionCard> = {
  title: 'Sessions/CreatingSessionCard',
  component: CreatingSessionCard,
  decorators: [
    (Story) => (
      <div style={{ width: 260 }} className="bg-bg-secondary">
        <Story />
      </div>
    ),
  ],
  args: { onOpen: () => {}, onDismiss: () => {} },
}
export default meta

type Story = StoryObj<typeof CreatingSessionCard>

/** A session the New Session dialog handed off, while its branch is made. */
export const CreatingBranch: Story = {
  args: {
    creating: { id: 'c1', projectId: 'p1', label: 'Add a dark mode toggle', location: 'cloud', phase: 'branch' },
  },
}

/** Clicked while loading: it opens once ready. */
export const OpensWhenReady: Story = {
  args: {
    creating: { id: 'c1', projectId: 'p1', label: 'fix-auth-bug', location: 'local', phase: 'starting', openWhenReady: true },
  },
}

/** Setup failed: the error stays on the card until dismissed. */
export const Failed: Story = {
  args: {
    creating: {
      id: 'c1',
      projectId: 'p1',
      label: 'fix-auth-bug',
      location: 'local',
      phase: 'branch',
      error: "fatal: a branch named 'fix/auth' already exists",
    },
  },
}
