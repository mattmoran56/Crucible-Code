import React, { useEffect } from 'react'
import { IconButton, StatusDot, usageTone } from '../ui'
import { NotesIcon, SandboxIcon, UsageIcon, type IconComponent } from '../ui/icons'
import { CustomButtonBar } from '../buttons/CustomButtonBar'
import { useProjectStore } from '../../stores/projectStore'
import { useSessionStore } from '../../stores/sessionStore'
import { useUsageStore } from '../../stores/usageStore'
import { usePlanUsagePolling } from '../../hooks/usePlanUsagePolling'
import { useNow } from '../../hooks/useNow'
import { mergedPlanLimits, tightestLimit } from '../../lib/planLimits'

interface RightActivityBarProps {
  activePanel: string | null
  onToggle: (panel: string) => void
}

export function RightActivityBar({ activePanel, onToggle }: RightActivityBarProps) {
  // Only projects that opted into Sandboxer get the Sandbox panel.
  const sandboxerEnabled = useProjectStore(
    (s) => !!s.projects.find((p) => p.id === s.activeProjectId)?.sandboxer?.enabled
  )

  const panelButton = (id: string, name: string, Icon: IconComponent) => (
    <IconButton
      size="md"
      label={name}
      tooltipSide="left"
      active={activePanel === id}
      aria-pressed={activePanel === id}
      onClick={() => onToggle(id)}
    >
      <Icon size={16} />
    </IconButton>
  )

  return (
    <div className="flex w-11 shrink-0 flex-col items-center gap-1 overflow-y-auto border-l border-border bg-bg-secondary pt-2">
      {panelButton('notes', 'Notes', NotesIcon)}
      <UsageButton active={activePanel === 'usage'} onClick={() => onToggle('usage')} />
      {sandboxerEnabled ? panelButton('sandbox', 'Sandbox', SandboxIcon) : null}
      <CustomButtonBar placement="right-activity-bar" />
    </div>
  )
}

/** Opens the usage panel, and warns by itself once any limit is nearly used up. */
function UsageButton({ active, onClick }: { active: boolean; onClick: () => void }) {
  usePlanUsagePolling()
  const { planUsage, sessionUsages, fetchSessionUsages } = useUsageStore()
  const activeSessionId = useSessionStore((s) => s.activeSessionId)
  const sessionIds = useSessionStore((s) => s.sessions.map((session) => session.id).join('\n'))
  const now = useNow(60_000)

  useEffect(() => {
    if (sessionIds) void fetchSessionUsages(sessionIds.split('\n'))
  }, [sessionIds, fetchSessionUsages])

  const tightest = tightestLimit(mergedPlanLimits(planUsage, sessionUsages, activeSessionId, now))
  const tone = usageTone(tightest?.usedPercentage ?? 0)
  const warning =
    tightest && tone !== 'accent' ? `${tightest.label} ${Math.round(tightest.usedPercentage)}% used` : null

  return (
    <IconButton
      size="md"
      label={warning ? `Usage: ${warning}` : 'Usage'}
      aria-label="Usage"
      aria-description={warning ?? undefined}
      tooltipSide="left"
      active={active}
      aria-pressed={active}
      className="relative"
      onClick={onClick}
    >
      <UsageIcon size={16} />
      {warning ? <StatusDot tone={tone} className="absolute right-1 top-1 ring-2 ring-bg-secondary" /> : null}
    </IconButton>
  )
}
