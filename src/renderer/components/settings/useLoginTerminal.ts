import { useEffect, useRef, useState } from 'react'
import { Terminal } from '@xterm/xterm'
import { FitAddon } from '@xterm/addon-fit'
import { THEMES } from '../../../shared/themes'
import { useSettingsStore } from '../../stores/settingsStore'

/** Runs `claude auth login` for a config directory and shows its output in `host`. */
export function useLoginTerminal(configDir: string) {
  const host = useRef<HTMLDivElement>(null)
  const [done, setDone] = useState(false)

  useEffect(() => {
    if (!host.current) return
    const { theme } = useSettingsStore.getState()
    const term = new Terminal({
      theme: (THEMES.find((t) => t.name === theme) ?? THEMES[0]).terminal,
      fontSize: 13,
      fontFamily: 'Menlo, Monaco, "Courier New", monospace',
      cursorBlink: true,
      scrollback: 1000,
      rows: 14,
    })
    const fit = new FitAddon()
    term.loadAddon(fit)
    term.open(host.current)
    const frame = requestAnimationFrame(() => fit.fit())

    const authId = `auth-${crypto.randomUUID()}`
    const removeData = window.api.account.onAuthData((id, data) => {
      if (id === authId) term.write(data)
    })
    const removeExit = window.api.account.onAuthExit((id) => {
      if (id === authId) setDone(true)
    })
    void window.api.account.authSpawn(authId, configDir)

    return () => {
      cancelAnimationFrame(frame)
      removeData()
      removeExit()
      void window.api.account.authKill(authId)
      term.dispose()
    }
  }, [configDir])

  return { host, done }
}
