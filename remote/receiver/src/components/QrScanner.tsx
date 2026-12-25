import { useEffect, useRef, useState } from 'react'
import jsQR from 'jsqr'
import { Banner, Button } from '@renderer/components/ui'
import { parsePairPayload, type PairPayload } from '../api/pairPayload'

/**
 * Fullscreen camera that looks for the desktop's pairing QR code. Load it
 * lazily: the decoder is large and only pairing needs it.
 */
export default function QrScanner({
  onScanned,
  onClose,
}: {
  onScanned: (payload: PairPayload) => void
  onClose: () => void
}) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const [error, setError] = useState<string | null>(null)
  const scanned = useRef(onScanned)
  scanned.current = onScanned

  useEffect(() => {
    const canvas = document.createElement('canvas')
    let stream: MediaStream | null = null
    let frame = 0
    let stopped = false

    const scan = () => {
      const video = videoRef.current
      const context = canvas.getContext('2d', { willReadFrequently: true })
      if (stopped || !video || !context) return
      if (video.readyState === video.HAVE_ENOUGH_DATA) {
        canvas.width = video.videoWidth
        canvas.height = video.videoHeight
        context.drawImage(video, 0, 0)
        const { data, width, height } = context.getImageData(0, 0, canvas.width, canvas.height)
        const code = jsQR(data, width, height, { inversionAttempts: 'dontInvert' })
        // Any other QR code in view is ignored.
        const payload = code && parsePairPayload(code.data)
        if (payload) {
          scanned.current(payload)
          return
        }
      }
      frame = requestAnimationFrame(scan)
    }

    const start = async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        })
        if (stopped || !videoRef.current) {
          stream.getTracks().forEach((track) => track.stop())
          return
        }
        videoRef.current.srcObject = stream
        await videoRef.current.play()
        scan()
      } catch (e) {
        if (stopped) return
        setError(
          e instanceof DOMException && e.name === 'NotAllowedError'
            ? 'Allow camera access for this site in your browser, or go back and type the code.'
            : `The camera didn't start: ${e instanceof Error ? e.message : String(e)}`
        )
      }
    }
    void start()

    return () => {
      stopped = true
      cancelAnimationFrame(frame)
      stream?.getTracks().forEach((track) => track.stop())
    }
  }, [])

  return (
    <div className="fixed inset-0 z-dialog flex flex-col bg-black">
      <div className="relative min-h-0 flex-1 overflow-hidden">
        <video ref={videoRef} playsInline muted className="size-full object-cover" />
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div className="aspect-square w-[min(70vw,280px)] rounded-lg border-2 border-white shadow-[0_0_0_100vmax_var(--color-overlay)]" />
        </div>
      </div>
      <div className="safe-bottom bg-bg-secondary">
        <div className="mx-auto flex max-w-sm flex-col gap-3 p-4">
          {error ? (
            <Banner tone="danger" role="alert">
              {error}
            </Banner>
          ) : (
            <p className="text-center text-sm text-text-muted">Point it at the QR code on your desktop.</p>
          )}
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </div>
    </div>
  )
}
