import type { Meta, StoryObj } from '@storybook/react'
import * as icons from './icons'
import { SectionLabel } from './Layout'

/** The tokens in globals.css and every icon, to see a theme at a glance. */
const meta: Meta = { title: 'UI/Foundations', parameters: { layout: 'padded' } }
export default meta

const FILLS = [
  'bg-bg', 'bg-bg-secondary', 'bg-bg-tertiary', 'bg-raised', 'bg-hover', 'bg-pressed', 'bg-border', 'bg-border-strong',
  'bg-accent', 'bg-success', 'bg-warning', 'bg-danger', 'bg-merged',
  'bg-accent-subtle', 'bg-success-subtle', 'bg-warning-subtle', 'bg-danger-subtle', 'bg-merged-subtle',
]
const TEXT = ['text-text', 'text-text-muted', 'text-accent', 'text-success', 'text-warning', 'text-danger', 'text-merged']
const SURFACES = ['bg-bg', 'bg-bg-secondary', 'bg-bg-tertiary']
const SIZES = ['text-lg', 'text-base', 'text-sm', 'text-xs', 'text-2xs']

export const Colour: StoryObj = {
  render: () => (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-6 gap-3">
        {FILLS.map((name) => (
          <div key={name} className="text-xs text-text-muted">
            <div className={`mb-1 h-10 rounded-md border border-border ${name}`} />
            {name.slice(3)}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-3 gap-3">
        {SURFACES.map((surface) => (
          <div key={surface} className={`rounded-lg border border-border p-3 text-sm ${surface}`}>
            <SectionLabel>{surface.slice(3)}</SectionLabel>
            {TEXT.map((tone) => (
              <p key={tone} className={tone}>
                {tone.slice(5)}: reads clearly here
              </p>
            ))}
          </div>
        ))}
      </div>
    </div>
  ),
}

export const Type: StoryObj = {
  render: () => (
    <div className="flex flex-col gap-3 text-text">
      {SIZES.map((size) => (
        <p key={size} className={size}>
          {size}: The review loop fixed two findings and left one for you.
        </p>
      ))}
    </div>
  ),
}

export const Icons: StoryObj = {
  render: () => (
    <div className="grid grid-cols-8 gap-4">
      {Object.entries(icons).map(([name, Icon]) => (
        <div key={name} className="flex flex-col items-center gap-1 text-center text-xs text-text-muted">
          <Icon size={16} className="text-text" />
          {name.replace(/Icon$/, '')}
        </div>
      ))}
    </div>
  ),
}
