import React, { useEffect, useState } from 'react'
import { PHRASES } from './loadingPhrases'
import { Spinner } from './ui'

const PHRASE_MS = 1800
const SWAP_MS = 200

/** Covers the window until the first load is done, then fades. The parent unmounts it. */
export function LoadingScreen({ visible }: { visible: boolean }) {
  const [index, setIndex] = useState(() => Math.floor(Math.random() * PHRASES.length))
  const [swapping, setSwapping] = useState(false)

  useEffect(() => {
    let swap: ReturnType<typeof setTimeout>
    const interval = setInterval(() => {
      setSwapping(true)
      swap = setTimeout(() => {
        setIndex((i) => (i + 1) % PHRASES.length)
        setSwapping(false)
      }, SWAP_MS)
    }, PHRASE_MS)
    return () => {
      clearInterval(interval)
      clearTimeout(swap)
    }
  }, [])

  return (
    <div
      className="fixed inset-0 z-tooltip flex flex-col items-center justify-center bg-bg transition-opacity duration-500"
      style={{ opacity: visible ? 1 : 0, pointerEvents: visible ? 'auto' : 'none' }}
    >
      <div
        aria-hidden="true"
        className="flex size-12 items-center justify-center rounded-full border border-border-strong text-lg font-semibold text-accent"
      >
        CC
      </div>
      <h1 className="mt-5 text-lg font-semibold text-text">Crucible Code</h1>
      <div className="mt-6 flex h-5 items-center gap-2 text-sm text-text-muted">
        <Spinner />
        <span className="transition-opacity duration-200" style={{ opacity: swapping ? 0 : 1 }}>
          {PHRASES[index]}
        </span>
      </div>
    </div>
  )
}
