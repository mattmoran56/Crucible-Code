// Drives a cloud session's Agent tab: creates the cloud session
// (useCloudCreate), then shows it, natively through its cloud agent or as the
// embedded claude.ai/code page (useCloudNativeView), and teleports it down to
// the worktree on request (useCloudTeleport).

import React, { useCallback, useMemo } from 'react'
import { wantsCloudAgent } from '../../lib/cloudView'
import { setSessionVoice, voiceAction, voiceTurnEvents } from '../../lib/cloudVoice'
import { useCloudVoiceStore } from '../../stores/cloudVoiceStore'
import { useCloudNoticeStore } from '../../stores/cloudNoticeStore'
import { useCloudSessionStore } from '../../stores/cloudSessionStore'
import { useProjectStore } from '../../stores/projectStore'
import { useSessionStore } from '../../stores/sessionStore'
import { useTerminalStore } from '../../stores/terminalStore'
import { useToastStore } from '../../stores/toastStore'
import { CloudAgentPanel } from './CloudAgentPanel'
import { useCloudCreate } from './useCloudCreate'
import { useCloudNativeView } from './useCloudNativeView'
import { useCloudTeleport } from './useCloudTeleport'

/** The Agent tab id the PTYs report under (matches the main process). */
const AGENT_TAB = 'agent'

/** Where the user lists their cloud sessions (a create may have gone through unseen). */
const CLAUDE_CODE_HOME = 'https://claude.ai/code'

export function CloudAgentHost({
  sessionId,
  visible,
  embedWebview,
}: {
  sessionId: string
  visible: boolean
  /** Passed through to the panel (tests/stories). */
  embedWebview?: boolean
}) {
  const session = useSessionStore((s) => s.sessions.find((x) => x.id === sessionId))
  const project = useProjectStore((s) => s.projects.find((p) => p.id === session?.projectId))
  const notice = useCloudNoticeStore((s) => s.notices[sessionId] ?? null)
  const voiceCall = useCloudVoiceStore((s) => s.calls[sessionId] ?? null)
  const voiceTurnList = voiceCall?.turns
  const voiceTurns = useMemo(() => (voiceTurnList ? voiceTurnEvents(voiceTurnList) : undefined), [voiceTurnList])
  const branchNotice = useCloudSessionStore((s) => s.branchNotices[sessionId] ?? null)
  const cloud = session?.cloud

  const register = useCallback(
    (terminalId: string) => {
      useTerminalStore
        .getState()
        .registerDynamicTerminal(AGENT_TAB, terminalId, sessionId, session?.name ?? sessionId, 'claude', sessionId)
    },
    [sessionId, session?.name]
  )

  const create = useCloudCreate(sessionId, register)
  const teleport = useCloudTeleport(sessionId, register)
  // The cloud agent runs while this is a live cloud session; a teleport stops it first.
  const native = useCloudNativeView(sessionId, visible, !!session && wantsCloudAgent(session, teleport.leaving))

  const openCloudHome = useCallback(() => {
    void window.api.cloudSession.openUrl(CLAUDE_CODE_HOME)
  }, [])

  const deleteSession = useCallback(async () => {
    const current = useSessionStore.getState().sessions.find((s) => s.id === sessionId)
    if (!current || !project) return
    await useSessionStore.getState().removeSession(current.projectId, project.repoPath, current.id, { deleteRemoteBranch: true })
  }, [sessionId, project])

  const openInBrowser = useCallback(() => {
    if (cloud?.url) void window.api.cloudSession.openUrl(cloud.url)
  }, [cloud?.url])

  const cleanupBranch = useCallback(
    async (branch: string): Promise<string> => {
      const repoPath = project?.repoPath
      if (!repoPath) throw new Error('Project not found')
      await window.api.worktree.deleteLocalBranch(repoPath, branch)
      let remote = 'and on origin'
      try {
        await window.api.worktree.deleteRemoteBranch(repoPath, branch)
      } catch (err) {
        remote = `locally (origin: ${err instanceof Error ? err.message : String(err)})`
      }
      useToastStore.getState().addToast('info', `Deleted ${branch} ${remote}.`)
      return `Deleted ${branch} ${remote}.`
    },
    [project?.repoPath]
  )

  if (!session) return null
  const { pending } = create
  return (
    <CloudAgentPanel
      session={session}
      visible={visible}
      embedWebview={embedWebview}
      phase={pending ? create.phase : teleport.phase}
      error={pending ? create.error : teleport.error}
      terminalId={teleport.terminalId ?? create.terminalId}
      native={native}
      onToggleVoice={cloud ? () => void setSessionVoice(session, !session.cloudVoice) : undefined}
      voice={
        cloud && session.cloudVoice
          ? {
              call: voiceCall,
              turns: voiceTurns,
              onStart: () => void voiceAction(session.id, 'start'),
              onEnd: () => void voiceAction(session.id, 'end'),
              onToggleMic: () => void voiceAction(session.id, 'mic'),
            }
          : null
      }
      onOpenInBrowser={openInBrowser}
      mayExist={create.mayExist}
      onRetryCreate={pending ? () => void create.start() : undefined}
      onDeleteSession={pending ? deleteSession : undefined}
      onOpenCloudHome={openCloudHome}
      cliAttached={!teleport.terminalId && create.attached}
      showingCli={create.showCli}
      onToggleCli={create.toggleCli}
      onCloseCli={create.closeCli}
      teleportRun={teleport.run}
      onTeleport={() => void teleport.teleport()}
      onFinishTeleport={teleport.finishTeleport}
      onOpenLocally={teleport.openLocally}
      dirtyFiles={teleport.dirtyFiles}
      onDismissError={teleport.dismissError}
      teleportIncomplete={!pending && teleport.incomplete}
      onDismissIncomplete={teleport.dismissIncomplete}
      branchNotice={branchNotice}
      onCleanupBranch={cleanupBranch}
      notice={notice}
      onDismissNotice={() => useCloudNoticeStore.getState().dismiss(session.id)}
    />
  )
}
