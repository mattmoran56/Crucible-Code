import type { Meta, StoryObj } from '@storybook/react'
import { Button, type ButtonVariant } from './Button'
import { PlusIcon, RefreshIcon, TrashIcon } from './icons'

const meta: Meta<typeof Button> = {
  title: 'UI/Button',
  component: Button,
  parameters: { layout: 'centered' },
  argTypes: {
    variant: { control: 'select', options: ['primary', 'secondary', 'ghost', 'danger'] },
    size: { control: 'select', options: ['sm', 'md'] },
  },
}
export default meta

type Story = StoryObj<typeof Button>

export const Primary: Story = { args: { children: 'Create session', variant: 'primary' } }
export const Secondary: Story = { args: { children: 'Open on GitHub', variant: 'secondary' } }
export const Ghost: Story = { args: { children: 'Cancel', variant: 'ghost' } }
export const Danger: Story = { args: { children: 'Delete session', variant: 'danger' } }
export const Loading: Story = { args: { children: 'Create session', variant: 'primary', loading: true } }
export const Small: Story = { args: { children: 'Push', variant: 'primary', size: 'sm' } }
export const Disabled: Story = { args: { children: 'Create session', variant: 'primary', disabled: true } }

const VARIANTS: ButtonVariant[] = ['primary', 'secondary', 'ghost', 'danger']

export const All: Story = {
  render: () => (
    <div className="flex flex-col gap-3">
      {VARIANTS.map((variant) => (
        <div key={variant} className="flex items-center gap-2">
          <Button variant={variant}>Label</Button>
          <Button variant={variant} icon={variant === 'danger' ? TrashIcon : PlusIcon}>
            With icon
          </Button>
          <Button variant={variant} loading icon={PlusIcon}>
            Loading
          </Button>
          <Button variant={variant} disabled>
            Disabled
          </Button>
          <Button variant={variant} size="sm">
            Small
          </Button>
          <Button variant={variant} size="sm" icon={RefreshIcon}>
            Small
          </Button>
        </div>
      ))}
    </div>
  ),
}
