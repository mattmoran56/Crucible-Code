import type { Meta, StoryObj } from '@storybook/react'
import { Input } from './Input'

const meta: Meta<typeof Input> = {
  title: 'UI/Input',
  component: Input,
  parameters: { layout: 'centered' },
  args: { label: 'Session name', className: 'w-80' },
}
export default meta

type Story = StoryObj<typeof Input>

export const Default: Story = { args: { placeholder: 'fix-auth-bug' } }

export const WithHint: Story = {
  args: { placeholder: 'fix-auth-bug', hint: 'The branch will be session/<name>' },
}

export const WithError: Story = {
  args: { defaultValue: 'invalid name!', error: 'Name must be a valid git branch segment' },
}
