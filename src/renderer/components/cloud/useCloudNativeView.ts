import { useEffect, useMemo, useReducer, useState } from 'react'
import type { CloudNativeStatus } from '../../../shared/cloud-native'
import {
  endCloudChallenge,
  ensureCloudAgent,
  startCloudChallenge,
  takeChallengeToast,
  useCloudChallenge,
} from '../../lib/cloudAgents'
import { CHALLENGE_ASK_MS, cloudAgentId, cloudAgentStartOptions, decideCloudView } from '../../lib/cloudView'
import { useCloudSessionStore } from '../../stores/cloudSessionStore'
import { useProjectStore } from '../../stores/projectStore'
import { useSessionStore } from '../../stores/sessionStore'
import { useSettingsStore } from '../../stores/settingsStore'
import { useToastStore } from '../../stores/toastStore'
import { useVisualAgentStore } from '../../stores/visualAgentStore'
import { canEmbedWebview } from './CloudWebView'
import type { CloudNativeView } from './types'

export const CHALLENGE_TOAST = "claude.ai wants a quick browser check before cloud sessions can update. Open a cloud session's Agent tab to pass it."

/**
 * The native side of a cloud session's tab: keeps its cloud agent running,
 * picks the view, and works through a browser check.
 */
export function useCloudNativeView(sessionId: string, visible: boolean, active: boolean): CloudNativeView | null {
  const session = useSessionStore((s) => s.sessions.find((x) => x.id === sessionId))
  const project = useProjectStore((s) => s.projects.find((p) => p.id === session?.projectId))
  const accounts = useProjectStore((s) => s.claudeAccounts)
  const mode = useSettingsStore((s) => s.cloudViewMode)
  const override = useCloudSessionStore((s) => s.viewOverrides[sessionId] ?? null)
  const agentId = cloudAgentId(sessionId)
  const status: CloudNativeStatus | undefined = useVisualAgentStore((s) => s.agents[agentId]?.cloudStatus)
  const episode = useCloudChallenge()
  const cloudId = session?.cloud?.sessionId
  const url = session?.cloud?.url
  const startOptions = useMemo(
    () => (session ? cloudAgentStartOptions(session, project, accounts) : null),
    // Read once per cloud session, like a local agent's start options.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [agentId, cloudId],
  )
  const [checkOpened, setCheckOpened] = useState(false)
  // Re-render once the browser check has had its time to clear.
  const [, bump] = useReducer((n: number) => n + 1, 0)

  useEffect(() => {
    if (active && startOptions) void ensureCloudAgent(startOptions)
  }, [active, startOptions])

  const challenged = status?.kind === 'challenge'
  useEffect(() => {
    if (!challenged) setCheckOpened(false)
  }, [challenged])

  const decision = decideCloudView({
    mode,
    override,
    status,
    checkOpened,
    pageSettledAt: episode?.settledAt ?? null,
    now: Date.now(),
  })
  const wantsNative = (override ?? mode) === 'native'

  // The main process polls the session on screen faster.
  const focused = active && visible && (decision.view === 'native' || challenged)
  useEffect(() => {
    if (!focused) return
    useVisualAgentStore.getState().cloudFocus(agentId, true)
    return () => useVisualAgentStore.getState().cloudFocus(agentId, false)
  }, [focused, agentId])

  // A browser check: load this session's page in the background (once per
  // episode) — that often clears it with no input — then re-check.
  useEffect(() => {
    // Passed: the clearance is shared, so the episode is over for every tab.
    if (status?.kind === 'live') endCloudChallenge()
    if (!challenged || !active || !visible || !wantsNative || !url) return
    startCloudChallenge(sessionId, url, canEmbedWebview())
  }, [active, visible, wantsNative, url, challenged, status?.kind, sessionId])

  const settledAt = episode?.settledAt ?? null
  useEffect(() => {
    if (!challenged || settledAt === null) return
    const wait = settledAt + CHALLENGE_ASK_MS - Date.now()
    if (wait <= 0) return
    const timer = setTimeout(() => bump(), wait)
    return () => clearTimeout(timer)
  }, [challenged, settledAt])

  const asking = decision.banner?.kind === 'challenge-ask'
  useEffect(() => {
    if (asking && takeChallengeToast()) useToastStore.getState().addToast('info', CHALLENGE_TOAST)
  }, [asking])

  if (!active || !startOptions) return null
  return {
    agentId,
    startOptions,
    decision,
    wanted: override ?? mode,
    onWanted: (next) => useCloudSessionStore.getState().setViewOverride(sessionId, next === mode ? null : next),
    onRetryNative: () => void useVisualAgentStore.getState().cloudRetry(agentId),
    onOpenCheck: () => setCheckOpened(true),
    onCloseCheck: () => setCheckOpened(false),
  }
}
