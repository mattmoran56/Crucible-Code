import React, { useState } from 'react'
import { useUsageStore } from '../../stores/usageStore'
import { hasUsage, listedChildren, resolvePath, TOKEN_RANGES } from '../../lib/tokenUsage'
import type { TokenUsageReport } from '../../../shared/types'
import { EmptyState, Spinner, ToggleGroup } from '../ui'
import { UsageBreadcrumb } from './UsageBreadcrumb'
import { UsageNodeView, type Arrival } from './UsageNodeView'
import { UsageSection } from './UsageSection'

/** Where the project's tokens went, and what they would cost on the API. */
export function TokenUsage() {
  const { tokenUsage, tokenUsageRange, tokenUsageLoading, tokenRange, setTokenRange } = useUsageStore()
  const changingRange = tokenUsageLoading && tokenUsage !== null && tokenUsageRange !== tokenRange
  return (
    <UsageSection title="Tokens and cost" note={changingRange ? <Spinner label="Loading usage" /> : undefined}>
      <ToggleGroup
        label="Time range"
        className="self-start"
        options={TOKEN_RANGES}
        value={tokenRange}
        onChange={setTokenRange}
      />
      <Body report={tokenUsage} loading={tokenUsageLoading} allTime={tokenRange === 'all'} />
    </UsageSection>
  )
}

function Body({ report, loading, allTime }: { report: TokenUsageReport | null; loading: boolean; allTime: boolean }) {
  // The ids drilled into below the project, and how the last step was made.
  const [place, setPlace] = useState<{ path: string[]; arrival: Arrival }>({ path: [], arrival: null })

  if (!report) {
    return loading ? (
      <div className="flex justify-center py-4 text-text-muted">
        <Spinner size={14} label="Loading token usage" />
      </div>
    ) : (
      <EmptyState compact title="Token usage not known yet" description="Refresh to read it again." />
    )
  }

  const nodes = resolvePath(report.root, place.path)
  // What was on screen is gone: settle on the nearest level that is left.
  if (nodes.length - 1 < place.path.length) {
    setPlace({ path: place.path.slice(0, nodes.length - 1), arrival: null })
    return null
  }

  const node = nodes[nodes.length - 1]
  if (nodes.length === 1 && !hasUsage(node.models) && listedChildren(node).length === 0) {
    return (
      <EmptyState
        compact
        title={allTime ? 'No tokens used yet' : 'No tokens used in this time'}
        description={
          node.note ??
          (allTime ? 'Send a message in a session and its usage appears here.' : 'Pick a longer time range to see earlier usage.')
        }
      />
    )
  }

  const goTo = (depth: number) =>
    setPlace({ path: place.path.slice(0, depth), arrival: { from: 'below', childId: place.path[depth] } })

  return (
    <>
      {nodes.length > 1 ? <UsageBreadcrumb ancestors={nodes.slice(0, -1)} onSelect={goTo} /> : null}
      <UsageNodeView
        key={node.id}
        node={node}
        arrival={place.arrival}
        onOpen={(id) => setPlace({ path: [...place.path, id], arrival: { from: 'above' } })}
      />
    </>
  )
}
