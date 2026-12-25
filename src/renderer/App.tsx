import React, { useCallback, useEffect, useState } from 'react'
import { AgentBrowserLayer } from './components/agent-browser/AgentBrowserLayer'
import { CloudWebPool } from './components/cloud/CloudWebPool'
import { EditorWorkspace } from './components/editor/EditorWorkspace'
import { ProjectTabs } from './components/layout/ProjectTabs'
import { RightActivityBar } from './components/layout/RightActivityBar'
import { SessionSidebar } from './components/layout/SessionSidebar'
import { SessionWorkspace } from './components/layout/SessionWorkspace'
import { LoadingScreen } from './components/LoadingScreen'
import { NotesPanel } from './components/notes/NotesPanel'
import { PRDeskBar } from './components/prdesk/PRDeskBar'
import { SandboxPanel } from './components/sandboxer/SandboxPanel'
import { SettingsPage } from './components/settings/SettingsPage'
import { ResizeHandle, ToastContainer } from './components/ui'
import { UsageLimitToast } from './components/usage/UsageLimitToast'
import { UsagePanel } from './components/usage/UsagePanel'
import { useButtonShortcuts } from './hooks/useButtonShortcuts'
import { useNotificationBootstrap } from './hooks/useNotificationBootstrap'
import { useNotionBootstrap } from './hooks/useNotionBootstrap'
import { useResizable } from './hooks/useResizable'
import { useSchedulerBootstrap } from './hooks/useSchedulerBootstrap'
import { useSettingsShortcut } from './hooks/useSettingsShortcut'
import { useWindowSync } from './hooks/useWindowSync'
import { useCloudAgentsBootstrap } from './lib/cloudAgents'
import { useCloudCreateBootstrap } from './lib/cloudCreate'
import { useCloudVoiceBootstrap } from './lib/cloudVoice'
import { useSessionDispatchBootstrap } from './lib/sessionDispatch'
import { useButtonStore } from './stores/buttonStore'
import { useEditorStore } from './stores/editorStore'
import { usePRDeskStore } from './stores/prDeskStore'
import { useProjectStore } from './stores/projectStore'
import { useReviewLoopStore } from './stores/reviewLoopStore'
import { useSettingsStore } from './stores/settingsStore'
import { useUsageStore } from './stores/usageStore'

const RIGHT_PANELS = { notes: NotesPanel, usage: UsagePanel, sandbox: SandboxPanel }
type RightPanelId = keyof typeof RIGHT_PANELS

/** How long LoadingScreen takes to fade once hidden. */
const LOADER_FADE_MS = 520

export default function App() {
  const editorMode = useEditorStore((s) => s.editorMode)
  const settingsOpen = useSettingsStore((s) => s.isOpen)
  const prDeskOpen = usePRDeskStore((s) => s.open)

  useButtonShortcuts()
  useSettingsShortcut()
  useSchedulerBootstrap()
  useNotionBootstrap()
  useCloudCreateBootstrap()
  useCloudVoiceBootstrap()
  useCloudAgentsBootstrap()
  useSessionDispatchBootstrap()
  useWindowSync()
  useNotificationBootstrap()

  const sidebar = useResizable({ direction: 'horizontal', initialSize: 224, minSize: 140, maxSize: 400 })
  const rightPanel = useResizable({ direction: 'horizontal', initialSize: 300, minSize: 200, maxSize: 600, inverted: true })
  const [openPanel, setOpenPanel] = useState<RightPanelId | null>(null)
  const [loading, setLoading] = useState(true)
  const [showLoader, setShowLoader] = useState(true)

  const togglePanel = useCallback((panel: string) => {
    // An old custom button may name a panel that no longer exists.
    if (!Object.hasOwn(RIGHT_PANELS, panel)) return
    setOpenPanel((open) => (open === panel ? null : (panel as RightPanelId)))
  }, [])

  // Custom buttons open panels with this event.
  useEffect(() => {
    const onToggle = (e: Event) => togglePanel((e as CustomEvent<{ panel: string }>).detail.panel)
    window.addEventListener('app:toggle-panel', onToggle)
    return () => window.removeEventListener('app:toggle-panel', onToggle)
  }, [togglePanel])

  useEffect(() => {
    const { loadProjects, loadAccounts } = useProjectStore.getState()
    const { loadButtons, loadGroups } = useButtonStore.getState()
    const { loadSettings } = useReviewLoopStore.getState()
    void Promise.all([loadProjects(), loadAccounts(), loadButtons(), loadGroups(), loadSettings()]).finally(() => {
      setLoading(false)
      setTimeout(() => setShowLoader(false), LOADER_FADE_MS)
    })
  }, [])

  useEffect(() => {
    const offReviewLoop = window.api.reviewLoop.onStateUpdate((s) => useReviewLoopStore.getState().applyState(s))
    const offUsage = window.api.usage.onSessionUpdate((u) => useUsageStore.getState().updateSessionUsage(u))
    return () => {
      offReviewLoop()
      offUsage()
    }
  }, [])

  const RightPanel = openPanel && RIGHT_PANELS[openPanel]

  return (
    <div className="flex h-full flex-col">
      {showLoader && <LoadingScreen visible={loading} />}
      {settingsOpen && <SettingsPage />}

      {/* Hidden, not unmounted, under Settings: agents and terminals live in here. */}
      <div className={settingsOpen ? 'hidden' : 'contents'}>
        <ProjectTabs />

        {/* When the window is narrow the panels give way before the workspace does. */}
        <div className="flex min-h-0 flex-1">
          <div className="h-full min-w-35 shrink" style={{ width: sidebar.size }}>
            <SessionSidebar />
          </div>
          <ResizeHandle direction="horizontal" onMouseDown={sidebar.onMouseDown} />

          <main className="flex min-w-80 flex-1">{editorMode ? <EditorWorkspace /> : <SessionWorkspace />}</main>

          {RightPanel ? (
            <>
              <ResizeHandle direction="horizontal" onMouseDown={rightPanel.onMouseDown} />
              <div className="flex min-w-50 shrink flex-col bg-bg-secondary" style={{ width: rightPanel.size }}>
                <RightPanel onClose={() => setOpenPanel(null)} />
              </div>
            </>
          ) : null}

          <RightActivityBar activePanel={openPanel} onToggle={togglePanel} />
        </div>

        {prDeskOpen && <PRDeskBar />}
      </div>

      {/* Embedded pages. Never unmounted, so they never reload. */}
      <CloudWebPool />
      <AgentBrowserLayer />
      <UsageLimitToast />
      <ToastContainer />
    </div>
  )
}
