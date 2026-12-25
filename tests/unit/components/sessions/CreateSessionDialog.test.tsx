import React from 'react'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CreateSessionDialog } from '../../../../src/renderer/components/sessions/CreateSessionDialog'
import { useSessionStore } from '../../../../src/renderer/stores/sessionStore'
import { useProjectStore } from '../../../../src/renderer/stores/projectStore'
import { useSchedulerStore } from '../../../../src/renderer/stores/schedulerStore'
import { useStartupPromptStore } from '../../../../src/renderer/stores/startupPromptStore'
import { useDictationStore } from '../../../../src/renderer/stores/dictationStore'
import type { Project } from '../../../../src/shared/types'

// Never resolves on its own: the dialog must not wait for the session to exist.
const startSession = vi.fn(() => new Promise<void>(() => {}))
const addQueuedSession = vi.fn(async () => {})

beforeEach(() => {
  startSession.mockClear()
  addQueuedSession.mockClear()
  ;(window as any).api = {
    git: { defaultBranch: vi.fn(async () => 'main'), listBranches: vi.fn(async () => ['main']) },
    startupPrompt: { list: vi.fn(async () => []), save: vi.fn() },
  }
  useSessionStore.setState({ startSession } as any)
  useSchedulerStore.setState({ addQueuedSession } as any)
  useProjectStore.setState({ claudeAccounts: [{ id: 'a1', name: 'Work', configDir: '/cfg/work' }] } as any)
  useStartupPromptStore.setState({ byProject: {} } as any)
  useDictationStore.setState({ enabled: false, smart: true })
})

const project = (extra: Partial<Project> = {}): Project => ({ id: 'p1', name: 'acme', repoPath: '/repo', ...extra })
const radio = (name: string) => screen.getByRole('radio', { name })
const openAdvanced = () => fireEvent.click(screen.getByRole('button', { name: /Advanced/ }))
const ready = () => waitFor(() => expect((window as any).api.git.defaultBranch).toHaveBeenCalled())
const started = (request: Record<string, unknown>) =>
  expect(startSession).toHaveBeenCalledWith({ projectId: 'p1', repoPath: '/repo', ...request })

describe('<CreateSessionDialog> task first', () => {
  it('shows where it runs and the task, with everything else folded under Advanced', async () => {
    render(<CreateSessionDialog open project={project()} onClose={() => {}} />)
    await ready()
    expect(screen.getByLabelText('Task')).toBeTruthy()
    expect(radio('Cloud').getAttribute('aria-checked')).toBe('true')
    expect(screen.queryByRole('radio', { name: 'Orchestrator' })).toBeNull()
    expect(screen.queryByLabelText('Session name')).toBeNull()
    expect(screen.queryByLabelText('Branch')).toBeNull()
    expect(screen.getByRole('button', { name: /Advanced/ }).getAttribute('aria-expanded')).toBe('false')
    expect(screen.getByTestId('new-session-summary').textContent).toBe('Single branch · from main')
    openAdvanced()
    expect(screen.getByLabelText('Session name')).toBeTruthy()
    expect(screen.getByLabelText('Branch')).toBeTruthy()
  })

  it('starts from the project defaults set in Settings', async () => {
    render(
      <CreateSessionDialog
        open
        project={project({ defaultSessionLocation: 'local', defaultSessionMode: 'orchestrator' })}
        onClose={() => {}}
      />
    )
    await ready()
    expect(screen.getByTestId('new-session-summary').textContent).toBe('Orchestrator · from main')
    openAdvanced()
    expect(radio('Local').getAttribute('aria-checked')).toBe('true')
    expect(radio('Orchestrator').getAttribute('aria-checked')).toBe('true')
    expect(screen.getByRole('button', { name: 'Start' })).toBeTruthy()
  })

  it('needs a task for a cloud session, then hands it off and closes at once', async () => {
    const onClose = vi.fn()
    render(<CreateSessionDialog open project={project({ claudeAccountId: 'a1' })} onClose={onClose} />)
    await ready()
    const submit = screen.getByRole('button', { name: 'Start in cloud' }) as HTMLButtonElement
    expect(submit.disabled).toBe(true)
    fireEvent.change(screen.getByLabelText('Task'), { target: { value: 'Fix the auth bug' } })
    expect(submit.disabled).toBe(false)
    fireEvent.click(submit)
    started({
      name: '',
      baseBranch: 'main',
      startupCommand: 'Fix the auth bug',
      options: { branchName: undefined, autoBranch: true, mode: 'single-branch', location: 'cloud' },
    })
    // Closed while startSession is still running.
    expect(onClose).toHaveBeenCalled()
  })

  it('sends on Enter and keeps Shift+Enter for a new line', async () => {
    const onClose = vi.fn()
    render(<CreateSessionDialog open project={project()} onClose={onClose} />)
    await ready()
    const task = screen.getByLabelText('Task')
    fireEvent.change(task, { target: { value: 'Add dark mode' } })
    fireEvent.keyDown(task, { key: 'Enter', shiftKey: true })
    expect(startSession).not.toHaveBeenCalled()
    fireEvent.keyDown(task, { key: 'Enter' })
    expect(startSession).toHaveBeenCalledTimes(1)
    expect(onClose).toHaveBeenCalled()
  })

  it('says the name and branch come from the task', async () => {
    render(<CreateSessionDialog open project={project()} onClose={() => {}} />)
    await ready()
    expect(screen.getByTestId('auto-naming-hint').textContent).toBe('Name and branch will be picked from the task.')
  })
})

describe('<CreateSessionDialog> Advanced', () => {
  it('offers an orchestrator cloud session and passes the mode and name through', async () => {
    render(<CreateSessionDialog open project={project()} onClose={() => {}} />)
    await ready()
    openAdvanced()
    fireEvent.change(screen.getByLabelText('Session name'), { target: { value: 'Big Refactor' } })
    fireEvent.click(radio('Orchestrator'))
    fireEvent.change(screen.getByLabelText('Task'), { target: { value: 'Split it up' } })
    fireEvent.click(screen.getByRole('button', { name: 'Start in cloud' }))
    started({
      name: 'Big Refactor',
      baseBranch: 'main',
      startupCommand: 'Split it up',
      options: { branchName: undefined, autoBranch: true, mode: 'orchestrator', location: 'cloud' },
    })
  })

  it('keeps auto mode and effort a level deeper, under Advanced → Cloud options', async () => {
    render(<CreateSessionDialog open project={project()} onClose={() => {}} />)
    await ready()
    expect(screen.queryByRole('button', { name: /Cloud options/ })).toBeNull()
    openAdvanced()
    const toggle = screen.getByRole('button', { name: /Cloud options/ })
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    expect(screen.getByTestId('cloud-options-summary').textContent).toBe('Auto mode · Default effort')
    expect(screen.queryByLabelText('Start in auto mode')).toBeNull()
    fireEvent.click(toggle)
    expect((screen.getByLabelText('Start in auto mode') as HTMLInputElement).checked).toBe(true)
    expect((screen.getByLabelText('Model effort') as HTMLSelectElement).value).toBe('')
    // Hidden again for a local session.
    fireEvent.click(radio('Local'))
    expect(screen.queryByRole('button', { name: /Cloud options/ })).toBeNull()
  })

  it('starts a cloud session in auto mode by default, passing no extra options', async () => {
    render(<CreateSessionDialog open project={project()} onClose={() => {}} />)
    await ready()
    fireEvent.change(screen.getByLabelText('Task'), { target: { value: 'Go' } })
    fireEvent.click(screen.getByRole('button', { name: 'Start in cloud' }))
    const request = (startSession.mock.calls[0] as any[])[0]
    expect(request.options).not.toHaveProperty('cloudAutoMode')
    expect(request.options).not.toHaveProperty('cloudEffort')
  })

  it('passes auto mode off and a picked effort through', async () => {
    render(<CreateSessionDialog open project={project()} onClose={() => {}} />)
    await ready()
    openAdvanced()
    fireEvent.click(screen.getByRole('button', { name: /Cloud options/ }))
    fireEvent.click(screen.getByLabelText('Start in auto mode'))
    fireEvent.change(screen.getByLabelText('Model effort'), { target: { value: 'max' } })
    expect(screen.getByTestId('new-session-summary').textContent).toBe(
      'Single branch · from main · Default permissions · Max effort'
    )
    fireEvent.change(screen.getByLabelText('Task'), { target: { value: 'Go' } })
    fireEvent.click(screen.getByRole('button', { name: 'Start in cloud' }))
    started({
      name: '',
      baseBranch: 'main',
      startupCommand: 'Go',
      options: {
        branchName: undefined,
        autoBranch: true,
        mode: 'single-branch',
        location: 'cloud',
        cloudAutoMode: false,
        cloudEffort: 'max',
      },
    })
  })

  it('offers Voice chat next to Run in for a cloud session, and passes it through', async () => {
    render(<CreateSessionDialog open project={project()} onClose={() => {}} />)
    await ready()
    const voice = screen.getByRole('switch', { name: 'Voice chat' })
    expect(voice.getAttribute('aria-checked')).toBe('false')
    fireEvent.click(voice)
    expect(voice.getAttribute('aria-checked')).toBe('true')
    expect(screen.getByTestId('new-session-summary').textContent).toBe('Single branch · from main · Voice chat')
    fireEvent.change(screen.getByLabelText('Task'), { target: { value: 'Go' } })
    fireEvent.click(screen.getByRole('button', { name: 'Start in cloud' }))
    const request = (startSession.mock.calls[0] as any[])[0]
    expect(request.options).toMatchObject({ location: 'cloud', cloudVoice: true })
  })

  it('has no Voice chat for a local session, and sends none by default', async () => {
    render(<CreateSessionDialog open project={project()} onClose={() => {}} />)
    await ready()
    fireEvent.change(screen.getByLabelText('Task'), { target: { value: 'Go' } })
    fireEvent.click(screen.getByRole('button', { name: 'Start in cloud' }))
    expect((startSession.mock.calls[0] as any[])[0].options).not.toHaveProperty('cloudVoice')
    openAdvanced()
    fireEvent.click(radio('Local'))
    expect(screen.queryByRole('switch', { name: 'Voice chat' })).toBeNull()
  })

  it('switching to Local starts a local session, with no task needed', async () => {
    render(<CreateSessionDialog open project={project()} onClose={() => {}} />)
    await ready()
    openAdvanced()
    fireEvent.click(radio('Local'))
    const task = screen.getByLabelText('Task') as HTMLTextAreaElement
    expect(task.placeholder).toBe('What should Claude do? (optional)')
    fireEvent.click(screen.getByRole('button', { name: 'Start' }))
    started({
      name: '',
      baseBranch: 'main',
      startupCommand: undefined,
      options: { branchName: undefined, autoBranch: true, mode: 'single-branch', localEffort: null },
    })
  })

  it('keeps a typed name and branch, and still sends the task', async () => {
    render(<CreateSessionDialog open project={project({ defaultSessionLocation: 'local' })} onClose={() => {}} />)
    await ready()
    openAdvanced()
    fireEvent.change(screen.getByLabelText('Session name'), { target: { value: 'login' } })
    fireEvent.change(screen.getByLabelText('Branch'), { target: { value: 'fix/login' } })
    fireEvent.change(screen.getByLabelText('Task'), { target: { value: '  Fix it  ' } })
    expect(screen.queryByTestId('auto-naming-hint')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Start' }))
    started({
      name: 'login',
      baseBranch: 'main',
      startupCommand: 'Fix it',
      options: { branchName: 'fix/login', autoBranch: false, mode: 'single-branch', localEffort: null },
    })
  })

  it("starts a local session on the project's default effort, which can be changed per session", async () => {
    render(<CreateSessionDialog open project={project({ defaultSessionLocation: 'local', defaultLocalEffort: 'high' })} onClose={() => {}} />)
    await ready()
    openAdvanced()
    const effort = screen.getByLabelText('Model effort') as HTMLSelectElement
    expect(effort.value).toBe('high')
    expect(screen.getByText(/High effort/)).toBeInTheDocument()
    fireEvent.change(effort, { target: { value: 'max' } })
    fireEvent.click(screen.getByRole('button', { name: 'Start' }))
    started({
      name: '',
      baseBranch: 'main',
      startupCommand: undefined,
      options: { branchName: undefined, autoBranch: true, mode: 'single-branch', localEffort: 'max' },
    })
  })

  it('hides the local effort field for a cloud session', async () => {
    render(<CreateSessionDialog open project={project({ defaultLocalEffort: 'high' })} onClose={() => {}} />)
    await ready()
    openAdvanced()
    expect(screen.queryByLabelText('Model effort')).toBeNull()
  })

  it('shows an inline error and blocks submit for an invalid branch', async () => {
    render(<CreateSessionDialog open project={project({ defaultSessionLocation: 'local' })} onClose={() => {}} />)
    await ready()
    openAdvanced()
    fireEvent.change(screen.getByLabelText('Branch'), { target: { value: 'bad name' } })
    expect(screen.getByText('Branch name cannot contain spaces')).toBeTruthy()
    expect((screen.getByRole('button', { name: 'Start' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('refuses an existing branch', async () => {
    render(<CreateSessionDialog open project={project({ defaultSessionLocation: 'local' })} onClose={() => {}} />)
    await ready()
    openAdvanced()
    fireEvent.change(screen.getByLabelText('Branch'), { target: { value: 'main' } })
    await waitFor(() => expect(screen.getByText('A branch named main already exists')).toBeTruthy())
  })

  it('refuses the base branch for a cloud session', async () => {
    ;(window as any).api.git.defaultBranch = vi.fn(async () => 'develop')
    render(<CreateSessionDialog open project={project()} onClose={() => {}} />)
    await ready()
    openAdvanced()
    fireEvent.change(screen.getByLabelText('Branch'), { target: { value: 'develop' } })
    await waitFor(() => expect(screen.getByText('A cloud session needs its own branch, not the base branch')).toBeTruthy())
  })
})

describe('<CreateSessionDialog> schedule for later', () => {
  it('hides location, type and branch, and needs a name and a task', async () => {
    render(<CreateSessionDialog open project={project()} onClose={() => {}} />)
    await ready()
    openAdvanced()
    fireEvent.click(screen.getByLabelText('Schedule for later'))
    expect(screen.queryByRole('radio', { name: 'Cloud' })).toBeNull()
    expect(screen.queryByRole('radio', { name: 'Orchestrator' })).toBeNull()
    expect(screen.queryByLabelText('Branch')).toBeNull()
    const submit = screen.getByRole('button', { name: 'Schedule' }) as HTMLButtonElement
    expect(submit.disabled).toBe(true)
    fireEvent.change(screen.getByLabelText(/^Session name/), { target: { value: 'nightly' } })
    expect(submit.disabled).toBe(true)
    fireEvent.change(screen.getByLabelText(/^Task/), { target: { value: 'run the audit' } })
    expect(submit.disabled).toBe(false)
  })

  it('queues the task as the scheduled prompt', async () => {
    const onClose = vi.fn()
    render(<CreateSessionDialog open project={project()} onClose={onClose} />)
    await ready()
    openAdvanced()
    fireEvent.click(screen.getByLabelText('Schedule for later'))
    fireEvent.change(screen.getByLabelText(/^Session name/), { target: { value: 'nightly' } })
    fireEvent.change(screen.getByLabelText(/^Task/), { target: { value: 'run the audit' } })
    fireEvent.click(screen.getByRole('button', { name: 'Schedule' }))
    await waitFor(() => expect(addQueuedSession).toHaveBeenCalled())
    expect(addQueuedSession).toHaveBeenCalledWith(
      expect.objectContaining({ projectId: 'p1', name: 'nightly', startupPrompt: 'run the audit', baseBranch: 'main' })
    )
    expect(startSession).not.toHaveBeenCalled()
    await waitFor(() => expect(onClose).toHaveBeenCalled())
  })
})

describe('<CreateSessionDialog> startup prompts', () => {
  const prompts = [
    { id: 'sp1', label: 'Review', command: '/review' },
    { id: 'sp2', label: 'Ticket', command: '/ticket {{input}}', inputLabel: 'Ticket URL' },
  ]
  const pick = (id: string) => fireEvent.change(screen.getByLabelText(/startup prompt/i), { target: { value: id } })
  const open = async () => {
    ;(window as any).api.startupPrompt.list = vi.fn(async () => prompts)
    useStartupPromptStore.setState({ byProject: { p1: prompts } } as any)
    render(<CreateSessionDialog open project={project({ defaultSessionLocation: 'local' })} onClose={() => {}} />)
    await ready()
  }

  it('sends the picked prompt instead of a task', async () => {
    await open()
    pick('sp1')
    expect(screen.queryByLabelText('Task')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Start' }))
    expect((startSession.mock.calls[0] as any[])[0]).toMatchObject({ startupCommand: '/review' })
  })

  it('waits for the input a prompt needs', async () => {
    await open()
    pick('sp2')
    const submit = screen.getByRole('button', { name: 'Start' }) as HTMLButtonElement
    expect(submit.disabled).toBe(true)
    fireEvent.change(screen.getByLabelText('Ticket URL'), { target: { value: 'https://x' } })
    expect(submit.disabled).toBe(false)
    fireEvent.click(submit)
    expect((startSession.mock.calls[0] as any[])[0].startupCommand).toContain('https://x')
  })

  it('fills the task box when scheduling', async () => {
    await open()
    openAdvanced()
    fireEvent.click(screen.getByLabelText('Schedule for later'))
    pick('sp1')
    expect((screen.getByLabelText(/^Task/) as HTMLTextAreaElement).value).toBe('/review')
  })
})

describe('<CreateSessionDialog> dictation', () => {
  const paste = (text: string) => {
    const task = screen.getByLabelText('Task') as HTMLTextAreaElement
    fireEvent.paste(task, { clipboardData: { getData: () => text, files: [] } })
    fireEvent.change(task, { target: { value: text } })
  }

  it('offers a Dictation switch beside the task', async () => {
    render(<CreateSessionDialog open project={project()} onClose={() => {}} />)
    await ready()
    const toggle = screen.getByRole('switch', { name: 'Dictation mode' })
    expect(toggle.getAttribute('aria-checked')).toBe('false')
    fireEvent.click(toggle)
    expect(useDictationStore.getState().enabled).toBe(true)
  })

  it('with dictation off, a pasted task waits for Enter', async () => {
    render(<CreateSessionDialog open project={project()} onClose={() => {}} />)
    await ready()
    paste('Add dark mode')
    await new Promise((r) => setTimeout(r, 10))
    expect(startSession).not.toHaveBeenCalled()
  })

  it('normal dictation sends a pasted task straight away', async () => {
    useDictationStore.setState({ enabled: true, smart: false })
    const onClose = vi.fn()
    render(<CreateSessionDialog open project={project()} onClose={onClose} />)
    await ready()
    paste('Add dark mode')
    await waitFor(() => expect(startSession).toHaveBeenCalled())
    expect(startSession.mock.calls[0][0]).toMatchObject({ startupCommand: 'Add dark mode' })
    expect(onClose).toHaveBeenCalled()
  })

  it('smart dictation sends only what the dictation app pasted', async () => {
    useDictationStore.setState({ enabled: true, smart: true })
    let dictated = false
    render(<CreateSessionDialog open project={project()} onClose={() => {}} isDictatedPaste={async () => dictated} />)
    await ready()
    paste('my own paste')
    await new Promise((r) => setTimeout(r, 10))
    expect(startSession).not.toHaveBeenCalled()
    dictated = true
    paste('Fix the flaky test')
    await waitFor(() => expect(startSession).toHaveBeenCalled())
    expect(startSession.mock.calls[0][0]).toMatchObject({ startupCommand: 'Fix the flaky test' })
  })
})
