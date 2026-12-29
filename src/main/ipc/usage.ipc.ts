import { BrowserWindow } from 'electron'
import { handle } from './handle'
import { IPC } from '../../shared/constants'
import * as usageService from '../services/usage.service'
import { getPlanUsage } from '../services/plan-usage.service'
import { getTokenUsage } from '../services/token-usage/report'

export function registerUsageHandlers(window: BrowserWindow) {
  // Start polling session usage files
  usageService.startUsagePolling(window)

  handle(IPC.USAGE_GET_SESSION, async (_e, sessionId: string) => {
    return usageService.getSessionUsage(sessionId)
  })

  handle(IPC.USAGE_GET_STATS, async (_e, configDir?: string) => {
    return usageService.getUsageStats(configDir)
  })

  handle(IPC.USAGE_GET_PLAN, async (_e, configDir?: string, opts?: { force?: boolean }) => {
    return getPlanUsage(configDir, opts)
  })

  // Checked by the service: this can also come from a paired phone.
  handle(IPC.USAGE_GET_TOKENS, async (_e, request: unknown) => {
    return getTokenUsage(request)
  })
}
