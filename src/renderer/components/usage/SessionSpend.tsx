import React from 'react'
import { useUsageStore } from '../../stores/usageStore'
import { formatMoney } from '../../lib/money'
import { formatDuration } from '../../lib/time'
import { formatCost, formatTokens, hasUsage, usageTotal } from '../../lib/tokenUsage'
import { Stat } from '../ui'
import { UsageSection } from './UsageSection'

/** What the open session has used since it began. Hidden until something is known. */
export function SessionSpend({ sessionId }: { sessionId: string }) {
  const usage = useUsageStore((s) => s.sessionUsages[sessionId])
  const lifetime = useUsageStore((s) => s.tokenUsage?.lifetime[sessionId])
  const total = lifetime && hasUsage(lifetime) ? usageTotal(lifetime) : null
  if (!usage && !total) return null

  // Agent tabs don't report line counts, so a zero there would be a lie.
  const hasLines = usage && usage.source !== 'stream'
  return (
    <UsageSection title="This session" note={total ? 'All time' : undefined}>
      <div className="grid grid-cols-2 gap-3">
        {total ? (
          <>
            <Stat label="Est. cost" value={formatCost(total.cost)} />
            <Stat label="Tokens" value={formatTokens(total.tokens)} />
          </>
        ) : (
          <Stat label="Cost" value={formatMoney(usage.cost.totalCostUsd)} />
        )}
        {usage ? <Stat label="Time" value={formatDuration(usage.cost.totalDurationMs)} /> : null}
        {hasLines ? (
          <Stat
            label="Lines"
            value={
              <>
                <span className="text-success">+{usage.cost.totalLinesAdded}</span>{' '}
                <span className="text-danger">-{usage.cost.totalLinesRemoved}</span>
              </>
            }
          />
        ) : null}
      </div>
      {total?.unpriced && total.cost !== null ? (
        <p className="text-xs text-text-muted">Cost excludes tokens with no known price.</p>
      ) : null}
    </UsageSection>
  )
}
