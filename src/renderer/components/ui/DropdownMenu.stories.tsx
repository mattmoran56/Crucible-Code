import type { Meta, StoryObj } from '@storybook/react'
import { Button } from './Button'
import { DropdownMenu } from './DropdownMenu'
import { IconButton } from './IconButton'
import { CopyIcon, EditIcon, MoreIcon, SortIcon, TrashIcon } from './icons'

const meta: Meta<typeof DropdownMenu> = {
  title: 'UI/DropdownMenu',
  component: DropdownMenu,
  parameters: { layout: 'centered' },
}
export default meta

const noop = () => {}

export const Actions: StoryObj = {
  render: () => (
    <DropdownMenu
      items={[
        { label: 'Rename', icon: EditIcon, hint: 'F2', onClick: noop },
        { label: 'Copy branch', icon: CopyIcon, onClick: noop },
        { label: 'Not now', disabled: true, icon: CopyIcon, onClick: noop, separatorAfter: true },
        { label: 'Delete session', icon: TrashIcon, variant: 'danger', onClick: noop },
      ]}
    >
      <IconButton label="More">
        <MoreIcon />
      </IconButton>
    </DropdownMenu>
  ),
}

export const Choices: StoryObj = {
  render: () => (
    <DropdownMenu
      align="start"
      items={[
        { label: 'Newest first', checked: true, onClick: noop },
        { label: 'Oldest first', checked: false, onClick: noop },
        { label: 'Name', checked: false, onClick: noop },
      ]}
    >
      <Button variant="ghost" size="sm" icon={SortIcon}>
        Sort
      </Button>
    </DropdownMenu>
  ),
}
