import { useState } from 'react'
import { pairCloud } from '../api/wsClient'
import { Button } from '@renderer/components/ui/Button'
import { Input } from '@renderer/components/ui/Input'
import { QrScanner } from '../components/QrScanner'

/**
 * Cloud-mode entry. The user types the desktop's word handle plus the 6-char
 * pairing code shown in the desktop popover. We never POST the code — it's
 * mixed into the encrypted key exchange so the relay can't see it.
 */
export function HandlePage({
  onPaired,
  initialError = null,
}: {
  onPaired: () => void
  initialError?: string | null
}) {
  const [handle, setHandle] = useState('')
  const [code, setCode] = useState('')
  const [label, setLabel] = useState('')
  const [error, setError] = useState<string | null>(initialError)
  const [busy, setBusy] = useState(false)
  const [scanning, setScanning] = useState(false)

  const onScanned = async (payload: { secret: string; handle?: string }) => {
    setScanning(false)
    if (!payload.handle) {
      setError('QR did not include a cloud handle. Make sure cloud relay is on in the desktop popover.')
      return
    }
    setError(null)
    setBusy(true)
    try {
      await pairCloud(payload.handle.trim().toLowerCase(), payload.secret)
      onPaired()
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setBusy(true)
    try {
      const labelToUse = label || navigator.userAgent.split(/[()]/)[1] || 'browser'
      // label is forwarded by openCloudConnection internally; this hook just
      // triggers the pair flow and resolves on auth success or error.
      void labelToUse
      await pairCloud(handle.trim().toLowerCase(), code.trim())
      // Auth happens async; the App component listens for connected state.
      onPaired()
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }

  const handleValid = /^[a-z]+(-[a-z]+){2,}$/.test(handle.trim().toLowerCase())

  if (scanning) {
    return <QrScanner onScanned={onScanned} onClose={() => setScanning(false)} />
  }

  return (
    <div
      className="min-h-screen bg-bg text-text flex items-center justify-center"
      style={{ padding: '24px 28px' }}
      data-theme="dark"
    >
      <div className="w-full max-w-sm">
        <div className="text-center" style={{ marginBottom: 32 }}>
          <img
            src="/icon.png"
            alt=""
            className="rounded-md"
            style={{ width: 64, height: 64, display: 'block', marginLeft: 'auto', marginRight: 'auto', marginBottom: 20 }}
          />
          <div className="inline-flex items-center gap-2 mb-3">
            <span className="text-lg font-semibold">Crucible Code</span>
            <span
              className="rounded-sm text-xs uppercase tracking-wider bg-accent text-bg font-bold"
              style={{ padding: '2px 6px' }}
            >
              Cloud
            </span>
          </div>
          <p className="text-base text-text-muted" style={{ marginTop: 8, lineHeight: 1.5 }}>
            Scan the QR shown in the Remote popover, or type the handle + code below.
          </p>
          <Button
            type="button"
            onClick={() => setScanning(true)}
            className="w-full"
            style={{ padding: '14px 16px', fontSize: 16, marginTop: 16 }}
          >
            Scan QR
          </Button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="bg-bg-secondary border border-border rounded-md"
          style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 16 }}
        >
          <Input
            autoFocus
            value={handle}
            onChange={(e) => setHandle(e.target.value)}
            placeholder="tiger-violet-cobalt"
            style={{ fontSize: 17, textAlign: 'center', padding: '14px 14px' }}
          />
          <Input
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            placeholder="ABCDEF"
            style={{ fontSize: 24, letterSpacing: 6, textAlign: 'center', textTransform: 'uppercase', padding: '16px 14px' }}
          />
          <Input
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="Device label (optional)"
            style={{ padding: '14px 14px', textAlign: 'center', fontSize: 16 }}
          />
          <Button
            type="submit"
            disabled={busy || !handleValid || code.length < 6}
            loading={busy}
            className="w-full"
            style={{ padding: '14px 16px', fontSize: 16 }}
          >
            Connect
          </Button>
          {error && <div className="text-sm text-danger">{error}</div>}
        </form>
      </div>
    </div>
  )
}
