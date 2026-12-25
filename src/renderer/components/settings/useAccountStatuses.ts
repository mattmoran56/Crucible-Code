import { useCallback, useEffect, useState } from 'react'
import type { ClaudeAccount } from '../../../shared/types'

/** The account Claude Code uses when a project hasn't chosen one. */
export const DEFAULT_ACCOUNT: ClaudeAccount = { id: '', label: 'Default', configDir: '~/.claude' }

export interface AccountStatus {
  email: string | null
  orgName: string | null
}

/** Who each account is signed in as, by account id. Missing until it has been read. */
export function useAccountStatuses(accounts: ClaudeAccount[]) {
  const [statuses, setStatuses] = useState<Record<string, AccountStatus>>({})
  const [version, setVersion] = useState(0)

  useEffect(() => {
    let stale = false
    for (const { id, configDir } of [DEFAULT_ACCOUNT, ...accounts]) {
      window.api.account
        .authStatus(configDir)
        .catch(() => ({ email: null, orgName: null }))
        .then((status) => {
          if (!stale) setStatuses((all) => ({ ...all, [id]: status }))
        })
    }
    return () => {
      stale = true
    }
  }, [accounts, version])

  const refresh = useCallback(() => setVersion((v) => v + 1), [])
  return { statuses, refresh }
}
