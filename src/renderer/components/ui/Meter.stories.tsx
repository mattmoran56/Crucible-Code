import type { Meta, StoryObj } from '@storybook/react'
import { Meter, usageTone } from './Meter'

const meta: Meta<typeof Meter> = {
  title: 'UI/Meter',
  component: Meter,
  parameters: { layout: 'centered' },
}
export default meta

export const Limits: StoryObj = {
  render: () => (
    <div className="flex w-72 flex-col gap-3">
      {[0, 18, 64, 92].map((percent) => (
        <div key={percent} className="flex flex-col gap-1">
          <div className="flex justify-between text-xs text-text-muted">
            <span className="text-text">Session</span>
            <span className="tabular-nums">{percent}%</span>
          </div>
          <Meter label="Session" value={percent} tone={usageTone(percent)} />
        </div>
      ))}
    </div>
  ),
}
