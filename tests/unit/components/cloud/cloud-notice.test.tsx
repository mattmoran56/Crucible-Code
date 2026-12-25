import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { CloudAgentPanel } from '../../../../src/renderer/components/cloud/CloudAgentPanel'

const session = {
  id: 's1',
  name: 'Cloud',
  branchName: 'feat/x',
  worktreePath: '/wt',
  projectId: 'p1',
  createdAt: 'now',
  location: 'cloud',
  cloud: { sessionId: 'session_01AbCdEfGh', url: 'https://claude.ai/code/session_01AbCdEfGh' },
} as any

const props = {
  session,
  visible: true,
  phase: 'web' as const,
  terminalId: null,
  onOpenInBrowser: () => {},
  onTeleport: () => {},
  onDismissError: () => {},
  embedWebview: false,
}

describe('CloudAgentPanel relayed notification', () => {
  it('shows what claude.ai said and can be dismissed', async () => {
    const onDismissNotice = vi.fn()
    render(
      <CloudAgentPanel
        {...props}
        notice={{ title: 'Claude needs your input', body: 'Approve running npm test?', kind: 'attention', at: 0 }}
        onDismissNotice={onDismissNotice}
      />,
    )
    const banner = screen.getByTestId('cloud-notice')
    expect(banner).toHaveTextContent('Claude needs your input')
    expect(banner).toHaveTextContent('Approve running npm test?')
    await userEvent.setup().click(screen.getByRole('button', { name: 'Dismiss' }))
    expect(onDismissNotice).toHaveBeenCalled()
  })

  it('shows nothing without a notice', () => {
    render(<CloudAgentPanel {...props} />)
    expect(screen.queryByTestId('cloud-notice')).toBeNull()
  })

  it('shows one message at a time, the most pressing first, with the rest a click away', async () => {
    const user = userEvent.setup()
    render(
      <CloudAgentPanel
        {...props}
        phase="error"
        error="Teleport failed: boom"
        notice={{ title: 'Claude needs your input', body: '', kind: 'attention', at: 0 }}
        cliAttached
        onToggleCli={() => {}}
      />,
    )
    expect(screen.getByRole('alert')).toHaveTextContent('Teleport failed: boom')
    expect(screen.queryByTestId('cloud-notice')).toBeNull()
    await user.click(screen.getByRole('button', { name: '1 of 3' }))
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.getByTestId('cloud-notice')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '2 of 3' }))
    expect(screen.getByTestId('cloud-cli-attached')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Show terminal' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '3 of 3' }))
    expect(screen.getByRole('alert')).toBeInTheDocument()
  })
})
