import type { Meta, StoryObj } from '@storybook/react'
import { PairingPage } from './PairingPage'

const meta: Meta<typeof PairingPage> = {
  title: 'Remote/PairingPage',
  component: PairingPage,
  parameters: { layout: 'fullscreen' },
  args: { mode: 'cloud', onPaired: () => {} },
}
export default meta

type Story = StoryObj<typeof PairingPage>

export const Relay: Story = {}
export const SameNetwork: Story = { args: { mode: 'lan' } }
export const Failed: Story = {
  args: { mode: 'lan', initialError: 'That code is wrong or has expired. Check the one on your desktop.' },
}
