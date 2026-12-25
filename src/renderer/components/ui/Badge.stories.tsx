import type { Meta, StoryObj } from '@storybook/react'
import { Badge, CountBadge, StatusDot, type Tone } from './Badge'
import { BranchIcon } from './icons'

const meta: Meta<typeof Badge> = {
  title: 'UI/Badge',
  component: Badge,
  parameters: { layout: 'centered' },
}
export default meta

const TONES: [Tone, string][] = [
  ['neutral', 'Draft'],
  ['accent', 'Running'],
  ['warning', 'Needs you'],
  ['success', 'Passed'],
  ['danger', 'Failed'],
  ['merged', 'Merged'],
]

/** Every tone, and what it means: Badge, Badge with an icon, CountBadge, StatusDot. */
export const Tones: StoryObj = {
  render: () => (
    <div className="grid grid-cols-[repeat(4,auto)] items-center gap-x-6 gap-y-3">
      {TONES.map(([tone, word]) => (
        <div key={tone} className="contents">
          <Badge tone={tone}>{word}</Badge>
          <Badge tone={tone} icon={BranchIcon}>
            main
          </Badge>
          <CountBadge tone={tone} count={tone === 'neutral' ? 128 : 3} />
          <span className="flex items-center gap-2 text-sm text-text">
            <StatusDot tone={tone} pulse={tone === 'accent'} />
            {tone}
          </span>
        </div>
      ))}
    </div>
  ),
}
