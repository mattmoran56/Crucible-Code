import { dialog, BrowserWindow } from 'electron'
import { handle } from './handle'
import { readFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { homedir } from 'node:os'
import * as pty from 'node-pty'
import Store from 'electron-store'
import { IPC } from '../../shared/constants'
import type { Project, Session, ClaudeAccount } from '../../shared/types'
import { getStorePath } from '../store-path'
import { scrubInheritedClaudeSession } from '../services/claude-env'
import { suggestSessionName } from '../services/session-namer.service'
import {
  browserWindowFor,
  notifyOtherWindows,
  projectAdded,
  projectRemoved,
} from '../services/window-manager.service'

// Auth terminal instances (lightweight, separate from session terminals)
const authTerminals = new Map<string, pty.IPty>()

const store = new Store<{
  projects: Project[]
  sessions: Record<string, Session[]>
  accounts: ClaudeAccount[]
  sessionContexts: Record<string, Record<string, unknown>>
}>({
  cwd: getStorePath(),
  defaults: {
    projects: [],
    sessions: {},
    accounts: [],
    sessionContexts: {},
  },
})

function resolveConfigDir(configDir: string): string {
  if (configDir.startsWith('~/')) {
    return join(homedir(), configDir.slice(2))
  }
  return configDir
}

/**
 * Ids of every project shown as a tab (the window manager opens each in some
 * window). Hidden projects are left out, so no window shows them.
 */
export function listProjectIds(): string[] {
  return store.get('projects', []).filter((p) => !p.hidden).map((p) => p.id)
}

export function registerProjectHandlers(window: BrowserWindow) {
  handle(IPC.PROJECT_LIST, async () => {
    return store.get('projects', [])
  })

  // Project list changes are pushed to the other windows so their tab strips
  // and project settings stay current.
  handle(IPC.PROJECT_ADD, async (e, project: Project) => {
    const projects = store.get('projects', [])
    projects.push(project)
    store.set('projects', projects)
    projectAdded(e?.sender, project.id)
    notifyOtherWindows(e?.sender, IPC.WINDOW_PROJECTS_CHANGED)
    return projects
  })

  handle(IPC.PROJECT_REMOVE, async (e, projectId: string) => {
    const projects = store.get('projects', []).filter((p) => p.id !== projectId)
    store.set('projects', projects)
    projectRemoved(projectId)
    notifyOtherWindows(e?.sender, IPC.WINDOW_PROJECTS_CHANGED)
    return projects
  })

  handle(IPC.PROJECT_REORDER, async (e, projectIds: string[]) => {
    const projects = store.get('projects', [])
    const reordered = projectIds.map((id) => projects.find((p) => p.id === id)!).filter(Boolean)
    store.set('projects', reordered)
    notifyOtherWindows(e?.sender, IPC.WINDOW_PROJECTS_CHANGED)
    return reordered
  })

  handle(IPC.PROJECT_SELECT_FOLDER, async (e) => {
    // Parent the dialog to the window that asked (there may be several).
    const parent = browserWindowFor(e?.sender)
    const options: Electron.OpenDialogOptions = {
      properties: ['openDirectory'],
      title: 'Select a Git repository folder',
    }
    const result = parent ? await dialog.showOpenDialog(parent, options) : await dialog.showOpenDialog(options)
    if (result.canceled || result.filePaths.length === 0) return null
    return result.filePaths[0]
  })

  handle(IPC.PROJECT_UPDATE, async (e, project: Project) => {
    const projects = store.get('projects', [])
    const index = projects.findIndex((p) => p.id === project.id)
    if (index >= 0) {
      const wasHidden = !!projects[index].hidden
      projects[index] = project
      store.set('projects', projects)
      // Hiding closes the project's tab in every window; unhiding opens it in
      // the window that asked.
      if (!wasHidden && project.hidden) projectRemoved(project.id)
      else if (wasHidden && !project.hidden) projectAdded(e?.sender, project.id)
      notifyOtherWindows(e?.sender, IPC.WINDOW_PROJECTS_CHANGED)
    }
    return projects
  })

  // Accounts
  handle(IPC.ACCOUNT_LIST, async () => {
    return store.get('accounts', [])
  })

  handle(IPC.ACCOUNT_SAVE, async (_e, accounts: ClaudeAccount[]) => {
    store.set('accounts', accounts)
  })

  handle(IPC.ACCOUNT_AUTH_STATUS, async (_e, configDir: string) => {
    try {
      const resolved = resolveConfigDir(configDir)
      const settingsPath = join(resolved, 'settings.json')
      if (!existsSync(settingsPath)) return { email: null, orgName: null }
      const raw = readFileSync(settingsPath, 'utf-8')
      const data = JSON.parse(raw)
      return {
        email: data.email ?? null,
        orgName: data.orgName ?? null,
      }
    } catch {
      return { email: null, orgName: null }
    }
  })

  // Auth terminal — spawn a pty running `claude auth login` with CLAUDE_CONFIG_DIR
  handle(IPC.ACCOUNT_AUTH_SPAWN, async (_e, authId: string, configDir: string) => {
    // Kill any existing auth terminal with this ID
    const existing = authTerminals.get(authId)
    if (existing) {
      existing.kill()
      authTerminals.delete(authId)
    }

    const resolved = resolveConfigDir(configDir)
    const shell = process.env.SHELL || '/bin/zsh'
    const ptyProcess = pty.spawn(shell, ['-l', '-c', 'claude auth login'], {
      name: 'xterm-256color',
      cols: 80,
      rows: 16,
      cwd: homedir(),
      env: {
        ...scrubInheritedClaudeSession({ ...process.env }),
        CLAUDE_CONFIG_DIR: resolved,
      } as Record<string, string>,
    })

    authTerminals.set(authId, ptyProcess)

    ptyProcess.onData((data) => {
      window.webContents.send('account:auth-data', authId, data)
    })

    ptyProcess.onExit(({ exitCode }) => {
      authTerminals.delete(authId)
      window.webContents.send('account:auth-exit', authId, exitCode)
    })

    return authId
  })

  handle(IPC.ACCOUNT_AUTH_KILL, async (_e, authId: string) => {
    const p = authTerminals.get(authId)
    if (p) {
      p.kill()
      authTerminals.delete(authId)
    }
  })

  handle(IPC.SESSION_LIST, async (_e, projectId: string) => {
    const sessions = store.get('sessions', {})
    const list: Session[] = (sessions[projectId] || []).map((s) => ({ ...s }))

    // Backfill createdAt for any legacy sessions missing it
    let needsSave = false
    for (let i = 0; i < list.length; i++) {
      if (!list[i].createdAt) {
        // Use a base epoch with index offset so backfilled sessions get unique, stable timestamps
        list[i].createdAt = new Date(1000 + i).toISOString()
        needsSave = true
      }
    }
    if (needsSave) {
      store.set(`sessions.${projectId}`, list)
    }

    return list
  })

  handle(IPC.SESSION_SAVE, async (e, projectId: string, sessionList: Session[]) => {
    store.set(`sessions.${projectId}`, sessionList)
    // Another window showing this project reloads its session list, so a
    // session made here appears there (and its next save doesn't drop it).
    notifyOtherWindows(e?.sender, IPC.WINDOW_SESSIONS_CHANGED, projectId)
  })

  // Last-active times only, merged into what is on disk: saving the renderer's
  // whole list for these could undo a change it hasn't seen or finished.
  handle(IPC.SESSION_TOUCH, async (_e, projectId: string, times: Record<string, string>) => {
    const list = store.get('sessions', {})[projectId]
    if (!list) return
    store.set(
      `sessions.${projectId}`,
      list.map((s) => (times[s.id] > (s.lastActiveAt ?? '') ? { ...s, lastActiveAt: times[s.id] } : s))
    )
  })

  // Session context persistence (crash-safe alternative to localStorage)
  handle(IPC.SESSION_CONTEXT_SAVE, async (_e, projectId: string, context: Record<string, unknown>) => {
    store.set(`sessionContexts.${projectId}`, context)
  })

  handle(IPC.SESSION_CONTEXT_GET, async (_e, projectId: string) => {
    return store.get(`sessionContexts.${projectId}` as any, null)
  })

  handle(IPC.SESSION_SUGGEST_NAME, async (_e, firstMessage: string, configDir?: string | null) =>
    suggestSessionName(firstMessage, configDir)
  )
}
