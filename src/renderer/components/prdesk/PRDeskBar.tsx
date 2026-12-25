import React, { useCallback, useEffect, useMemo } from 'react'
import { deskToPullRequest, involvesMe, type DeskPR } from '../../../shared/prDesk'
import { deskProject, usePRDeskStore } from '../../stores/prDeskStore'
import { usePRStore } from '../../stores/prStore'
import { useEditorStore } from '../../stores/editorStore'
import { useNotificationStore } from '../../stores/notificationStore'
import { useProjectStore } from '../../stores/projectStore'
import { useSessionStore } from '../../stores/sessionStore'
import { useToastStore } from '../../stores/toastStore'
import { useResizable } from '../../hooks/useResizable'
import { cn } from '../../lib/cn'
import { EmptyState, IconButton, PanelHeader, ResizeHandle, Spinner, ToggleGroup } from '../ui'
import { ChevronDownIcon, ErrorIcon, PanelLeftIcon, RefreshIcon } from '../ui/icons'
import { PRDeskBoard } from './PRDeskBoard'

const DESK_POLL_INTERVAL = 60_000
const MIN_HEIGHT = 96
/** Kept for the rest of the window when the bar is dragged up. */
const MIN_ABOVE = 160

const prContext = (number: number) => `__pr__:${number}`

/**
 * The full-width PR bar along the bottom of the window: every open PR in its
 * stage, with its Notion ticket when the project has the integration set up.
 */
export function PRDeskBar() {
  const project = useProjectStore((s) => s.projects.find((p) => p.id === s.activeProjectId))
  const currentUser = usePRStore((s) => s.currentUser)
  const loadCurrentUser = usePRStore((s) => s.loadCurrentUser)
  const markSeen = usePRStore((s) => s.markSeen)
  const activePRNumber = useSessionStore((s) => s.activePRNumber)
  const openPR = useSessionStore((s) => s.openPR)
  const editorMode = useEditorStore((s) => s.editorMode)
  const setEditorMode = useEditorStore((s) => s.setEditorMode)
  const getContextStatus = useNotificationStore((s) => s.getContextStatus)
  const clearContextStatuses = useNotificationStore((s) => s.clearContextStatuses)
  // Subscribed for its changes: getContextStatus reads it.
  useNotificationStore((s) => s.contextStatuses)

  const { collapsed, view, scope, height, setUI, load, loadParked, toggleParked } = usePRDeskStore()
  const data = usePRDeskStore((s) => deskProject(s, project?.id))

  const resize = useResizable({
    direction: 'vertical',
    initialSize: height,
    minSize: MIN_HEIGHT,
    maxSize: Math.max(200, window.innerHeight - MIN_ABOVE),
    inverted: true,
  })
  useEffect(() => {
    if (resize.size !== height) setUI({ height: resize.size })
  }, [resize.size])

  const projectId = project?.id
  const repoPath = project?.repoPath
  const refresh = useCallback(() => {
    if (projectId && repoPath) void load(projectId, repoPath)
  }, [projectId, repoPath, load])

  useEffect(() => {
    if (!projectId || !repoPath) return
    refresh()
    void loadParked(projectId)
    void loadCurrentUser(repoPath)
    const id = setInterval(() => {
      if (!document.hidden) refresh()
    }, DESK_POLL_INTERVAL)
    return () => clearInterval(id)
  }, [projectId, repoPath, refresh, loadParked, loadCurrentUser])

  const handleOpen = async (pr: DeskPR) => {
    if (!project) return
    setEditorMode(false)
    markSeen(project.id, pr.number)
    clearContextStatuses(prContext(pr.number))
    const known = usePRStore.getState().pullRequests.find((p) => p.number === pr.number)
    await openPR(project.repoPath, known ?? deskToPullRequest(pr))
  }

  const handleOpenExternal = (url: string) => {
    window.api.prDesk.openExternal(url).catch((err: unknown) => {
      useToastStore.getState().addToast('error', err instanceof Error ? err.message : String(err))
    })
  }

  const mineCount = useMemo(
    () => data.prs.filter((p) => involvesMe(p, currentUser)).length,
    [data.prs, currentUser]
  )

  if (!project) return null

  // With PRs on screen a failure means they may be out of date; without, it is the whole story.
  const stale = data.error && data.prs.length > 0

  return (
    <div
      className="flex shrink-0 flex-col bg-bg-secondary"
      style={collapsed ? undefined : { height: resize.size }}
      data-testid="pr-desk-bar"
    >
      {collapsed ? <div className="h-px shrink-0 bg-border" /> : <ResizeHandle direction="vertical" onMouseDown={resize.onMouseDown} />}

      <PanelHeader
        title="Pull requests"
        className={collapsed ? 'border-b-0' : undefined}
        leading={
          <IconButton
            label={collapsed ? 'Expand the pull request bar' : 'Collapse the pull request bar'}
            tooltipSide="top"
            aria-expanded={!collapsed}
            className="-ml-1.5"
            onClick={() => setUI({ collapsed: !collapsed })}
          >
            <ChevronDownIcon size={12} className={cn('transition-transform', collapsed && '-rotate-90')} />
          </IconButton>
        }
        meta={
          stale ? (
            <span className="text-danger" title={data.error ?? undefined}>
              Couldn’t refresh
            </span>
          ) : data.notionError ? (
            <span className="text-warning" title={data.notionError}>
              Some Notion tickets didn’t load
            </span>
          ) : data.hasLoaded && !data.error ? (
            `${data.prs.length} open · ${mineCount} mine`
          ) : null
        }
        actions={
          <>
            {collapsed ? null : (
              <span className="mr-1 flex gap-2">
                <ToggleGroup
                  label="Whose"
                  options={[
                    { value: 'mine', label: 'Mine' },
                    { value: 'all', label: 'All' },
                  ]}
                  value={scope}
                  onChange={(v) => setUI({ scope: v })}
                />
                <ToggleGroup
                  label="Detail"
                  options={[
                    { value: 'compact', label: 'Compact' },
                    { value: 'expanded', label: 'Expanded' },
                  ]}
                  value={view}
                  onChange={(v) => setUI({ view: v })}
                />
              </span>
            )}
            <IconButton label="Refresh pull requests" loading={data.loading} onClick={refresh} tooltipSide="top">
              <RefreshIcon />
            </IconButton>
            <IconButton
              label="Move pull requests back to the sidebar"
              onClick={() => setUI({ open: false })}
              tooltipSide="top"
            >
              <PanelLeftIcon />
            </IconButton>
          </>
        }
      />

      {collapsed ? null : !data.hasLoaded ? (
        <div className="flex flex-1 items-center justify-center text-text-muted">
          <Spinner label="Loading pull requests" />
        </div>
      ) : data.error && !stale ? (
        <EmptyState compact className="flex-1" icon={ErrorIcon} title="Couldn’t load pull requests" description={data.error} />
      ) : (
        <PRDeskBoard
          prs={data.prs}
          tickets={data.tickets}
          projects={data.projects}
          parked={data.parked}
          me={currentUser}
          view={view}
          scope={scope}
          activePRNumber={editorMode ? null : activePRNumber}
          attention={(n) => getContextStatus(prContext(n)) === 'attention'}
          onOpen={(pr) => void handleOpen(pr)}
          onOpenExternal={handleOpenExternal}
          onTogglePark={(n) => toggleParked(project.id, n)}
        />
      )}
    </div>
  )
}
