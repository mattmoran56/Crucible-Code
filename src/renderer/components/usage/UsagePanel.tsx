import React, { useEffect } from 'react'
import { selectActiveAccount, useUsageStore } from '../../stores/usageStore'
import { useSessionStore } from '../../stores/sessionStore'
import { useProjectStore } from '../../stores/projectStore'
import { useNow } from '../../hooks/useNow'
import { IconButton } from '../ui'
import { RefreshIcon } from '../ui/icons'
import { RightPanel, type RightPanelProps } from '../layout/RightPanel'
import { PlanLimits } from './PlanLimits'
import { SessionCosts, SessionSpend } from './SessionSpend'
import { WeekActivity } from './WeekActivity'

const PLAN_NAMES: Record<string, string> = {
  pro: 'Pro',
  max: 'Max',
  team: 'Team',
  enterprise: 'Enterprise',
}

export function UsagePanel({ onClose }: RightPanelProps) {
  const { sessionUsages, stats, planUsage, planUsageLoading, fetchStats, fetchPlanUsage } = useUsageStore()
  const activeSessionId = useSessionStore((s) => s.activeSessionId)
  const account = useProjectStore(selectActiveAccount)
  const now = useNow(60_000)

  useEffect(() => {
    void fetchStats()
    void fetchPlanUsage()
  }, [account?.configDir, fetchStats, fetchPlanUsage])

  const refresh = () => {
    void fetchStats()
    void fetchPlanUsage({ force: true })
  }

  const plan = planUsage?.subscriptionType
  const activeUsage = activeSessionId ? sessionUsages[activeSessionId] : undefined

  return (
    <RightPanel
      title="Usage"
      meta={[plan && (PLAN_NAMES[plan.toLowerCase()] ?? plan), account?.label].filter(Boolean).join(' · ') || undefined}
      actions={
        <IconButton label="Refresh usage" loading={planUsageLoading} onClick={refresh}>
          <RefreshIcon />
        </IconButton>
      }
      onClose={onClose}
    >
      <div className="min-h-0 flex-1 divide-y divide-border overflow-y-auto">
        <PlanLimits now={now} />
        {activeUsage ? <SessionSpend usage={activeUsage} /> : null}
        <SessionCosts />
        {stats ? <WeekActivity days={stats.dailyActivity} now={now} /> : null}
      </div>
    </RightPanel>
  )
}
