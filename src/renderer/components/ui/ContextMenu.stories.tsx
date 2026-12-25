import type { Meta, StoryObj } from '@storybook/react'
import { useContextMenu, type ContextMenuItem } from './ContextMenu'

function Demo({ items }: { items: Omit<ContextMenuItem, 'onClick'>[] }) {
  const { onContextMenu, menu } = useContextMenu()
  return (
    <div
      onContextMenu={(e) => onContextMenu(e, items.map((item) => ({ ...item, onClick: () => {} })))}
      className="flex h-52 w-80 select-none items-center justify-center rounded-lg border border-border bg-bg-secondary text-sm text-text-muted"
    >
      Right-click anywhere
      {menu}
    </div>
  )
}

const meta: Meta<typeof Demo> = {
  title: 'UI/ContextMenu',
  component: Demo,
  parameters: { layout: 'centered' },
}
export default meta

type Story = StoryObj<typeof Demo>

export const FileExplorer: Story = {
  args: {
    items: [
      { label: 'Open' },
      { label: 'Copy relative path' },
      { label: 'Copy absolute path', separatorAfter: true },
      { label: 'Reveal in Finder' },
      { label: 'Delete file', variant: 'danger' },
    ],
  },
}

export const ChangedFiles: Story = {
  args: {
    items: [
      { label: 'Open' },
      { label: 'Reveal in Finder' },
      { label: 'Copy path', separatorAfter: true },
      { label: 'Stage file' },
      { label: 'Unstage file' },
      { label: 'Stash this file', separatorAfter: true },
      { label: 'Discard changes', variant: 'danger' },
    ],
  },
}
