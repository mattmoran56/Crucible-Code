import React from 'react'
import type { Meta, StoryObj } from '@storybook/react'
import type { Project } from '../../../shared/types'
import { useProjectStore } from '../../stores/projectStore'
import { useStartupPromptStore } from '../../stores/startupPromptStore'
import { useUsageStore } from '../../stores/usageStore'
import { CreateSessionDialog } from './CreateSessionDialog'

// The dialog loads branches and startup prompts through window.api (the
// Storybook mock bridge), so only the stores it reads directly are reset here.

const PROJECT: Project = {
  id: 'proj-1',
  name: 'CodeCrucible',
  repoPath: '/Users/dev/repos/CodeCrucible',
}

const meta: Meta<typeof CreateSessionDialog> = {
  title: 'Sessions/CreateSessionDialog',
  component: CreateSessionDialog,
  parameters: { layout: 'fullscreen' },
  decorators: [
    (Story) => {
      useProjectStore.setState({ claudeAccounts: [] })
      useStartupPromptStore.setState({ byProject: {}, loadingProjects: new Set() })
      // No usage data, so nothing depends on the clock.
      useUsageStore.setState({ sessionUsages: {} })
      return (
        <div style={{ height: '100vh', width: '100vw' }} className="bg-bg">
          <Story />
        </div>
      )
    },
  ],
  args: { open: true, onClose: () => {} },
}
export default meta

type Story = StoryObj<typeof CreateSessionDialog>

/** Default for a project with no preference: just the Task box; Cloud is under Advanced. */
export const CloudDefault: Story = {
  args: { project: PROJECT },
}

/** A project whose default session location is Local: the Task box is optional. */
export const Local: Story = {
  args: { project: { ...PROJECT, defaultSessionLocation: 'local' } },
}

/** Advanced expanded: where it runs, session type, name, branch, base branch and scheduling. */
export const AdvancedOpen: Story = {
  args: { project: PROJECT, defaultAdvancedOpen: true },
}

/** A project whose Settings defaults are Local + Orchestrator, with Advanced expanded. */
export const ProjectDefaults: Story = {
  args: {
    project: { ...PROJECT, defaultSessionLocation: 'local', defaultSessionMode: 'orchestrator' },
    defaultAdvancedOpen: true,
  },
}

/** Advanced → Cloud options expanded: auto mode (on by default) and model effort. */
export const CloudOptionsOpen: Story = {
  args: { project: PROJECT, defaultAdvancedOpen: true, defaultCloudOptionsOpen: true },
}

/** A local session starting on the project's Default local effort (High), with Advanced expanded. */
export const LocalEffort: Story = {
  args: {
    project: { ...PROJECT, defaultSessionLocation: 'local', defaultLocalEffort: 'high' },
    defaultAdvancedOpen: true,
  },
}
