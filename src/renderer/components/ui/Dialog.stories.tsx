import type { Meta, StoryObj } from '@storybook/react'
import { Button } from './Button'
import { Dialog } from './Dialog'
import { Input } from './Input'

const noop = () => {}

const meta: Meta<typeof Dialog> = {
  title: 'UI/Dialog',
  component: Dialog,
  parameters: { layout: 'centered' },
  args: { open: true, onClose: noop },
}
export default meta

type Story = StoryObj<typeof Dialog>

export const Default: Story = {
  args: {
    title: 'New session',
    description: 'A worktree and a branch of its own.',
    children: <Input label="Session name" placeholder="fix-auth-bug" />,
    footer: (
      <>
        <Button variant="ghost">Cancel</Button>
        <Button>Create session</Button>
      </>
    ),
  },
}

export const Confirmation: Story = {
  args: {
    title: 'Delete session?',
    children: (
      <p className="text-text-muted">
        This removes the worktree and branch of <strong className="text-text">fix-auth-bug</strong>. It can't be
        undone.
      </p>
    ),
    footer: (
      <>
        <Button variant="ghost">Cancel</Button>
        <Button variant="danger">Delete session</Button>
      </>
    ),
  },
}

export const Tall: Story = {
  args: {
    title: 'Release notes',
    children: Array.from({ length: 60 }, (_, i) => (
      <p key={i} className="py-1">
        Line {i + 1}
      </p>
    )),
    footer: <Button>Done</Button>,
  },
}
