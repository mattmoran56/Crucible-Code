// Opening the Review tab starts a paid `/review`, so nothing may start one
// while the tab is not the one on screen.
import React from 'react'
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../../../src/renderer/components/terminal/TerminalView', () => ({
  TerminalView: ({ sessionId, visible }: { sessionId: string; visible: boolean }) => (
    <div data-testid="terminal" data-session={sessionId} data-visible={String(visible)} />
  ),
}))

import { ReviewTerminalPanel } from '../../../../src/renderer/components/terminal/ReviewTerminalPanel'
import { useProjectStore } from '../../../../src/renderer/stores/projectStore'
import { usePRStore } from '../../../../src/renderer/stores/prStore'
import { useSessionStore } from '../../../../src/renderer/stores/sessionStore'
import { useTerminalStore } from '../../../../src/renderer/stores/terminalStore'

const write = vi.fn()
let onData: (id: string, data: string) => void
const unsubscribe = vi.fn()
const spawnTerminal = vi.fn()

// Launches are remembered for the life of the app, so every test gets its own session.
let n = 0
function openSession(): string {
  const id = `s${++n}`
  useSessionStore.setState({
    sessions: [{ id, name: id, branchName: 'feat', worktreePath: `/wt/${id}`, projectId: 'p1', createdAt: '' }],
    activeSessionId: id,
    activePRNumber: 7,
  } as any)
  return id
}

beforeEach(() => {
  vi.useRealTimers()
  write.mockClear()
  unsubscribe.mockClear()
  spawnTerminal.mockReset().mockResolvedValue('t1')
  ;(window as any).api = {
    terminal: {
      write,
      onData: (cb: typeof onData) => {
        onData = cb
        return unsubscribe
      },
    },
  }
  useProjectStore.setState({ projects: [{ id: 'p1', name: 'acme', repoPath: '/repo' }], activeProjectId: 'p1' } as any)
  usePRStore.setState({ pullRequests: [] } as any)
  useTerminalStore.setState({ terminals: {}, spawnTerminal, enforceReviewCap: async () => [] } as any)
})

describe('<ReviewTerminalPanel>', () => {
  it('starts nothing while the tab is not visible', () => {
    openSession()
    render(<ReviewTerminalPanel visible={false} />)
    expect(spawnTerminal).not.toHaveBeenCalled()
  })

  it('starts the review when the tab is opened, once', async () => {
    const id = openSession()
    const { rerender } = render(<ReviewTerminalPanel visible={false} />)
    rerender(<ReviewTerminalPanel visible />)
    expect(spawnTerminal).toHaveBeenCalledWith(id, id, `/wt/${id}`, 'review', false, id, 'review')
    rerender(<ReviewTerminalPanel visible={false} />)
    rerender(<ReviewTerminalPanel visible />)
    await act(async () => {})
    expect(spawnTerminal).toHaveBeenCalledTimes(1)
  })

  it('still sends the command when the tab is left before Claude is ready', async () => {
    openSession()
    const { unmount } = render(<ReviewTerminalPanel visible />)
    await act(async () => {})
    unmount()
    vi.useFakeTimers()
    onData('t1', '> ')
    vi.advanceTimersByTime(100)
    expect(write).toHaveBeenCalledTimes(1)
    expect(write).toHaveBeenCalledWith('t1', '/review 7\r')
  })

  it('offers another try when the terminal cannot be opened', async () => {
    openSession()
    spawnTerminal.mockRejectedValueOnce(new Error('no pty'))
    render(<ReviewTerminalPanel visible />)
    await userEvent.click(await screen.findByRole('button', { name: 'Try again' }))
    expect(spawnTerminal).toHaveBeenCalledTimes(2)
  })
})
