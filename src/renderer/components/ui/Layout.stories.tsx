import { useState } from 'react'
import type { Meta, StoryObj } from '@storybook/react'
import { Button } from './Button'
import { IconButton } from './IconButton'
import { MoreIcon, NotesIcon, PlusIcon } from './icons'
import { Banner, Card, EmptyState, Kbd, PageHeader, PanelHeader, SectionLabel, SettingRow, Stat } from './Layout'
import { Select } from './Field'
import { Switch } from './Switch'

const meta: Meta = { title: 'UI/Layout', parameters: { layout: 'padded' } }
export default meta

export const PanelHeaders: StoryObj = {
  render: () => (
    <div className="w-80 border border-border bg-bg-secondary">
      <PanelHeader
        title="Sessions"
        count={12}
        meta="3 running"
        actions={
          <>
            <IconButton label="New session">
              <PlusIcon />
            </IconButton>
            <IconButton label="More">
              <MoreIcon />
            </IconButton>
          </>
        }
      />
      <div className="p-3">
        <SectionLabel>Needs you</SectionLabel>
        <p className="mt-1 text-sm text-text">
          Press <Kbd>⌘K</Kbd> to open a session.
        </p>
      </div>
      <PanelHeader title="A title far too long for the width it has" meta="and meta text" className="border-t" />
    </div>
  ),
}

export const SettingsPage: StoryObj = {
  render: function SettingsPage() {
    const [on, setOn] = useState(true)
    return (
      <div className="w-[36rem]">
        <PageHeader
          title="Notifications"
          description="When Crucible tells you a session needs something."
          actions={<Button variant="secondary">Send a test</Button>}
        />
        <Card>
          <SettingRow label="Notify me when a session needs input" description="Shown even while Crucible is in front">
            <Switch label="Notify me when a session needs input" checked={on} onChange={setOn} />
          </SettingRow>
          <SettingRow label="Sound">
            <Select aria-label="Sound">
              <option>None</option>
              <option>Chime</option>
            </Select>
          </SettingRow>
        </Card>
      </div>
    )
  },
}

export const Banners: StoryObj = {
  render: () => (
    <div className="flex w-[32rem] flex-col gap-3">
      <Banner tone="info">Notes changed on disk.</Banner>
      <Banner tone="success">The review loop finished with nothing left to fix.</Banner>
      <Banner tone="warning" actions={<Button size="sm" variant="secondary">Switch</Button>}>
        This session is on another branch.
      </Banner>
      <Banner tone="danger" actions={<Button size="sm" variant="secondary">Retry</Button>}>
        Couldn't reach GitHub. Check your connection, then try again: the changes you made here are kept.
      </Banner>
      <div className="border border-border">
        <PanelHeader title="Review" />
        <Banner edge tone="warning">Two files changed since you reviewed them.</Banner>
      </div>
    </div>
  ),
}

export const Empty: StoryObj = {
  render: () => (
    <div className="flex gap-4">
      <div className="h-64 w-96 border border-border">
        <EmptyState
          icon={NotesIcon}
          title="No notes yet"
          description="Notes are kept with the project and shared by its sessions."
          action={<Button icon={PlusIcon}>New note</Button>}
        />
      </div>
      <div className="w-60 self-start border border-border bg-bg-secondary">
        <EmptyState compact title="No sessions" description="Start one with the + above." />
      </div>
    </div>
  ),
}

export const Stats: StoryObj = {
  render: () => (
    <Card className="grid w-96 grid-cols-3 gap-4 p-3">
      <Stat label="Files changed" value={12} />
      <Stat label="Unresolved" value={3} />
      <Stat label="Waiting" value="2h" />
    </Card>
  ),
}
