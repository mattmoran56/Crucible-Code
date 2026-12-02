import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { LocalEffortSetting } from '../../../../src/renderer/components/settings/LocalEffortSetting'
import { useProjectStore } from '../../../../src/renderer/stores/projectStore'
import type { Project } from '../../../../src/shared/types'

const project: Project = { id: 'proj-a', name: 'Alpha', repoPath: '/repos/alpha' }

let updateProject: ReturnType<typeof vi.fn>

beforeEach(() => {
  updateProject = vi.fn(async () => {})
  useProjectStore.setState({ updateProject } as any)
})

describe('LocalEffortSetting', () => {
  it('defaults to the account default when the project has none', () => {
    render(<LocalEffortSetting project={project} />)
    expect(screen.getByLabelText('Default local effort')).toHaveValue('')
    expect(screen.getByText(/account's default effort/)).toBeInTheDocument()
  })

  it('saves a chosen level on the project', async () => {
    const user = userEvent.setup()
    render(<LocalEffortSetting project={project} />)
    await user.selectOptions(screen.getByLabelText('Default local effort'), 'high')
    expect(updateProject).toHaveBeenCalledWith({ ...project, defaultLocalEffort: 'high' })
  })

  it('shows a stored level and clears it back to the account default', async () => {
    const user = userEvent.setup()
    const stored: Project = { ...project, defaultLocalEffort: 'xhigh' }
    render(<LocalEffortSetting project={stored} />)
    expect(screen.getByLabelText('Default local effort')).toHaveValue('xhigh')
    expect(screen.getByText(/extra high effort/)).toBeInTheDocument()
    await user.selectOptions(screen.getByLabelText('Default local effort'), '')
    expect(updateProject).toHaveBeenCalledWith(project)
  })
})
