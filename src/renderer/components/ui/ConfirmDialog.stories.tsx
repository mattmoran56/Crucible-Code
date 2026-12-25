import type { Meta, StoryObj } from '@storybook/react'
import { ConfirmDialog } from './ConfirmDialog'

const meta: Meta<typeof ConfirmDialog> = {
  title: 'UI/ConfirmDialog',
  component: ConfirmDialog,
  args: { open: true, onClose: () => {}, onConfirm: () => {} },
}
export default meta

type Story = StoryObj<typeof ConfirmDialog>

export const Destructive: Story = {
  args: { action: 'Delete note', children: "“Release plan” will be deleted. This can't be undone." },
}

export const Primary: Story = {
  args: { action: 'Teleport session', variant: 'primary', children: 'It comes down to your machine and continues here.' },
}
