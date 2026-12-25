import { Suspense, lazy, useState } from 'react'
import { Banner, Button, Card, Field, Input, Spinner, TextInput } from '@renderer/components/ui'
import { ScanIcon } from '@renderer/components/ui/icons'
import { defaultDeviceLabel, type PairPayload } from '../api/pairPayload'
import { pair, pairCloud } from '../api/wsClient'

const QrScanner = lazy(() => import('../components/QrScanner'))

const HANDLE = /^[a-z]+(-[a-z]+){2,}$/
/** Browsers only offer the camera to secure pages, which a LAN address isn't. */
const hasCamera = () => !!navigator.mediaDevices?.getUserMedia

interface Props {
  /** `lan`: served by the desktop itself. `cloud`: by the hosted relay, so it needs to know which desktop. */
  mode: 'lan' | 'cloud'
  onPaired: () => void
  initialError?: string | null
}

export function PairingPage({ mode, onPaired, initialError = null }: Props) {
  const cloud = mode === 'cloud'
  const [handle, setHandle] = useState('')
  const [code, setCode] = useState('')
  const [label, setLabel] = useState('')
  const [error, setError] = useState<string | null>(initialError)
  const [busy, setBusy] = useState(false)
  const [scanning, setScanning] = useState(false)

  const connect = async ({ secret, handle: to }: PairPayload) => {
    if (cloud && !to) {
      setError('That code is for the same Wi-Fi only. Turn on "Through the relay" on your desktop, then scan again.')
      return
    }
    setError(null)
    setBusy(true)
    const name = label.trim() || defaultDeviceLabel()
    try {
      // The relay never sees the code: it only goes into the key exchange.
      if (cloud) await pairCloud(to!.trim().toLowerCase(), secret, name)
      else await pair(secret, name)
      onPaired()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  if (scanning) {
    return (
      <Suspense
        fallback={
          <div className="flex h-full items-center justify-center text-text-muted">
            <Spinner size={20} label="Starting the camera" />
          </div>
        }
      >
        <QrScanner
          onClose={() => setScanning(false)}
          onScanned={(payload) => {
            setScanning(false)
            void connect(payload)
          }}
        />
      </Suspense>
    )
  }

  const ready = code.trim().length >= 6 && (!cloud || HANDLE.test(handle.trim().toLowerCase()))

  return (
    <div className="safe-top safe-bottom h-full overflow-y-auto bg-bg text-text">
      <div className="mx-auto flex min-h-full max-w-sm flex-col justify-center gap-6 p-6">
        <header className="flex flex-col items-center text-center">
          <img src="/icon.png" alt="" className="mb-4 size-14 rounded-lg" />
          <h1 className="text-lg font-semibold">Pair with your desktop</h1>
          <p className="mt-1 text-sm text-text-muted">
            In Crucible Code, open Remote connection at the top right
            {hasCamera() ? ', then scan its QR code or type what it shows.' : ', then type the short code it shows.'}
          </p>
        </header>

        {error ? (
          <Banner tone="danger" role="alert">
            {error}
          </Banner>
        ) : null}

        {hasCamera() ? (
          <Button icon={ScanIcon} disabled={busy} onClick={() => setScanning(true)}>
            Scan QR code
          </Button>
        ) : null}

        <Card className="p-4">
          <form
            className="flex flex-col gap-4"
            onSubmit={(e) => {
              e.preventDefault()
              void connect({ secret: code.trim(), handle })
            }}
          >
            {cloud ? (
              <Input
                label="Relay handle"
                value={handle}
                onChange={(e) => setHandle(e.target.value)}
                placeholder="tiger-violet-cobalt"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
              />
            ) : null}
            <Field label="Short code">
              {(ids) => (
                <TextInput
                  {...ids}
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                  placeholder="ABCDEF"
                  autoCapitalize="characters"
                  autoComplete="one-time-code"
                  autoCorrect="off"
                  spellCheck={false}
                  className="font-mono tracking-widest"
                />
              )}
            </Field>
            <Input
              label="Name for this device"
              hint="Optional. It's how your desktop lists it."
              value={label}
              onChange={(e) => setLabel(e.target.value)}
            />
            <Button type="submit" variant={hasCamera() ? 'secondary' : 'primary'} disabled={!ready} loading={busy}>
              Pair
            </Button>
          </form>
        </Card>
      </div>
    </div>
  )
}
