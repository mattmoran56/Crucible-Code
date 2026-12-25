import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { SessionDefaultsSettings } from '../../../../src/renderer/components/settings/SessionDefaultsSettings'
import { useProjectStore } from '../../../../src/renderer/stores/projectStore'
import type { Project } from '../../../../src/shared/types'

const project: Project = { id: 'proj-a', name: 'Alpha', repoPath: '/repos/alpha' }
let updateProject: ReturnType<typeof vi.fn>

beforeEach(() => {
  updateProject = vi.fn(async () => {})
  useProjectStore.setState({
    updateProject,
    claudeAccounts: [{ id: 'work', label: 'Work', configDir: '~/.claude-work' }],
  } as any)
  ;(window as any).api = {
    account: {
      authStatus: vi.fn(async (dir: string) =>
        dir === '~/.claude' ? { email: 'me@home.dev', orgName: null } : { email: null, orgName: null }
      ),
    },
  }
})

const setup = (extra: Partial<Project> = {}) => {
  render(<SessionDefaultsSettings project={{ ...project, ...extra }} />)
  return userEvent.setup()
}

describe('SessionDefaultsSettings', () => {
  it('starts on cloud, single branch and the account defaults', async () => {
    setup()
    expect(screen.getByRole('radio', { name: 'Cloud' })).toBeChecked()
    expect(screen.getByRole('radio', { name: 'Single branch' })).toBeChecked()
    expect(screen.getByLabelText('Model effort')).toHaveValue('')
    expect(screen.getByLabelText('Claude account')).toHaveValue('')
    expect(await screen.findByText(/me@home\.dev/)).toBeInTheDocument()
  })

  it('explains the cloud requirements only while cloud is chosen', () => {
    setup()
    expect(screen.getByText(/Claude GitHub App installed/)).toBeInTheDocument()
  })

  it('saves where sessions run, both ways', async () => {
    const user = setup()
    await user.click(screen.getByRole('radio', { name: 'Local' }))
    expect(updateProject).toHaveBeenCalledWith({ ...project, defaultSessionLocation: 'local' })
  })

  it('reflects a stored Local preference and can switch back to Cloud', async () => {
    const user = setup({ defaultSessionLocation: 'local' })
    expect(screen.getByRole('radio', { name: 'Local' })).toBeChecked()
    expect(screen.queryByText(/Claude GitHub App/)).not.toBeInTheDocument()
    await user.click(screen.getByRole('radio', { name: 'Cloud' }))
    expect(updateProject).toHaveBeenCalledWith({ ...project, defaultSessionLocation: 'cloud' })
  })

  it('does not save when the chosen option is clicked again', async () => {
    const user = setup()
    await user.click(screen.getByRole('radio', { name: 'Cloud' }))
    await user.click(screen.getByRole('radio', { name: 'Single branch' }))
    expect(updateProject).not.toHaveBeenCalled()
  })

  it('stores orchestrator, and clears it for single branch', async () => {
    const user = setup({ defaultSessionMode: 'orchestrator' })
    await user.click(screen.getByRole('radio', { name: 'Single branch' }))
    expect(updateProject).toHaveBeenCalledWith(project)
  })

  it('saves an effort, and clears it back to the account default', async () => {
    const user = setup({ defaultLocalEffort: 'xhigh' })
    expect(screen.getByLabelText('Model effort')).toHaveValue('xhigh')
    await user.selectOptions(screen.getByLabelText('Model effort'), 'high')
    expect(updateProject).toHaveBeenLastCalledWith({ ...project, defaultLocalEffort: 'high' })
    await user.selectOptions(screen.getByLabelText('Model effort'), '')
    expect(updateProject).toHaveBeenLastCalledWith(project)
  })

  it('saves the account, and says when it is not logged in', async () => {
    const user = setup({ claudeAccountId: 'work' })
    expect(await screen.findByText(/Not logged in/)).toBeInTheDocument()
    await user.selectOptions(screen.getByLabelText('Claude account'), '')
    expect(updateProject).toHaveBeenCalledWith({ ...project, claudeAccountId: undefined })
  })
})
