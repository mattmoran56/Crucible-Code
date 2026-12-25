import type { Meta, StoryObj } from '@storybook/react'
import { Avatar } from './Avatar'
import { IconButton } from './IconButton'
import { FileIcon, PlusIcon } from './icons'
import { Pressable } from './Pressable'
import { ResizeHandle } from './ResizeHandle'
import { Sidebar, SidebarSection } from './Sidebar'
import { Spinner } from './Spinner'
import { Tooltip } from './Tooltip'

const meta: Meta = { title: 'UI/Other', parameters: { layout: 'centered' } }
export default meta

export const Avatars: StoryObj = {
  render: () => (
    <div className="flex items-center gap-2">
      <Avatar login="matt" size={16} />
      <Avatar login="octocat" />
      <Avatar login="hubot" size={28} />
    </div>
  ),
}

export const Spinners: StoryObj = {
  render: () => (
    <div className="flex items-center gap-4 text-sm text-text-muted">
      <Spinner label="Loading" />
      <Spinner size={20} className="text-accent" />
      <span className="flex items-center gap-2">
        <Spinner /> Checking out the branch
      </span>
    </div>
  ),
}

export const PressableRow: StoryObj = {
  render: () => (
    <Pressable className="flex w-72 items-center gap-2 px-3 py-1.5 text-sm text-text hover:bg-hover">
      <FileIcon className="text-text-muted" /> src/renderer/App.tsx
    </Pressable>
  ),
}

export const Tooltips: StoryObj = {
  render: () => (
    <div className="flex gap-6 text-sm text-text">
      {(['top', 'bottom', 'left'] as const).map((side) => (
        <Tooltip key={side} side={side} content={`Opens on the ${side}`}>
          <Pressable className="px-2 py-1">{side}</Pressable>
        </Tooltip>
      ))}
    </div>
  ),
}

export const SidebarWithResizeHandle: StoryObj = {
  render: () => (
    <div className="flex h-64 border border-border">
      <Sidebar className="w-60">
        <SidebarSection
          title="Sessions"
          badge={2}
          collapsible
          onToggle={() => {}}
          action={
            <IconButton label="New session">
              <PlusIcon />
            </IconButton>
          }
        >
          {['fix-auth-bug', 'usage-panel'].map((name) => (
            <Pressable key={name} className="block w-full px-2 py-1.5 text-sm text-text hover:bg-hover">
              {name}
            </Pressable>
          ))}
        </SidebarSection>
      </Sidebar>
      <ResizeHandle direction="horizontal" onMouseDown={() => {}} />
      <div className="w-40" />
    </div>
  ),
}
