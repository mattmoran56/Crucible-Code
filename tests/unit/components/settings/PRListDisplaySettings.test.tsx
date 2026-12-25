import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { PRListDisplaySettings } from '../../../../src/renderer/components/settings/PRListDisplaySettings'
import { usePRListDisplayStore } from '../../../../src/renderer/stores/prListDisplayStore'
import {
  DEFAULT_PR_LIST_DISPLAY,
  PR_LIST_FIELDS,
  type PRListDisplay,
} from '../../../../src/shared/prDisplay'
import type { PRLabel, Project } from '../../../../src/shared/types'

const projectA: Project = { id: 'proj-a', name: 'Alpha', repoPath: '/repos/alpha' }

const repoLabels: PRLabel[] = [
  { name: 'bug', color: 'd73a4a' },
  { name: 'enhancement', color: 'a2eeef' },
  { name: 'docs', color: '0075ca' },
]

let listRepoLabelsMock: ReturnType<typeof vi.fn>

beforeEach(() => {
  localStorage.clear()
  listRepoLabelsMock = vi.fn(async () => repoLabels)
  ;(window as any).api = {
    github: { listRepoLabels: listRepoLabelsMock },
  }
  usePRListDisplayStore.setState({
    default: DEFAULT_PR_LIST_DISPLAY,
    byRepo: {},
  })
})

const withLabels = (labelFilter: PRListDisplay['labelFilter'] = { mode: 'all' }): PRListDisplay => ({
  fields: { ...DEFAULT_PR_LIST_DISPLAY.fields, labels: true },
  labelFilter,
})
const store = () => usePRListDisplayStore.getState()
const alpha = () => store().byRepo['/repos/alpha']
const setAlpha = (display: PRListDisplay) => usePRListDisplayStore.setState({ byRepo: { '/repos/alpha': display } })
const cell = (field: string, scope: string) => screen.getByRole('switch', { name: `${field}, ${scope}` })

describe('PRListDisplaySettings', () => {
  it('lists every field once, with a switch for the default and one for the project', () => {
    render(<PRListDisplaySettings project={projectA} />)
    expect(screen.getByRole('heading', { name: 'Pull request list' })).toBeInTheDocument()
    for (const { key, label } of PR_LIST_FIELDS) {
      expect(screen.getByRole('group', { name: label })).toBeInTheDocument()
      for (const scope of ['Default', 'Alpha']) {
        expect(cell(label, scope).getAttribute('aria-checked')).toBe(String(DEFAULT_PR_LIST_DISPLAY.fields[key]))
      }
    }
  })

  it('has only the default without a project', () => {
    render(<PRListDisplaySettings />)
    expect(screen.getAllByRole('switch')).toHaveLength(PR_LIST_FIELDS.length)
  })

  it('changing the default reaches a project that inherits it', async () => {
    const user = userEvent.setup()
    render(<PRListDisplaySettings project={projectA} />)
    expect(screen.getByText('Inherited')).toBeInTheDocument()
    const before = store().default.fields.author
    await user.click(cell('Author', 'Default'))
    expect(store().default.fields.author).toBe(!before)
    expect(cell('Author', 'Alpha').getAttribute('aria-checked')).toBe(String(!before))
    expect(alpha()).toBeUndefined()
  })

  it('changing the project leaves the default alone, and can be reset', async () => {
    const user = userEvent.setup()
    render(<PRListDisplaySettings project={projectA} />)
    const before = store().default.fields.author
    await user.click(cell('Author', 'Alpha'))
    expect(alpha().fields.author).toBe(!before)
    expect(store().default.fields.author).toBe(before)
    expect(screen.getByText('Customised')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Reset to default' }))
    expect(alpha()).toBeUndefined()
    expect(screen.getByText('Inherited')).toBeInTheDocument()
  })

  it('an override identical to the default counts as inherited', () => {
    setAlpha({ ...DEFAULT_PR_LIST_DISPLAY })
    render(<PRListDisplaySettings project={projectA} />)
    expect(screen.getByText('Inherited')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Reset to default' })).not.toBeInTheDocument()
  })

  it('asks which labels only where labels are shown, and fetches them only when needed', async () => {
    const user = userEvent.setup()
    setAlpha(withLabels())
    render(<PRListDisplaySettings project={projectA} />)
    const section = screen.getByRole('region', { name: 'Labels to show' })
    expect(within(section).getAllByRole('radio')).toHaveLength(2)
    expect(listRepoLabelsMock).not.toHaveBeenCalled()
    await user.click(screen.getByRole('radio', { name: 'Only selected' }))
    expect(alpha().labelFilter).toEqual({ mode: 'only', names: [] })
    await waitFor(() => expect(listRepoLabelsMock).toHaveBeenCalledTimes(1))
    expect(listRepoLabelsMock).toHaveBeenCalledWith('/repos/alpha')
  })

  it('adds and removes a label', async () => {
    const user = userEvent.setup()
    setAlpha(withLabels({ mode: 'only', names: ['docs'] }))
    render(<PRListDisplaySettings project={projectA} />)
    await user.click(await screen.findByRole('checkbox', { name: 'bug' }))
    expect(alpha().labelFilter).toEqual({ mode: 'only', names: ['docs', 'bug'] })
    await user.click(screen.getByRole('checkbox', { name: 'docs' }))
    expect(alpha().labelFilter).toEqual({ mode: 'only', names: ['bug'] })
  })

  it('keeps a chosen label that this repository does not have', () => {
    usePRListDisplayStore.setState({ default: withLabels({ mode: 'only', names: ['ghost-label'] }) })
    render(<PRListDisplaySettings />)
    expect(screen.getByRole('checkbox', { name: 'ghost-label' })).toBeChecked()
  })

  it('says so when there are no labels, or they cannot be fetched', async () => {
    listRepoLabelsMock.mockRejectedValue(new Error('offline'))
    setAlpha(withLabels({ mode: 'only', names: [] }))
    render(<PRListDisplaySettings project={projectA} />)
    expect(await screen.findByText('No labels found in this repository.')).toBeInTheDocument()
  })

  it('All replaces the filter and hides the picker', async () => {
    const user = userEvent.setup()
    setAlpha(withLabels({ mode: 'only', names: ['bug'] }))
    render(<PRListDisplaySettings project={projectA} />)
    await user.click(screen.getByRole('radio', { name: 'All' }))
    expect(alpha().labelFilter).toEqual({ mode: 'all' })
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
  })
})
