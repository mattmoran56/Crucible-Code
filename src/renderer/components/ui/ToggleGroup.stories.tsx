import { useState } from 'react'
import type { Meta, StoryObj } from '@storybook/react'
import { ListIcon, SplitIcon } from './icons'
import { ToggleGroup } from './ToggleGroup'

const meta: Meta<typeof ToggleGroup> = {
  title: 'UI/ToggleGroup',
  component: ToggleGroup,
  parameters: { layout: 'centered' },
}
export default meta

export const Default: StoryObj = {
  render: function Default() {
    const [view, setView] = useState<'unified' | 'split'>('unified')
    return (
      <ToggleGroup
        label="Diff view"
        value={view}
        onChange={setView}
        options={[
          { value: 'unified', label: 'Unified', icon: ListIcon },
          { value: 'split', label: 'Split', icon: SplitIcon },
        ]}
      />
    )
  },
}
