import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

vi.mock('qrcode', () => ({ default: { toDataURL: async () => 'data:image/png;base64,AA==' } }))

import { RemoteTogglePopover } from '../../../../src/renderer/components/layout/RemoteTogglePopover'

type Remote = Window['api']['remote']
type Status = Awaited<ReturnType<Remote['getStatus']>>

const base: Status = {
  enabled: false,
  running: false,
  port: 7878,
  urls: [],
  pairingCode: null,
  pairingMode: 'qr',
  qrPayload: null,
  devices: [],
  cloud: { enabled: false, handle: null, ticket: null, connected: false, safetyNumber: null },
  requireApproval: false,
  pendingPairings: [],
}
const lan: Partial<Status> = {
  enabled: true,
  running: true,
  urls: ['http://192.168.1.42:7878/'],
  pairingCode: 'KX7QM2',
  qrPayload: 'http://192.168.1.42:7878/#pair=x',
}

let requested: (pending: Status['pendingPairings']) => void
let remote: Record<string, ReturnType<typeof vi.fn>>

function setup(status: Partial<Status> = {}) {
  let current: Status = { ...base, ...status }
  const respond = () => vi.fn(async () => current)
  remote = {
    getStatus: respond(),
    setEnabled: respond(),
    regenerateCode: respond(),
    revokeAll: respond(),
    setCloudEnabled: respond(),
    regenerateHandle: respond(),
    setRequireApproval: respond(),
    approvePairing: vi.fn(async () => (current = { ...current, pendingPairings: [] })),
    denyPairing: respond(),
    setPairingMode: respond(),
    onStatusChanged: vi.fn(() => () => {}),
    onPairingRequested: vi.fn((cb) => {
      requested = cb
      return () => {}
    }),
  }
  ;(window as unknown as { api: unknown }).api = { remote }
  render(<RemoteTogglePopover />)
}
const trigger = () => screen.getByRole('button', { name: 'Remote connection' })
const open = async () => {
  await waitFor(() => expect(remote.getStatus).toHaveBeenCalled())
  await userEvent.click(trigger())
  return screen.findByRole('dialog', { name: 'Remote connection' })
}

const originalApi = (window as unknown as { api: unknown }).api
beforeEach(() => vi.clearAllMocks())
afterEach(() => {
  ;(window as unknown as { api: unknown }).api = originalApi
})

describe('RemoteTogglePopover', () => {
  it('offers only the two switches while everything is off', async () => {
    setup()
    const panel = await open()
    await userEvent.click(within(panel).getByRole('switch', { name: 'On this network' }))
    expect(remote.setEnabled).toHaveBeenCalledWith(true)
    expect(within(panel).queryByText('Pair a device')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Remote connection is on')).not.toBeInTheDocument()
  })

  it('shows the QR code on the local network without needing the relay', async () => {
    setup(lan)
    const panel = await open()
    expect(await within(panel).findByAltText('Pairing QR code')).toBeInTheDocument()
    expect(within(panel).getByText('http://192.168.1.42:7878/')).toBeInTheDocument()
    expect(screen.getByLabelText('Remote connection is on')).toBeInTheDocument()
  })

  it('shows one code when both routes are on', async () => {
    setup({
      ...lan,
      pairingMode: 'code',
      cloud: { enabled: true, handle: 'silver-otter-79', ticket: 't', connected: true, safetyNumber: '123 456' },
    })
    const panel = await open()
    expect(within(panel).getAllByText('KX7QM2')).toHaveLength(1)
    expect(within(panel).getByText('silver-otter-79')).toBeInTheDocument()
    expect(within(panel).getByText('123 456')).toBeInTheDocument()
  })

  it('opens itself for a pairing request without taking focus, and approves it', async () => {
    const pending = [{ id: 'p1', label: 'iPhone', mode: 'lan' as const, code: 'KX7QM2', createdAt: 0 }]
    setup({ ...lan, requireApproval: true, pendingPairings: pending })
    expect(await screen.findByLabelText('1 waiting for approval')).toBeInTheDocument()
    act(() => requested(pending))
    const panel = await screen.findByRole('dialog', { name: 'Remote connection' })
    expect(panel).not.toHaveFocus()
    await userEvent.click(within(panel).getByRole('button', { name: 'Approve' }))
    expect(remote.approvePairing).toHaveBeenCalledWith('p1')
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Approve' })).not.toBeInTheDocument())
  })

  it('says why turning it on failed, without the IPC preamble', async () => {
    setup()
    remote.setEnabled.mockRejectedValue(
      new Error("Error invoking remote method 'remote:setEnabled': Error: address already in use")
    )
    const panel = await open()
    await userEvent.click(within(panel).getByRole('switch', { name: 'On this network' }))
    expect(await within(panel).findByRole('alert')).toHaveTextContent(/^address already in use$/)
  })

  it('confirms before unpairing every device', async () => {
    setup({ ...lan, devices: [{ token: 't', label: 'iPhone', createdAt: Date.now() }] })
    const panel = await open()
    await userEvent.click(within(panel).getByRole('button', { name: 'Unpair all' }))
    expect(remote.revokeAll).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Unpair all devices' }))
    expect(remote.revokeAll).toHaveBeenCalled()
  })
})
