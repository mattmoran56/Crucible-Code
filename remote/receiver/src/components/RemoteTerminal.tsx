import { useEffect, useRef } from 'react'
import { Terminal } from '@xterm/xterm'
import { FitAddon } from '@xterm/addon-fit'
import '@xterm/xterm/css/xterm.css'
import { api } from '../api/wsClient'
import { terminalLook } from '../theme'

/**
 * Attaches to a terminal already running on the desktop: its recent output
 * first, then everything new. Keystrokes go back to the same shell.
 */
export function RemoteTerminal({ terminalId }: { terminalId: string }) {
  const hostRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!hostRef.current) return

    const term = new Terminal({
      ...terminalLook(),
      convertEol: true,
      scrollback: 5000,
    })
    const fit = new FitAddon()
    term.loadAddon(fit)
    term.open(hostRef.current)
    fit.fit()

    let disposed = false

    api.terminal
      .getBuffer(terminalId)
      .then((buf) => {
        if (disposed) return
        term.write(buf as string)
      })
      .catch(() => {})

    const offData = api.terminal.onData((eventTid, data) => {
      if (eventTid === terminalId) term.write(data)
    })

    term.onData((data) => {
      api.terminal.write(terminalId, data).catch(() => {})
    })

    const resize = () => {
      fit.fit()
      api.terminal.resize(terminalId, term.cols, term.rows).catch(() => {})
    }
    window.addEventListener('resize', resize)
    resize()

    const themeObserver = new MutationObserver(() => {
      term.options.theme = terminalLook().theme
    })
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    })

    return () => {
      disposed = true
      offData()
      window.removeEventListener('resize', resize)
      themeObserver.disconnect()
      term.dispose()
    }
  }, [terminalId])

  return <div ref={hostRef} className="min-h-0 flex-1 bg-bg p-2" />
}
