import React from 'react'
import { useUsageStore } from '../../stores/usageStore'
import { useSessionStore } from '../../stores/sessionStore'
import { formatReset, mergedPlanLimits } from '../../lib/planLimits'
import { formatMoney } from '../../lib/money'
import { absoluteTime, timeAgo } from '../../lib/time'
import { cn } from '../../lib/cn'
import type { ExtraUsage, PlanUsage } from '../../../shared/types'
import { EmptyState, Meter, Spinner, TONE_TEXT, usageTone } from '../ui'
import { UsageSection } from './UsageSection'

function LimitRow({
  label,
  detail,
  detailTitle,
  percent,
}: {
  label: string
  detail?: string
  detailTitle?: string
  percent: number | null
}) {
  const used = percent === null ? null : Math.round(Math.min(100, Math.max(0, percent)))
  const tone = usageTone(used ?? 0)
  return (
    <li className="flex flex-col gap-1.5">
      <div className="flex items-baseline gap-2">
        <span className="min-w-0 flex-1 truncate text-sm text-text">{label}</span>
        {detail ? (
          <span className="shrink-0 text-xs tabular-nums text-text-muted" title={detailTitle}>
            {detail}
          </span>
        ) : null}
        {used !== null ? (
          <span
            className={cn(
              'min-w-8 shrink-0 text-right text-sm font-medium tabular-nums',
              tone === 'accent' ? 'text-text' : TONE_TEXT[tone]
            )}
          >
            {used}%
          </span>
        ) : null}
      </div>
      {used !== null ? <Meter value={used} label={`${label} used`} tone={tone} /> : null}
    </li>
  )
}

function extraUsageDetail({ usedAmount, limitAmount, currency }: ExtraUsage): string | undefined {
  if (usedAmount === null) return undefined
  const used = formatMoney(usedAmount, currency)
  return limitAmount === null ? `${used} spent` : `${used} of ${formatMoney(limitAmount, currency)}`
}

const nothingKnown = (planUsage: PlanUsage | null) =>
  planUsage && !planUsage.available
    ? {
        title: 'No plan limits',
        description: 'Limits apply to Claude subscriptions. This account uses an API key or is signed out.',
      }
    : {
        title: 'Limits not known yet',
        description: 'Claude Code reports them once a session has run on this account.',
      }

export function PlanLimits({ now }: { now: number }) {
  const { planUsage, planUsageLoading, sessionUsages } = useUsageStore()
  const activeSessionId = useSessionStore((s) => s.activeSessionId)
  const limits = mergedPlanLimits(planUsage, sessionUsages, activeSessionId, now)
  const extra = planUsage?.extraUsage?.enabled ? planUsage.extraUsage : null

  const updated = planUsage && limits.length > 0 ? `Updated ${timeAgo(planUsage.fetchedAt, now)}` : null
  return (
    <UsageSection title="Limits" note={updated}>
      {limits.length > 0 || extra ? (
        <ul className="flex flex-col gap-3">
          {limits.map((limit) => (
            <LimitRow
              key={limit.id}
              label={limit.label}
              percent={limit.usedPercentage}
              detail={limit.resetsAt === null ? undefined : formatReset(limit.resetsAt, now)}
              detailTitle={limit.resetsAt === null ? undefined : absoluteTime(limit.resetsAt * 1000)}
            />
          ))}
          {extra ? (
            <LimitRow label="Extra usage" percent={extra.usedPercentage} detail={extraUsageDetail(extra)} />
          ) : null}
        </ul>
      ) : planUsageLoading ? (
        <div className="flex justify-center py-4 text-text-muted">
          <Spinner label="Loading plan limits" />
        </div>
      ) : (
        <EmptyState compact {...nothingKnown(planUsage)} />
      )}
    </UsageSection>
  )
}
