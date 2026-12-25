import React, { useMemo } from 'react'
import type { Project, PullRequest } from '../../../shared/types'
import { useEditorStore } from '../../stores/editorStore'
import { useNotificationStore } from '../../stores/notificationStore'
import { usePRDeskStore } from '../../stores/prDeskStore'
import { usePRListDisplayStore } from '../../stores/prListDisplayStore'
import { usePRStore } from '../../stores/prStore'
import { DEFAULT_PR_VIEW, isDefaultView, usePRViewStore } from '../../stores/prViewStore'
import { useSessionStore } from '../../stores/sessionStore'
import { visiblePullRequests } from '../../lib/visiblePullRequests'
import { PRCard } from '../pullrequests/PRCard'
import { PRSortFilterMenu } from '../pullrequests/PRSortFilterMenu'
import { Button, DropdownMenu, EmptyState, IconButton, SidebarSection, Spinner } from '../ui'
import { MoreIcon, PanelBottomIcon, RefreshIcon } from '../ui/icons'

interface Props {
  project: Project
  collapsed: boolean
  onToggle: () => void
  refreshing: boolean
  onRefresh: () => void
}

/** The Pull requests section of the sidebar. The same list also has a full-width home: PRDeskBar. */
export function SidebarPullRequests({ project, collapsed, onToggle, refreshing, onRefresh }: Props) {
  const { repoPath } = project
  const { pullRequests, seenPRs, loading, currentUser, markSeen } = usePRStore()
  const view = usePRViewStore((s) => s.byRepo[repoPath]) ?? DEFAULT_PR_VIEW
  const resetView = usePRViewStore((s) => s.reset)
  const display = usePRListDisplayStore((s) => s.byRepo[repoPath] ?? s.default)
  const activePRNumber = useSessionStore((s) => s.activePRNumber)
  const editorMode = useEditorStore((s) => s.editorMode)
  const { getContextStatus, clearContextStatuses } = useNotificationStore()

  const open = useMemo(() => pullRequests.filter((pr) => pr.state !== 'MERGED'), [pullRequests])
  const visible = useMemo(() => visiblePullRequests(open, view, currentUser, seenPRs), [open, view, currentUser, seenPRs])
  const unseen = open.filter((pr) => !seenPRs.includes(pr.number)).length

  const openPR = (pr: PullRequest) => {
    useEditorStore.getState().setEditorMode(false)
    markSeen(project.id, pr.number)
    clearContextStatuses(`__pr__:${pr.number}`)
    void useSessionStore.getState().openPR(repoPath, pr)
  }

  const busy = refreshing || loading

  return (
    <SidebarSection
      title="Pull requests"
      collapsible
      collapsed={collapsed}
      onToggle={onToggle}
      badge={unseen}
      action={
        <>
          {refreshing ? <Spinner label="Refreshing pull requests" className="mr-1 text-text-muted" /> : null}
          <PRSortFilterMenu repoPath={repoPath} />
          <DropdownMenu
            items={[
              { label: 'Refresh', icon: RefreshIcon, onClick: onRefresh, disabled: busy },
              {
                label: 'Show as bottom bar',
                icon: PanelBottomIcon,
                onClick: () => usePRDeskStore.getState().setUI({ open: true, collapsed: false }),
              },
            ]}
          >
            <IconButton label="Pull request list options">
              <MoreIcon />
            </IconButton>
          </DropdownMenu>
        </>
      }
    >
      {visible.map((pr) => (
        <PRCard
          key={pr.number}
          pr={pr}
          isNew={!seenPRs.includes(pr.number)}
          isActive={!editorMode && activePRNumber === pr.number}
          needsAttention={getContextStatus(`__pr__:${pr.number}`) === 'attention'}
          display={display}
          onClick={() => openPR(pr)}
        />
      ))}
      {visible.length > 0 ? null : open.length > 0 ? (
        <EmptyState
          compact
          title="No pull requests match"
          action={
            isDefaultView(view) ? null : (
              <Button size="sm" variant="secondary" onClick={() => resetView(repoPath)}>
                Reset filters
              </Button>
            )
          }
        />
      ) : loading ? (
        <div className="flex justify-center py-6 text-text-muted">
          <Spinner label="Loading pull requests" />
        </div>
      ) : (
        <EmptyState compact title="No open pull requests" />
      )}
    </SidebarSection>
  )
}
