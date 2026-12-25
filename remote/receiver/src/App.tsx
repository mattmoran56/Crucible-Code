import { useEffect, useState } from 'react'
import {
  Banner,
  Button,
  ConfirmDialog,
  DropdownMenu,
  EmptyState,
  IconButton,
  Spinner,
  ToastContainer,
} from '@renderer/components/ui'
import { AgentIcon, BellIcon, FolderIcon, MoreIcon, UnlinkIcon } from '@renderer/components/ui/icons'
import { useToastStore } from '@renderer/stores/toastStore'
import { clearStoredHandle, getCloudToken, getStoredHandle, getStoredTicket } from './api/cloud'
import {
  initRemoteNotifications,
  requestNotificationPermission,
  useNotificationPermission,
} from './api/notifications'
import { consumePairPayload, defaultDeviceLabel } from './api/pairPayload'
import { clearContextStatus, initSessionStatus } from './api/sessionStatus'
import { api, pair, pairCloud, wsClient } from './api/wsClient'
import { HamburgerButton, MobileNav } from './components/MobileNav'
import { ProjectTabs } from './components/ProjectTabs'
import { SessionSidebar } from './components/SessionSidebar'
import { SessionWorkspace } from './components/SessionWorkspace'
import { SettingsPanel } from './components/SettingsPanel'
import { useDrawerSwipe } from './hooks/useDrawerSwipe'
import { PairingPage } from './pages/PairingPage'
import { buildHash, parseHash, type Route } from './route'
import type { Project, Session } from './types'

/** The relay's own id for this phone's desktop, once paired. */
const pairedHandle = () => (getStoredTicket() ? getStoredHandle() : null)

export function App() {
  const [mode, setMode] = useState<'lan' | 'cloud' | null>(null)
  const [token, setToken] = useState(wsClient.getToken())
  const [cloudHandle, setCloudHandle] = useState(pairedHandle)
  const [autoPairError, setAutoPairError] = useState<string | null>(null)
  const [connected, setConnected] = useState(false)
  const [route, setRoute] = useState<Route>(parseHash)
  const [projects, setProjects] = useState<Project[] | null>(null)
  const [sessionsByProject, setSessionsByProject] = useState<Record<string, Session[]>>({})
  const [navOpen, setNavOpen] = useState(false)

  useDrawerSwipe(navOpen, setNavOpen)

  useEffect(() => {
    initRemoteNotifications()
    initSessionStatus()
    const payload = consumePairPayload()
    void wsClient.detectMode().then(async (detected) => {
      setMode(detected)
      if (!payload) return
      try {
        if (detected === 'lan') {
          await pair(payload.secret, defaultDeviceLabel())
          setToken(wsClient.getToken())
        } else if (payload.handle) {
          await pairCloud(payload.handle.trim().toLowerCase(), payload.secret)
          setCloudHandle(getStoredHandle())
        } else {
          setAutoPairError('That code is for the same Wi-Fi only. Turn on "Through the relay" on your desktop.')
        }
      } catch (e) {
        setAutoPairError(e instanceof Error ? e.message : String(e))
      }
    })
  }, [])

  useEffect(() => {
    if (mode === null) return
    const paired = mode === 'lan' ? token : cloudHandle && getStoredTicket() && getCloudToken()
    if (paired) wsClient.connect()
    return wsClient.onConnectionChange(setConnected)
  }, [mode, token, cloudHandle])

  useEffect(() => {
    const onHash = () => setRoute(parseHash())
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  const navigate = (next: Route) => {
    // As on the desktop, opening a session clears its status.
    if (next.name === 'session') clearContextStatus(next.sessionId)
    location.hash = buildHash(next)
  }

  useEffect(() => {
    if (!connected) return
    api.projects
      .list()
      .then((result) => {
        const list = result as Project[]
        setProjects(list)
        if (parseHash().name === 'home' && list.length > 0) {
          navigate({ name: 'project', projectId: list[0].id, view: 'sessions' })
        }
      })
      .catch(() => {})
  }, [connected])

  const projectId = route.name === 'home' ? null : route.projectId

  useEffect(() => {
    if (!projectId) return
    api.sessions
      .list(projectId)
      .then((list) => setSessionsByProject((was) => ({ ...was, [projectId]: list as Session[] })))
      .catch(() => {})
  }, [projectId, connected])

  if (mode === null) {
    return (
      <div className="flex h-full items-center justify-center bg-bg text-text-muted">
        <Spinner size={20} label="Connecting" />
      </div>
    )
  }
  if (mode === 'lan' && !token) {
    return <PairingPage mode="lan" initialError={autoPairError} onPaired={() => setToken(wsClient.getToken())} />
  }
  if (mode === 'cloud' && !connected && (!cloudHandle || !getStoredTicket())) {
    return (
      <PairingPage mode="cloud" initialError={autoPairError} onPaired={() => setCloudHandle(getStoredHandle())} />
    )
  }

  const unpair = () => {
    if (mode === 'lan') {
      wsClient.clearToken()
      setToken(null)
    } else {
      clearStoredHandle()
      setCloudHandle(null)
    }
    wsClient.disconnect()
  }

  const sessions = projectId ? (sessionsByProject[projectId] ?? null) : null
  const activeSessionId = route.name === 'session' ? route.sessionId : null
  const activeSession = sessions?.find((s) => s.id === activeSessionId)
  const settingsOpen = route.name === 'project' && route.view === 'settings'
  const projectName = projects?.find((p) => p.id === projectId)?.name

  const openProject = (id: string) => navigate({ name: 'project', projectId: id, view: 'sessions' })
  const nav = {
    sessions,
    activeSessionId,
    settingsOpen,
    onSelectSession: (sessionId: string) => {
      if (projectId) navigate({ name: 'session', projectId, sessionId })
      setNavOpen(false)
    },
    onOpenSettings: () => {
      if (projectId) navigate({ name: 'project', projectId, view: 'settings' })
      setNavOpen(false)
    },
  }

  return (
    <div className="flex h-full flex-col bg-bg text-sm text-text">
      <header className="safe-top shrink-0 border-b border-border bg-bg-secondary">
        <div className="flex h-12 items-center gap-2 px-1.5 md:h-10 md:pl-3">
          <HamburgerButton onClick={() => setNavOpen(true)} />
          <img src="/icon.png" alt="" className="hidden size-5 rounded-sm md:block" />
          <span className="hidden font-semibold md:block">Crucible Code</span>
          {/* The tabs and sidebar say where you are on a wide screen. */}
          <div className="min-w-0 flex-1 md:invisible">
            <div className="truncate font-semibold">
              {settingsOpen ? 'Settings' : (activeSession?.name ?? projectName ?? 'Crucible Code')}
            </div>
            {settingsOpen || activeSession ? (
              <div className="truncate text-xs text-text-muted">{projectName}</div>
            ) : null}
          </div>
          <DeviceMenu onUnpair={unpair} />
        </div>
      </header>

      {projects?.length ? (
        <div className="hidden shrink-0 border-b border-border bg-bg-secondary md:block">
          <ProjectTabs projects={projects} activeProjectId={projectId} onSelect={openProject} />
        </div>
      ) : null}

      {!connected ? (
        <Banner edge tone="warning" role="status">
          Not connected. Trying your desktop again; check that it is awake and Crucible is open.
        </Banner>
      ) : null}

      <MobileNav
        {...nav}
        open={navOpen}
        onClose={() => setNavOpen(false)}
        projects={projects ?? []}
        activeProjectId={projectId}
        onSelectProject={openProject}
      />

      <div className="flex min-h-0 flex-1">
        {projectId ? (
          <>
            <div className="hidden md:flex">
              <SessionSidebar {...nav} />
            </div>
            <main className="min-w-0 flex-1">
              {settingsOpen ? (
                <SettingsPanel projectId={projectId} />
              ) : activeSession ? (
                <SessionWorkspace key={activeSession.id} session={activeSession} />
              ) : sessions?.length === 0 ? (
                <EmptyState
                  icon={AgentIcon}
                  title="No sessions"
                  description="Start one on your desktop and it shows up here."
                />
              ) : (
                <EmptyState
                  icon={AgentIcon}
                  title="Pick a session"
                  description="See what its agent is doing, and answer it from here."
                  action={
                    <Button className="md:hidden" onClick={() => setNavOpen(true)}>
                      Show sessions
                    </Button>
                  }
                />
              )}
            </main>
          </>
        ) : projects ? (
          <EmptyState icon={FolderIcon} title="No projects" description="Open one in Crucible on your desktop." />
        ) : (
          <div className="flex flex-1 items-center justify-center text-text-muted">
            <Spinner size={20} label="Loading projects" />
          </div>
        )}
      </div>
      <ToastContainer />
    </div>
  )
}

function DeviceMenu({ onUnpair }: { onUnpair: () => void }) {
  const permission = useNotificationPermission()
  const addToast = useToastStore((s) => s.addToast)
  const [confirming, setConfirming] = useState(false)

  const enableNotifications = async () => {
    if ((await requestNotificationPermission()) === 'denied') {
      addToast(
        'error',
        'Your browser is blocking notifications. Allow them in its site settings; on an iPhone, first add this page to your Home Screen.'
      )
    }
  }

  return (
    <>
      <DropdownMenu
        items={[
          ...(permission === 'granted'
            ? []
            : [{ label: 'Turn on notifications', icon: BellIcon, onClick: () => void enableNotifications() }]),
          {
            label: 'Unpair this device',
            icon: UnlinkIcon,
            variant: 'danger' as const,
            onClick: () => setConfirming(true),
          },
        ]}
      >
        <IconButton size="md" label="This device">
          <MoreIcon size={16} />
        </IconButton>
      </DropdownMenu>
      <ConfirmDialog
        open={confirming}
        onClose={() => setConfirming(false)}
        action="Unpair this device"
        onConfirm={onUnpair}
      >
        You'll need a new code from your desktop to connect again.
      </ConfirmDialog>
    </>
  )
}
