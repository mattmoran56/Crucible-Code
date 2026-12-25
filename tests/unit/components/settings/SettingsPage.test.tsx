import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { SettingsPage } from '../../../../src/renderer/components/settings/SettingsPage'
import { SECTION_GROUPS } from '../../../../src/renderer/components/settings/sections'
import { useButtonStore } from '../../../../src/renderer/stores/buttonStore'
import { useNotionStore } from '../../../../src/renderer/stores/notionStore'
import { useProjectStore } from '../../../../src/renderer/stores/projectStore'
import { useSettingsStore } from '../../../../src/renderer/stores/settingsStore'
import { useStartupPromptStore } from '../../../../src/renderer/stores/startupPromptStore'
import { useUpdateStore } from '../../../../src/renderer/stores/updateStore'

const saveConfig = vi.fn(async () => {})
const setProjectHidden = vi.fn(async () => {})
const saveAccounts = vi.fn(async () => {})
const updateProject = vi.fn(async () => {})
const apply = vi.fn(async () => 'abc1234567')

beforeEach(() => {
  vi.clearAllMocks()
  localStorage.clear()
  localStorage.setItem('codecrucible.builtin-buttons.seeded', '1')
  ;(window as any).api = {
    account: { authStatus: vi.fn(async () => ({ email: 'me@home.dev', orgName: null })) },
    button: { list: vi.fn(async () => []), groupList: vi.fn(async () => []), save: vi.fn(), groupSave: vi.fn() },
    notion: {
      loadConfig: vi.fn(async () => null),
      getConfigPath: vi.fn(async () => '/cfg/notion.json'),
      saveConfig,
    },
    sandboxer: { checkConfig: vi.fn(async () => null) },
    startupPrompt: { list: vi.fn(async () => []), save: vi.fn() },
    update: { getBuiltCommit: vi.fn(async () => 'abc1234567'), apply },
    prDesk: { openExternal: vi.fn(async () => {}) },
  }
  useProjectStore.setState({
    projects: [
      { id: 'p1', name: 'Alpha', repoPath: '/a', claudeAccountId: 'work' },
      { id: 'p2', name: 'Beta', repoPath: '/b', sandboxer: { enabled: true } },
    ],
    activeProjectId: 'p2',
    claudeAccounts: [{ id: 'work', label: 'Work', configDir: '~/.claude-work' }],
    setProjectHidden,
    saveAccounts,
    updateProject,
  } as any)
  useNotionStore.setState({ configByProject: {}, schemaByProject: {}, loadingProjects: new Set() })
  useButtonStore.setState({ buttons: [], groups: [] })
  useStartupPromptStore.setState({ byProject: {}, loadingProjects: new Set() })
  useUpdateStore.setState({ status: { state: 'idle' }, log: [] })
  useSettingsStore.setState({
    isOpen: true,
    section: 'appearance',
    matchSystem: false,
    theme: 'dark',
    preferredLight: 'light',
    preferredDark: 'dark',
    usageResetDelayMinutes: 5,
  })
})

const open = (section: ReturnType<typeof useSettingsStore.getState>['section']) => {
  useSettingsStore.setState({ section })
  render(<SettingsPage />)
  return userEvent.setup()
}
const nav = (name: RegExp) => screen.getByRole('button', { name })
const isOpen = () => useSettingsStore.getState().isOpen

describe('SettingsPage', () => {
  it.each(SECTION_GROUPS.flatMap((g) => g.sections).map((s) => [s.label, s.id] as const))(
    'the page behind "%s" has that title',
    async (label, id) => {
      open(id)
      expect(await screen.findByRole('heading', { level: 1, name: label })).toBeInTheDocument()
    }
  )

  it('starts on the active project and keeps one choice across every project page', async () => {
    const user = open('session-defaults')
    expect(screen.getByLabelText('Project')).toHaveValue('p2')
    expect(nav(/^Sandboxer/)).toHaveTextContent('On')
    await user.selectOptions(screen.getByLabelText('Project'), 'Alpha')
    await user.click(nav(/^Sandboxer/))
    expect(screen.getByText(/each session in Alpha/)).toBeInTheDocument()
    await user.click(nav(/^Review loop/))
    expect(screen.getByRole('region', { name: 'Alpha' })).toBeInTheDocument()
  })

  it('reopens where it was left, or at the section asked for', async () => {
    const user = open('appearance')
    await user.click(nav(/^Dictation/))
    const store = useSettingsStore.getState()
    store.closeSettings()
    store.openSettings()
    expect(useSettingsStore.getState().section).toBe('dictation')
    store.openSettings('notion')
    expect(useSettingsStore.getState()).toMatchObject({ isOpen: true, section: 'notion' })
    store.openSettings({ type: 'click' })
    expect(useSettingsStore.getState().section).toBe('notion')
  })

  it('falls back when the last page needs a project and there are none', () => {
    useProjectStore.setState({ projects: [], activeProjectId: null })
    open('notion')
    expect(screen.getByRole('heading', { level: 1, name: 'Appearance' })).toBeInTheDocument()
  })

  it('Escape closes a dialog and leaves settings open', async () => {
    const user = open('startup-prompts')
    await user.click(await screen.findByRole('button', { name: 'Add prompt' }))
    await user.type(within(screen.getByRole('dialog')).getByLabelText('Label'), 'Draft')
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(isOpen()).toBe(true)
    await user.keyboard('{Escape}')
    expect(isOpen()).toBe(false)
  })

  it('Escape in a popover inside a dialog keeps the dialog and its draft', async () => {
    const user = open('buttons')
    await user.click(await screen.findByRole('button', { name: 'Add button' }))
    await user.type(screen.getByLabelText('Label'), 'Draft')
    await user.click(screen.getByRole('button', { name: 'Choose an icon' }))
    expect(screen.getByRole('dialog', { name: 'Icon' })).toBeInTheDocument()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog', { name: 'Icon' })).not.toBeInTheDocument()
    expect(screen.getByLabelText('Label')).toHaveValue('Draft')
    expect(isOpen()).toBe(true)
  })

  it('Escape saves the field being edited before it closes', async () => {
    const user = open('notion')
    await user.type(screen.getByLabelText('API token'), 'secret_x')
    await user.keyboard('{Escape}')
    expect(isOpen()).toBe(false)
    await waitFor(() =>
      expect(saveConfig).toHaveBeenCalledWith('p2', expect.objectContaining({ apiToken: 'secret_x' }), {
        backfill: false,
      })
    )
  })

  it('shows a light and a dark choice instead of the whole grid while matching the system', async () => {
    const user = open('appearance')
    expect(within(screen.getByRole('radiogroup', { name: 'Theme' })).getAllByRole('radio')).toHaveLength(8)
    await user.click(screen.getByRole('switch', { name: 'Match system' }))
    expect(screen.queryByRole('radiogroup', { name: 'Theme' })).not.toBeInTheDocument()
    const dark = screen.getByRole('radiogroup', { name: 'Dark theme' })
    await user.click(within(dark).getByRole('radio', { name: 'Ultra Dark' }))
    expect(useSettingsStore.getState().preferredDark).toBe('ultra-dark')
    expect(useSettingsStore.getState().preferredLight).toBe('light')
  })

  it('clearing the reset delay does not store 0', () => {
    open('usage')
    const input = screen.getByLabelText('Reset delay in minutes')
    fireEvent.change(input, { target: { value: '' } })
    expect(useSettingsStore.getState().usageResetDelayMinutes).toBe(5)
    fireEvent.blur(input)
    expect(input).toHaveValue(5)
  })

  it('hides the cleanup delay when nothing is cleaned up', async () => {
    useSettingsStore.setState({ mergedCleanupAction: 'deleteSession' })
    const user = open('cleanup')
    expect(screen.getByLabelText('Cleanup delay')).toBeInTheDocument()
    await user.selectOptions(screen.getByLabelText('Cleanup action'), 'nothing')
    expect(screen.queryByLabelText('Cleanup delay')).not.toBeInTheDocument()
  })

  it('hides a project with its switch', async () => {
    const user = open('projects')
    const shown = screen.getByRole('switch', { name: 'Show Alpha as a tab' })
    expect(shown).toBeChecked()
    await user.click(shown)
    expect(setProjectHidden).toHaveBeenCalledWith('p1', true)
  })

  it('says which projects use an account, and asks before removing it', async () => {
    const user = open('accounts')
    expect(screen.getByText('Used by Alpha')).toBeInTheDocument()
    expect(screen.getByText('Used by Beta')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Remove Work' }))
    expect(saveAccounts).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Remove account' }))
    await waitFor(() => expect(saveAccounts).toHaveBeenCalledWith([]))
    expect(updateProject).toHaveBeenCalledWith(expect.objectContaining({ id: 'p1', claudeAccountId: undefined }))
  })

  it('suggests a config directory until one is typed', async () => {
    const user = open('accounts')
    await user.click(screen.getByRole('button', { name: 'Add account' }))
    await user.type(screen.getByLabelText('Label'), 'My Work')
    expect(screen.getByLabelText('Config directory')).toHaveValue('~/.claude-my-work')
    await user.clear(screen.getByLabelText('Config directory'))
    await user.type(screen.getByLabelText('Config directory'), '~/mine')
    await user.type(screen.getByLabelText('Label'), '!')
    expect(screen.getByLabelText('Config directory')).toHaveValue('~/mine')
  })

  it('shows the commit and offers an update when there is one', async () => {
    const user = open('about')
    expect(await screen.findByText('abc1234')).toBeInTheDocument()
    expect(screen.getByText('No update available.')).toBeInTheDocument()
    useUpdateStore.setState({ status: { state: 'available', commitCount: 3 } })
    expect(await screen.findByText('3 new commits on main.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Update and restart' }))
    expect(apply).toHaveBeenCalled()
    expect(useUpdateStore.getState().status.state).toBe('updating')
  })
})
