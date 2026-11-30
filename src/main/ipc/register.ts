import { BrowserWindow } from 'electron'
import { handle } from './handle'
import { registerGitHandlers } from './git.ipc'
import { registerWorktreeHandlers } from './worktree.ipc'
import { registerTerminalHandlers } from './terminal.ipc'
import { registerNotificationHandlers } from './notification.ipc'
import { registerProjectHandlers } from './project.ipc'
import { registerGithubHandlers } from './github.ipc'
import { registerPRDeskHandlers } from './pr-desk.ipc'
import { registerUpdateHandlers } from './update.ipc'
import { registerNotesHandlers } from './notes.ipc'
import { registerUsageHandlers } from './usage.ipc'
import { registerFileHandlers } from './file.ipc'
import { registerButtonHandlers } from './button.ipc'
import { registerStartupPromptHandlers } from './startup-prompt.ipc'
import { registerReviewLoopHandlers } from './review-loop.ipc'
import { registerSchedulerHandlers } from './scheduler.ipc'
import { registerNotionHandlers } from './notion.ipc'
import { registerRemoteHandlers } from './remote.ipc'
import { registerVisualAgentHandlers } from './visual-agent.ipc'
import { registerDictationHandlers } from './dictation.ipc'
import { registerCloudSessionHandlers } from './cloud-session.ipc'
import { registerSandboxerHandlers } from './sandboxer.ipc'
import { registerAgentBrowserHandlers } from './agent-browser.ipc'
import { registerWindowHandlers } from './window.ipc'
import { registerSessionDispatchHandlers } from './session-dispatch.ipc'
import {
  registerContextMapping,
  removeContextMapping,
} from '../services/notification-server'
import type { ContextKind } from '../../shared/types'
import { IPC } from '../../shared/constants'
import { disposeSession } from '../services/session-dispose.service'

export function registerAllHandlers(window: BrowserWindow) {
  registerGitHandlers()
  registerWorktreeHandlers()
  registerTerminalHandlers(window)
  registerNotificationHandlers()
  registerProjectHandlers(window)
  registerGithubHandlers()
  registerPRDeskHandlers()
  registerUpdateHandlers(window)
  registerNotesHandlers()
  registerUsageHandlers(window)
  registerFileHandlers(window)
  registerButtonHandlers(window)
  registerStartupPromptHandlers()
  registerReviewLoopHandlers(window)
  registerSchedulerHandlers(window)
  registerNotionHandlers(window)
  registerRemoteHandlers(window)
  registerVisualAgentHandlers(window)
  registerDictationHandlers()
  registerCloudSessionHandlers(window)
  registerSandboxerHandlers(window)
  registerAgentBrowserHandlers()
  registerWindowHandlers()
  registerSessionDispatchHandlers(window)

  // Context mapping management for notification routing.
  // The renderer registers sessions, the Code editor (per-project) and individual
  // PRs as 'contexts' that hook events can be attributed to.
  handle(
    'notification:register-session',
    async (
      _e,
      contextId: string,
      name: string,
      projectId: string,
      worktreePath: string,
      kind: ContextKind = 'session'
    ) => {
      registerContextMapping({ contextId, name, projectId, worktreePath, kind })
    }
  )

  handle('notification:unregister-session', async (_e, contextId: string) => {
    removeContextMapping(contextId)
  })

  // A session was deleted: drop its agents, runs, usage polling and context.
  handle(IPC.SESSION_DISPOSE, async (_e, sessionId: string) => {
    disposeSession(sessionId)
  })
}
