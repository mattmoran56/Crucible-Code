import React, { useEffect, useMemo, useRef } from 'react'
import { createPortal } from 'react-dom'
import { DynamicTerminalPanel } from '../terminal/DynamicTerminalPanel'
import { VisualAgentPanel } from '../visual-agent/VisualAgentPanel'
import { useVisualAgentStore } from '../../stores/visualAgentStore'
import { projectConfigDir, visualAgentId, type VisualAgentTabKey } from '../../lib/visualAgents'
import { DEFAULT_VISUAL_AGENT_MODEL, type VisualAgentStartOptions } from '../../../shared/visual-agent'
import { GitPanelView } from '../git/GitPanelView'
import { WorkspaceColumns } from '../layout/WorkspaceColumns'
import { useTabPanels } from '../layout/useTabPanels'
import { EmptyState } from '../ui'
import { CodeIcon } from '../ui/icons'
import { useProjectStore } from '../../stores/projectStore'
import { useTerminalStore } from '../../stores/terminalStore'
import { useEditorStore } from '../../stores/editorStore'
import { useNotificationStore } from '../../stores/notificationStore'
import { isAgentTab, useWorkspaceLayoutStore, type WorkspaceTab } from '../../stores/workspaceLayoutStore'
import { EditorPanel } from './EditorPanel'

const CORE_TABS: readonly WorkspaceTab[] = ['code', 'git']

/**
 * Editor layout/terminal state is scoped per project so that switching
 * projects restores each project's own tabs, splits, agents and terminals
 * instead of sharing a single global "code-editor" context.
 */
export function editorContextIdFor(projectId: string | null | undefined): string {
  return projectId ? `code-editor:${projectId}` : 'code-editor'
}

function editorSessionIdFor(projectId: string | null | undefined): string {
  return projectId ? `__code-editor__:${projectId}` : '__code-editor__'
}

export function EditorWorkspace() {
  const { projects, activeProjectId, claudeAccounts } = useProjectStore()
  const activeProject = projects.find((p) => p.id === activeProjectId)
  const repoPath = activeProject?.repoPath ?? ''

  const { columns, resetLayout, saveLayout, addDynamicTab, removeDynamicTab } = useWorkspaceLayoutStore()
  const { killDynamicTerminalAll } = useTerminalStore()
  const { loadBranch } = useEditorStore()
  // Subscribe so the tab bar re-renders when an agent's status changes.
  const { getTabStatus, clearTabStatus } = useNotificationStore()

  const editorContextId = editorContextIdFor(activeProjectId)
  const editorSessionId = editorSessionIdFor(activeProjectId)

  // Register the Code editor as a notification "context" so hooks fired from
  // any agent terminal in this Code workspace are attributed to it (rather than
  // dropped because the cwd doesn't match a session).
  useEffect(() => {
    if (!activeProject || !activeProjectId) return
    window.api.notification.registerSession(
      editorContextId,
      activeProject.name,
      activeProjectId,
      activeProject.repoPath,
      'code'
    )
  }, [activeProjectId, activeProject?.name, activeProject?.repoPath, editorContextId])

  // Each project keeps its own layout: put the last one's away, bring this one's back.
  const prevContextRef = useRef<string | null>(null)
  const layoutReady = prevContextRef.current === editorContextId
  useEffect(() => {
    if (prevContextRef.current && prevContextRef.current !== editorContextId) {
      saveLayout(prevContextRef.current)
    }
    resetLayout(['code', 'git'], 'code', editorContextId)
    prevContextRef.current = editorContextId
  }, [editorContextId, resetLayout, saveLayout])

  useEffect(() => {
    return () => {
      if (prevContextRef.current) {
        saveLayout(prevContextRef.current)
      }
    }
  }, [saveLayout])

  useEffect(() => {
    if (repoPath) {
      loadBranch(repoPath)
    }
  }, [repoPath, loadBranch])

  useEffect(() => {
    if (columns.length > 0) {
      saveLayout(editorContextId)
    }
  }, [columns, editorContextId, saveLayout])

  const closeDynamicTab = (tab: WorkspaceTab) => {
    if (isAgentTab(tab)) void useVisualAgentStore.getState().release(visualAgentId(editorContextId, tab))
    else killDynamicTerminalAll(tab)
    removeDynamicTab(tab)
  }

  const container = useRef<HTMLDivElement>(null)
  const { panelFor, dynamicTabs } = useTabPanels(columns, container, CORE_TABS)
  const isVisible = (tab: WorkspaceTab) => columns.some((c) => c.activeTab === tab)

  if (!repoPath) {
    return (
      <EmptyState icon={CodeIcon} title="No project selected" description="Pick a project above to browse its files." />
    )
  }

  return (
    <>
      <WorkspaceColumns
        containerRef={container}
        onAddDynamicTab={addDynamicTab}
        onCloseDynamicTab={closeDynamicTab}
        tabStatus={(tab) => {
          const status = getTabStatus(editorContextId, tab)
          return status === 'attention' || status === 'completed' ? status : undefined
        }}
        onTabStatusClear={(tab) => clearTabStatus(editorContextId, tab)}
      />
      {createPortal(<EditorPanel repoPath={repoPath} />, panelFor('code'))}
      {createPortal(<GitPanelView repoPath={repoPath} visible={isVisible('git')} />, panelFor('git'))}
      {dynamicTabs.map((tab) => {
        if (isAgentTab(tab)) {
          // Not for a tab left over from the last context: mounting starts the agent.
          if (!layoutReady) return null
          return createPortal(
            <EditorVisualAgent
              key={`${editorContextId}:${tab}`}
              contextId={editorContextId}
              tabKey={tab}
              repoPath={repoPath}
              claudeConfigDir={projectConfigDir(activeProject!, claudeAccounts)}
              visible={isVisible(tab)}
            />,
            panelFor(tab)
          )
        }
        return createPortal(
          <DynamicTerminalPanel
            key={tab}
            tabId={tab}
            visible={isVisible(tab)}
            ready={layoutReady}
            overrideCwd={repoPath}
            overrideSessionId={editorSessionId}
            overrideContextId={editorContextId}
          />,
          panelFor(tab)
        )
      })}
    </>
  )
}

/**
 * An agent tab in the Code workspace: a visual agent running in the repo root.
 * Its status is reported against the Code editor's notification context.
 */
function EditorVisualAgent({
  contextId,
  tabKey,
  repoPath,
  claudeConfigDir,
  visible,
}: {
  contextId: string
  tabKey: VisualAgentTabKey
  repoPath: string
  claudeConfigDir: string | null
  visible: boolean
}) {
  const agentId = visualAgentId(contextId, tabKey)
  // The panel only honours its first start options.
  const startOptions = useMemo<VisualAgentStartOptions>(
    () => ({
      agentId,
      sessionId: contextId,
      cwd: repoPath,
      repoPath,
      model: DEFAULT_VISUAL_AGENT_MODEL,
      resumeClaudeSessionId: null,
      claudeConfigDir,
      initialPrompt: null,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [agentId]
  )
  return <VisualAgentPanel agentId={agentId} startOptions={startOptions} visible={visible} />
}
