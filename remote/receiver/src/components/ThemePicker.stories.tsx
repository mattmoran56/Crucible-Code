import type { Meta, StoryObj } from '@storybook/react'
import { ThemePicker } from './ThemePicker'

const meta: Meta<typeof ThemePicker> = {
  title: 'Remote/Theme',
  component: ThemePicker,
  parameters: { layout: 'centered' },
}
export default meta

export const Default: StoryObj = {}
