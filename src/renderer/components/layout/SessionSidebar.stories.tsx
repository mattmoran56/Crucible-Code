import type { Meta, StoryObj } from '@storybook/react'
import { SessionSidebar } from './SessionSidebar'
import { setupStoresForStory, resetStores } from '../../stories/helpers/storeSetup'

const meta: Meta<typeof SessionSidebar> = {
  title: 'Layout/SessionSidebar',
  component: SessionSidebar,
  parameters: { layout: 'fullscreen' },
  decorators: [
    (Story, { parameters }) => {
      resetStores()
      setupStoresForStory()
      return (
        <div style={{ height: '600px', width: parameters.sidebarWidth ?? 224, background: 'var(--color-bg-secondary)' }}>
          <Story />
        </div>
      )
    },
  ],
}
export default meta

type Story = StoryObj<typeof SessionSidebar>

export const Default: Story = {}

/** As narrow as the sidebar can be dragged. */
export const Narrow: Story = { parameters: { sidebarWidth: 184 } }

/** As wide as it can be dragged. */
export const Wide: Story = { parameters: { sidebarWidth: 400 } }
