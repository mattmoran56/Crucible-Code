import type { Meta, StoryObj } from '@storybook/react'
import { useEffect } from 'react'
import { RemoteTogglePopover } from './RemoteTogglePopover'

type RemoteStatus = Awaited<ReturnType<Window['api']['remote']['getStatus']>>
type PendingPairing = RemoteStatus['pendingPairings'][number]

function baseStatus(): RemoteStatus {
  return {
    enabled: false,
    running: false,
    port: 9876,
    urls: [],
    pairingCode: null,
    pairingMode: 'qr',
    qrPayload: null,
    devices: [],
    cloud: {
      enabled: false,
      handle: null,
      ticket: null,
      connected: false,
      safetyNumber: null,
    },
    requireApproval: false,
    pendingPairings: [],
  }
}

// The popover reads `window.api.remote`. Storybook's global preview mock
// (mock/mockApi.ts) doesn't include a remote namespace, so each story injects
// its own scenario via this decorator and clears it on unmount.
function withRemoteApi(status: RemoteStatus, opts: { autoOpen?: boolean; fail?: string } = {}) {
  return (Story: React.ComponentType) => {
    const api = window.api as unknown as Record<string, unknown>
    const prev = api.remote
    let current = status
    const listeners = new Set<(s: RemoteStatus) => void>()
    api.remote = {
      getStatus: async () => current,
      setEnabled: async (enabled: boolean) => {
        if (opts.fail) throw new Error(opts.fail)
        current = { ...current, enabled, running: enabled }
        listeners.forEach((cb) => cb(current))
        return current
      },
      regenerateCode: async () => current,
      revokeAll: async () => {
        current = { ...current, devices: [] }
        return current
      },
      onStatusChanged: (cb: (s: RemoteStatus) => void) => {
        listeners.add(cb)
        return () => listeners.delete(cb)
      },
      setCloudEnabled: async (enabled: boolean) => {
        current = { ...current, cloud: { ...current.cloud, enabled } }
        return current
      },
      regenerateHandle: async () => current,
      setRequireApproval: async (enabled: boolean) => {
        current = { ...current, requireApproval: enabled }
        return current
      },
      approvePairing: async (id: string) => {
        current = {
          ...current,
          pendingPairings: current.pendingPairings.filter((p) => p.id !== id),
        }
        return current
      },
      denyPairing: async (id: string) => {
        current = {
          ...current,
          pendingPairings: current.pendingPairings.filter((p) => p.id !== id),
        }
        return current
      },
      setPairingMode: async (mode: 'qr' | 'code') => {
        current = { ...current, pairingMode: mode }
        return current
      },
      onPairingRequested: (cb: (pending: PendingPairing[]) => void) => {
        // Fire once on mount if we want to auto-open the popover.
        if (opts.autoOpen && current.pendingPairings.length > 0) {
          queueMicrotask(() => cb(current.pendingPairings))
        }
        return () => {}
      },
    }
    // eslint-disable-next-line react-hooks/rules-of-hooks
    useEffect(() => {
      return () => {
        api.remote = prev
      }
    }, [])
    return (
      <div className="flex h-screen items-start justify-end p-2">
        <Story />
      </div>
    )
  }
}

const meta: Meta<typeof RemoteTogglePopover> = {
  title: 'Layout/RemoteTogglePopover',
  component: RemoteTogglePopover,
  parameters: { layout: 'fullscreen' },
}
export default meta

type Story = StoryObj<typeof RemoteTogglePopover>

export const Closed: Story = {
  decorators: [withRemoteApi(baseStatus())],
}

export const Open_LanOnly: Story = {
  decorators: [
    withRemoteApi({
      ...baseStatus(),
      enabled: true,
      running: true,
      urls: ['http://192.168.1.42:9876'],
      pairingCode: 'A7QM2KX7QM2KX7QM2KX7QM2KX7QM2KX7QM2KX7QM2KX7QM2KX7QM',
      qrPayload:
        'http://192.168.1.42:9876/#pair=eyJ2IjoxLCJzZWNyZXQiOiJBN1FNMktYN1FNMktYN1FNMktYN1FNMktYN1FNMktYN1FNMktYN1FNMktYN1FNMiJ9',
    }),
  ],
}

export const Open_CloudConnected: Story = {
  decorators: [
    withRemoteApi({
      ...baseStatus(),
      enabled: true,
      running: true,
      urls: ['http://192.168.1.42:9876'],
      pairingCode: 'A7QM2KX7QM2KX7QM2KX7QM2KX7QM2KX7QM2KX7QM2KX7QM2KX7QM',
      qrPayload:
        'http://192.168.1.42:9876/#pair=eyJ2IjoxLCJzZWNyZXQiOiJBN1FNMktYN1FNMktYN1FNMktYN1FNMktYN1FNMktYN1FNMktYN1FNMktYN1FNMiJ9',
      cloud: {
        enabled: true,
        handle: 'lively-ember-falcon',
        ticket: 'ticket-stub',
        connected: true,
        safetyNumber: '83 421  19 902  44 117  60 588',
      },
    }),
  ],
}

export const Open_PendingPairing: Story = {
  decorators: [
    withRemoteApi(
      {
        ...baseStatus(),
        enabled: true,
        running: true,
        urls: ['http://192.168.1.42:9876'],
        pairingCode: 'KX7QM2',
        pairingMode: 'code',
        requireApproval: true,
        cloud: {
          enabled: true,
          handle: 'lively-ember-falcon',
          ticket: 'ticket-stub',
          connected: true,
          safetyNumber: '83 421  19 902  44 117  60 588',
        },
        pendingPairings: [
          {
            id: 'pair_demo_1',
            label: "Matt's iPhone",
            mode: 'cloud',
            code: 'KX7QM2',
            createdAt: Date.now(),
          },
        ],
      },
      { autoOpen: true },
    ),
  ],
}

export const Open_ShortCodeMode: Story = {
  decorators: [
    withRemoteApi({
      ...baseStatus(),
      enabled: true,
      running: true,
      urls: ['http://192.168.1.42:9876'],
      pairingCode: 'KX7QM2',
      pairingMode: 'code',
      qrPayload: null,
    }),
  ],
}

export const Open_RequireApprovalOn: Story = {
  decorators: [
    withRemoteApi({
      ...baseStatus(),
      enabled: true,
      running: true,
      urls: ['http://192.168.1.42:9876'],
      pairingCode: 'A7QM2KX7QM2KX7QM2KX7QM2KX7QM2KX7QM2KX7QM2KX7QM2KX7QM',
      qrPayload:
        'http://192.168.1.42:9876/#pair=eyJ2IjoxLCJzZWNyZXQiOiJBN1FNMktYN1FNMktYN1FNMktYN1FNMktYN1FNMktYN1FNMktYN1FNMktYN1FNMiJ9',
      requireApproval: true,
      devices: [
        { token: 'a1b2', label: 'iPhone; CPU iPhone OS 26_1 like Mac OS X', createdAt: Date.now() - 3 * 86_400_000 },
        { token: 'c3d4', label: 'Macintosh; Intel Mac OS X 10_15_7', createdAt: Date.now() - 7_200_000 },
      ],
    }),
  ],
}

export const Open_Off: Story = {
  decorators: [withRemoteApi(baseStatus())],
}

export const Open_Failed: Story = {
  decorators: [withRemoteApi(baseStatus(), { fail: 'listen EADDRINUSE: address already in use 0.0.0.0:7878' })],
}
