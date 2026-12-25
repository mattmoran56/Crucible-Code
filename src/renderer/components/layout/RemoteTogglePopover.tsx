import { useEffect, useRef, useState } from 'react'
import QRCode from 'qrcode'
import { relativeTime } from '../../lib/time'
import {
  Banner,
  Button,
  ConfirmDialog,
  CountBadge,
  IconButton,
  PanelHeader,
  Popover,
  SectionLabel,
  SettingRow,
  Spinner,
  StatusDot,
  Switch,
  ToggleGroup,
} from '../ui'
import { CheckIcon, CopyIcon, RefreshIcon, RemoteIcon } from '../ui/icons'

type RemoteApi = Window['api']['remote']
type RemoteStatus = Awaited<ReturnType<RemoteApi['getStatus']>>

/** Electron wraps errors from the main process in its own sentence. */
const readable = (error: unknown) =>
  (error instanceof Error ? error.message : String(error)).replace(
    /^Error invoking remote method '[^']+':\s*(Error:\s*)?/,
    ''
  )

/** Phones name themselves with a piece of their user agent: "iPhone; CPU iPhone OS 26_1". */
const deviceName = (label: string) => label.split(';')[0].trim() || 'Browser'

export function RemoteTogglePopover() {
  // Absent in the mock app and Storybook's default preview.
  const remote: RemoteApi | undefined = window.api.remote
  const anchor = useRef<HTMLDivElement>(null)
  // A pairing request opens it too, and must not take focus from what is being typed.
  const [open, setOpen] = useState<false | 'click' | 'request'>(false)
  const [status, setStatus] = useState<RemoteStatus | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [confirmingUnpair, setConfirmingUnpair] = useState(false)

  useEffect(() => {
    if (!remote) return
    remote.getStatus().then(setStatus, (e) => setError(readable(e)))
    const offStatus = remote.onStatusChanged(setStatus)
    const offRequest = remote.onPairingRequested((pending) => {
      if (pending.length > 0) setOpen((was) => was || 'request')
    })
    return () => {
      offStatus()
      offRequest()
    }
  }, [remote])

  if (!remote) return null

  const run = async (action: Promise<RemoteStatus>) => {
    setError(null)
    try {
      setStatus(await action)
    } catch (e) {
      setError(readable(e))
    }
  }

  const on = !!status && (status.running || status.cloud.enabled)
  const waiting = status?.pendingPairings.length ?? 0

  return (
    <>
      <div ref={anchor} className="titlebar-no-drag relative flex">
        <IconButton
          label="Remote connection"
          size="md"
          aria-haspopup="dialog"
          aria-expanded={!!open}
          onClick={() => setOpen((was) => (was ? false : 'click'))}
        >
          <RemoteIcon size={16} />
        </IconButton>
        <span className="pointer-events-none absolute right-0.5 top-0.5 flex">
          {waiting > 0 ? (
            <CountBadge
              count={waiting}
              label={`${waiting} waiting for approval`}
              className="bg-warning text-on-accent"
            />
          ) : on ? (
            <StatusDot tone="success" label="Remote connection is on" className="m-1 ring-2 ring-bg-secondary" />
          ) : null}
        </span>
      </div>

      <Popover
        open={!!open && !!status}
        onClose={() => setOpen(false)}
        anchorRef={anchor}
        align="end"
        autoFocus={open === 'click'}
        role="dialog"
        aria-label="Remote connection"
        className="w-88 rounded-lg"
      >
        {status ? (
          <>
            <PanelHeader title="Remote connection" className="pl-4" />

            {status.pendingPairings.map((request) => (
              <Banner
                key={request.id}
                edge
                tone="warning"
                className="px-4"
                actions={
                  <>
                    <Button variant="ghost" size="sm" onClick={() => run(remote.denyPairing(request.id))}>
                      Deny
                    </Button>
                    <Button size="sm" onClick={() => run(remote.approvePairing(request.id))}>
                      Approve
                    </Button>
                  </>
                }
              >
                <div className="truncate font-medium" title={request.label}>
                  {deviceName(request.label)}
                </div>
                <div className="text-xs text-text-muted">
                  wants to pair {request.mode === 'lan' ? 'on this network' : 'through the relay'}
                  {request.code ? (
                    <>
                      . Its code is <code className="font-mono text-text">{request.code}</code>
                    </>
                  ) : null}
                </div>
              </Banner>
            ))}

            {error ? (
              <Banner edge tone="danger" role="alert" className="break-words px-4">
                {error}
              </Banner>
            ) : null}

            <SettingRow label="On this network" description="From a browser on the same Wi-Fi">
              <Switch
                label="On this network"
                checked={status.enabled}
                onChange={(next) => run(remote.setEnabled(next))}
              />
            </SettingRow>
            <SettingRow
              label="Through the relay"
              description={
                status.cloud.enabled ? (
                  <span className="flex items-center gap-1.5">
                    <StatusDot tone={status.cloud.connected ? 'success' : 'warning'} />
                    {status.cloud.connected ? 'Connected' : 'Connecting to the relay'}
                  </span>
                ) : (
                  'From anywhere, end-to-end encrypted'
                )
              }
            >
              <Switch
                label="Through the relay"
                checked={status.cloud.enabled}
                onChange={(next) => run(remote.setCloudEnabled(next))}
              />
            </SettingRow>

            {on ? (
              <>
                <PairDevice status={status} remote={remote} run={run} />
                <SettingRow label="Ask before pairing" description="Approve each new device here first">
                  <Switch
                    label="Ask before pairing"
                    checked={status.requireApproval}
                    onChange={(next) => run(remote.setRequireApproval(next))}
                  />
                </SettingRow>
              </>
            ) : null}

            {status.devices.length > 0 ? (
              <section className="px-4 py-3">
                <div className="flex items-center justify-between">
                  <SectionLabel>Paired devices</SectionLabel>
                  <Button variant="ghost" size="sm" className="-mr-2" onClick={() => setConfirmingUnpair(true)}>
                    Unpair all
                  </Button>
                </div>
                <ul className="mt-1 flex flex-col gap-1">
                  {status.devices.map((device) => (
                    <li key={device.token} className="flex items-baseline gap-3">
                      <span className="min-w-0 flex-1 truncate" title={device.label}>
                        {deviceName(device.label)}
                      </span>
                      <span className="text-xs tabular-nums text-text-muted">{relativeTime(device.createdAt)}</span>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
          </>
        ) : null}
      </Popover>

      <ConfirmDialog
        open={confirmingUnpair}
        onClose={() => setConfirmingUnpair(false)}
        action="Unpair all devices"
        onConfirm={() => run(remote.revokeAll())}
      >
        Each one loses access now and has to pair again.
      </ConfirmDialog>
    </>
  )
}

function PairDevice({
  status,
  remote,
  run,
}: {
  status: RemoteStatus
  remote: RemoteApi
  run: (action: Promise<RemoteStatus>) => void
}) {
  const { cloud, running, urls, pairingMode } = status
  return (
    <section className="flex flex-col gap-3 border-b border-border px-4 py-3">
      <div className="flex items-center justify-between">
        <SectionLabel>Pair a device</SectionLabel>
        <ToggleGroup
          label="Pair with"
          value={pairingMode}
          onChange={(mode) => run(remote.setPairingMode(mode))}
          options={[
            { value: 'qr', label: 'QR code' },
            { value: 'code', label: 'Short code' },
          ]}
        />
      </div>

      <PairingCode status={status} onRegenerate={() => run(remote.regenerateCode())} />

      {running ? (
        urls.length > 0 ? (
          <Copyable label="Address" values={urls} />
        ) : (
          <p className="text-xs text-text-muted">
            This computer has no network address. Connect it to Wi-Fi to pair on this network.
          </p>
        )
      ) : null}
      {cloud.enabled && cloud.handle ? (
        <Copyable
          label="Relay handle"
          values={[cloud.handle]}
          action={
            <IconButton label="New handle" onClick={() => run(remote.regenerateHandle())}>
              <RefreshIcon size={12} />
            </IconButton>
          }
        />
      ) : null}
      {cloud.enabled && cloud.safetyNumber ? (
        <div>
          <SectionLabel>Safety number</SectionLabel>
          <p className="mt-0.5 font-mono text-text">{cloud.safetyNumber}</p>
          <p className="text-xs text-text-muted">Your phone must show the same one.</p>
        </div>
      ) : null}
    </section>
  )
}

/** The secret a phone pairs with, for both routes: something to scan, or to type. */
function PairingCode({ status, onRegenerate }: { status: RemoteStatus; onRegenerate: () => void }) {
  const { pairingMode, pairingCode, qrPayload, cloud } = status
  const [qr, setQr] = useState<string | null>(null)

  useEffect(() => {
    setQr(null)
    if (!qrPayload) return
    let current = true
    QRCode.toDataURL(qrPayload, { width: 352, errorCorrectionLevel: 'M' }).then(
      (url) => current && setQr(url),
      () => {}
    )
    return () => {
      current = false
    }
  }, [qrPayload])

  const regenerate = (
    <Button variant="ghost" size="sm" icon={RefreshIcon} onClick={onRegenerate}>
      New code
    </Button>
  )

  if (pairingMode === 'code') {
    return (
      <div className="flex items-center justify-between rounded-md bg-bg-tertiary py-2 pl-3 pr-2">
        <code className="font-mono text-lg font-semibold tracking-widest text-text">{pairingCode ?? '······'}</code>
        {regenerate}
      </div>
    )
  }

  if (!qrPayload) {
    return (
      <p className="text-text-muted">A QR code needs a network address. Connect to Wi-Fi, or use a short code.</p>
    )
  }

  return (
    <div className="flex flex-col items-center gap-2">
      {/* Always dark on white: scanners need the contrast. */}
      <div className="flex size-44 items-center justify-center overflow-hidden rounded-md bg-white">
        {qr ? <img src={qr} alt="Pairing QR code" className="size-full" /> : <Spinner size={20} className="text-black" />}
      </div>
      <p className="text-center text-xs text-text-muted">
        {cloud.enabled
          ? 'Scan it from Crucible on your phone.'
          : 'Scan it with your phone’s camera, on the same Wi-Fi.'}
      </p>
      {regenerate}
    </div>
  )
}

function Copyable({ label, values, action }: { label: string; values: string[]; action?: React.ReactNode }) {
  const [copied, setCopied] = useState<string | null>(null)

  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(null), 1500)
    return () => clearTimeout(timer)
  }, [copied])

  return (
    <div>
      <SectionLabel>{label}</SectionLabel>
      {values.map((value) => (
        <div key={value} className="flex items-center">
          <code className="min-w-0 flex-1 truncate font-mono text-text" title={value}>
            {value}
          </code>
          <IconButton
            label={copied === value ? 'Copied' : `Copy ${label.toLowerCase()}`}
            onClick={() => void navigator.clipboard.writeText(value).then(() => setCopied(value))}
          >
            {copied === value ? <CheckIcon size={12} className="text-success" /> : <CopyIcon size={12} />}
          </IconButton>
          {action}
        </div>
      ))}
    </div>
  )
}
