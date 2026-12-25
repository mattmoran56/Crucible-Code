import { describe, expect, it, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

// jsdom's localStorage isn't reliably exposed at the global scope under our
// vitest config — polyfill a minimal in-memory store before importing modules
// that read it at evaluation time.
if (typeof globalThis.localStorage === 'undefined') {
  const store = new Map<string, string>()
  ;(globalThis as { localStorage: Storage }).localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, String(v)),
    removeItem: (k: string) => void store.delete(k),
    clear: () => store.clear(),
    key: (i: number) => Array.from(store.keys())[i] ?? null,
    get length() { return store.size },
  }
}

import { ProjectTabs } from '../../../remote/receiver/src/components/ProjectTabs'
import { SessionSidebar } from '../../../remote/receiver/src/components/SessionSidebar'
import { ThemePicker } from '../../../remote/receiver/src/components/ThemePicker'
import { MobileNav } from '../../../remote/receiver/src/components/MobileNav'
import { PairingPage } from '../../../remote/receiver/src/pages/PairingPage'
import { parsePairPayload } from '../../../remote/receiver/src/api/pairPayload'
import { buildHash, parseHash, type Route } from '../../../remote/receiver/src/route'
import { applyStoredTheme } from '../../../remote/receiver/src/theme'
import { THEMES } from '../../../src/shared/themes'

const wsClientMocks = vi.hoisted(() => ({ pair: vi.fn(), pairCloud: vi.fn() }))
vi.mock('../../../remote/receiver/src/api/wsClient', () => ({
  ...wsClientMocks,
  api: {},
  wsClient: { on: vi.fn() },
}))

describe('receiver/ProjectTabs', () => {
  it('marks the active project tab and routes clicks to onSelect', async () => {
    const onSelect = vi.fn()
    const user = userEvent.setup()
    render(
      <ProjectTabs
        projects={[
          { id: 'a', name: 'Alpha' },
          { id: 'b', name: 'Beta' },
        ]}
        activeProjectId="a"
        onSelect={onSelect}
      />
    )
    const alpha = screen.getByRole('tab', { name: 'Alpha' })
    const beta = screen.getByRole('tab', { name: 'Beta' })
    expect(alpha).toHaveAttribute('aria-selected', 'true')
    expect(beta).toHaveAttribute('aria-selected', 'false')
    await user.click(beta)
    expect(onSelect).toHaveBeenCalledWith('b')
  })
})

describe('receiver/SessionSidebar', () => {
  const sessions = [
    { id: 's1', name: 'First', branchName: 'feat/a' },
    { id: 's2', name: 'Second' },
  ]

  it('renders sessions with branch names and routes clicks', async () => {
    const onSelect = vi.fn()
    const user = userEvent.setup()
    render(
      <SessionSidebar
        sessions={sessions}
        activeSessionId="s1"
        settingsOpen={false}
        onSelectSession={onSelect}
        onOpenSettings={() => {}}
      />
    )
    expect(screen.getByText('First')).toBeInTheDocument()
    expect(screen.getByText('feat/a')).toBeInTheDocument()
    await user.click(screen.getByText('Second'))
    expect(onSelect).toHaveBeenCalledWith('s2')
  })

  it('routes settings clicks to onOpenSettings', async () => {
    const onOpen = vi.fn()
    const user = userEvent.setup()
    render(
      <SessionSidebar
        sessions={sessions}
        activeSessionId={null}
        settingsOpen={false}
        onSelectSession={() => {}}
        onOpenSettings={onOpen}
      />
    )
    await user.click(screen.getByText('Settings'))
    expect(onOpen).toHaveBeenCalled()
  })

  it('shows a loading state until sessions arrive', () => {
    render(
      <SessionSidebar
        sessions={null}
        activeSessionId={null}
        settingsOpen={false}
        onSelectSession={() => {}}
        onOpenSettings={() => {}}
      />
    )
    expect(screen.getByRole('status', { name: 'Loading sessions' })).toBeInTheDocument()
  })
})

describe('receiver/ThemePicker', () => {
  beforeEach(() => {
    localStorage.clear()
    document.documentElement.removeAttribute('data-theme')
  })

  it('offers every theme the desktop has, and applies and remembers the chosen one', async () => {
    const user = userEvent.setup()
    const { unmount } = render(<ThemePicker />)
    expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual(THEMES.map((t) => t.label))
    await user.selectOptions(screen.getByRole('combobox', { name: 'Theme' }), 'Light')
    expect(document.documentElement.dataset.theme).toBe('light')
    unmount()
    render(<ThemePicker />)
    expect(screen.getByRole('combobox')).toHaveValue('light')
  })

  it('falls back to the default when the stored theme no longer exists', () => {
    localStorage.setItem('codecrucible-remote-theme', 'gone')
    applyStoredTheme()
    expect(document.documentElement.dataset.theme).toBe('dark')
  })
})

describe('receiver/MobileNav', () => {
  const baseProps = {
    open: true,
    onClose: () => {},
    projects: [
      { id: 'a', name: 'Alpha' },
      { id: 'b', name: 'Beta' },
    ],
    activeProjectId: 'a',
    onSelectProject: vi.fn(),
    sessions: [{ id: 's1', name: 'First' }],
    activeSessionId: null,
    settingsOpen: false,
    onSelectSession: vi.fn(),
    onOpenSettings: vi.fn(),
  }

  it('renders project picker, session list, and settings entry when open', () => {
    render(<MobileNav {...baseProps} />)
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(screen.getByText('Alpha')).toBeInTheDocument()
    expect(screen.getByText('First')).toBeInTheDocument()
    expect(screen.getByText('Settings')).toBeInTheDocument()
  })

  it('clicking a session calls onSelectSession with its id', async () => {
    const onSelectSession = vi.fn()
    const user = userEvent.setup()
    render(<MobileNav {...baseProps} onSelectSession={onSelectSession} />)
    await user.click(screen.getByText('First'))
    expect(onSelectSession).toHaveBeenCalledWith('s1')
  })

  it('cannot be reached while closed', () => {
    render(<MobileNav {...baseProps} open={false} />)
    expect(screen.getByText('First').closest('[inert]')).not.toBeNull()
  })

  it('takes focus while open and marks where you are', () => {
    render(<MobileNav {...baseProps} activeSessionId="s1" />)
    expect(screen.getByRole('button', { name: 'Alpha' })).toHaveFocus()
    expect(screen.getByRole('button', { name: 'Alpha' })).toHaveAttribute('aria-current', 'true')
    expect(screen.getByRole('button', { name: 'First' })).toHaveAttribute('aria-current', 'true')
  })

  it('closes on Escape', async () => {
    const onClose = vi.fn()
    const user = userEvent.setup()
    render(<MobileNav {...baseProps} onClose={onClose} />)
    await user.keyboard('{Escape}')
    expect(onClose).toHaveBeenCalled()
  })
})

describe('receiver/PairingPage', () => {
  beforeEach(() => vi.clearAllMocks())

  it('pairs on the local network with the code and device name', async () => {
    const user = userEvent.setup()
    const onPaired = vi.fn()
    render(<PairingPage mode="lan" onPaired={onPaired} />)
    expect(screen.queryByLabelText('Relay handle')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Pair' })).toBeDisabled()
    await user.type(screen.getByLabelText('Short code'), 'kx7qm2')
    await user.type(screen.getByLabelText('Name for this device'), 'Kitchen iPad')
    await user.click(screen.getByRole('button', { name: 'Pair' }))
    expect(wsClientMocks.pair).toHaveBeenCalledWith('KX7QM2', 'Kitchen iPad')
    expect(onPaired).toHaveBeenCalled()
  })

  it('passes the device name through the relay too', async () => {
    const user = userEvent.setup()
    render(<PairingPage mode="cloud" onPaired={() => {}} />)
    await user.type(screen.getByLabelText('Relay handle'), 'Lively-Ember-Falcon')
    await user.type(screen.getByLabelText('Short code'), 'KX7QM2')
    await user.type(screen.getByLabelText('Name for this device'), 'Phone')
    await user.click(screen.getByRole('button', { name: 'Pair' }))
    expect(wsClientMocks.pairCloud).toHaveBeenCalledWith('lively-ember-falcon', 'KX7QM2', 'Phone')
  })

  it('shows why pairing failed', async () => {
    wsClientMocks.pair.mockRejectedValueOnce(new Error('That code is wrong or has expired.'))
    const user = userEvent.setup()
    render(<PairingPage mode="lan" onPaired={() => {}} />)
    await user.type(screen.getByLabelText('Short code'), 'KX7QM2{Enter}')
    expect(await screen.findByRole('alert')).toHaveTextContent('That code is wrong or has expired.')
  })

  it('offers the camera only where the browser has one', () => {
    render(<PairingPage mode="lan" onPaired={() => {}} />)
    expect(screen.queryByRole('button', { name: 'Scan QR code' })).not.toBeInTheDocument()
  })
})

describe('receiver/pair payload', () => {
  const encode = (data: unknown) => btoa(JSON.stringify(data)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')

  it('reads the QR code as a URL or a bare fragment', () => {
    const pair = `pair=${encode({ v: 1, secret: 'ABC', handle: 'a-b-c' })}`
    expect(parsePairPayload(`http://10.0.0.2:7878/#${pair}`)).toEqual({ secret: 'ABC', handle: 'a-b-c' })
    expect(parsePairPayload(pair)).toEqual({ secret: 'ABC', handle: 'a-b-c' })
  })

  it.each(['https://example.com', '#pair=%%%', `#pair=${encode({ v: 1 })}`, ''])('ignores %s', (text) => {
    expect(parsePairPayload(text)).toBeNull()
  })
})

describe('receiver/route', () => {
  it.each<Route>([
    { name: 'home' },
    { name: 'project', projectId: 'p', view: 'sessions' },
    { name: 'project', projectId: 'p', view: 'settings' },
    { name: 'session', projectId: 'p', sessionId: 's' },
  ])('survives a round trip through the address: %o', (route) => {
    location.hash = buildHash(route)
    expect(parseHash()).toEqual(route)
  })
})
