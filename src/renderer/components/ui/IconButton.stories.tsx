import type { Meta, StoryObj } from '@storybook/react'
import { IconButton } from './IconButton'
import { MoreIcon, RefreshIcon, SettingsIcon, TrashIcon } from './icons'

const meta: Meta<typeof IconButton> = {
  title: 'UI/IconButton',
  component: IconButton,
  parameters: { layout: 'centered' },
}
export default meta

export const Default: StoryObj = {
  render: () => (
    <div className="flex flex-col gap-3">
      {(['sm', 'md'] as const).map((size) => (
        <div key={size} className="flex items-center gap-1">
          <IconButton size={size} label="More">
            <MoreIcon />
          </IconButton>
          <IconButton size={size} label="Settings" active>
            <SettingsIcon />
          </IconButton>
          <IconButton size={size} label="Refresh" loading>
            <RefreshIcon />
          </IconButton>
          <IconButton size={size} label="Refresh" disabled>
            <RefreshIcon />
          </IconButton>
          <IconButton size={size} label="Delete" variant="danger">
            <TrashIcon />
          </IconButton>
        </div>
      ))}
    </div>
  ),
}
