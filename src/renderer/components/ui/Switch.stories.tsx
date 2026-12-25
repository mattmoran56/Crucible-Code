import { useState } from 'react'
import type { Meta, StoryObj } from '@storybook/react'
import { Checkbox, Switch } from './Switch'

const meta: Meta<typeof Switch> = {
  title: 'UI/Switch and Checkbox',
  component: Switch,
  parameters: { layout: 'centered' },
}
export default meta

export const Default: StoryObj = {
  render: function Default() {
    const [on, setOn] = useState(true)
    return (
      <div className="flex w-72 flex-col gap-4">
        <div className="flex gap-3">
          <Switch label="On" checked={on} onChange={setOn} />
          <Switch label="Off" checked={!on} onChange={(v) => setOn(!v)} />
          <Switch label="Disabled" checked disabled onChange={() => {}} />
          <Switch label="Disabled" checked={false} disabled onChange={() => {}} />
        </div>
        <Checkbox label="Start in auto mode" hint="Runs hands-off, but still asks before anything risky" checked={on} onChange={setOn} />
        <Checkbox label="Open as a draft" checked={!on} onChange={(v) => setOn(!v)} />
        <Checkbox label="Not available here" checked disabled onChange={() => {}} />
      </div>
    )
  },
}
