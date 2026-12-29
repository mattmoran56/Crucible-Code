import React, { useEffect, useRef, useState } from 'react'
import { useSessionStore } from '../../stores/sessionStore'
import { useProjectStore } from '../../stores/projectStore'
import type { TokenUsageNode } from '../../../shared/types'
import { formatCost, formatTokens, hasUsage, listedChildren, usageByKind, usageTotal } from '../../lib/tokenUsage'
import { Button, Stat } from '../ui'
import { modelName } from '../visual-agent/transcript'
import { UsageRow, UsageRows } from './UsageRows'

/** Children listed before "Show all". */
const TOP = 5

/** How the person got to a level, which decides where focus goes. */
export type Arrival = { from: 'above' } | { from: 'below'; childId: string } | null

const childrenTitle = (node: TokenUsageNode) =>
  node.kind === 'project'
    ? 'Sessions'
    : node.kind === 'session' || node.children.some((c) => c.kind === 'agent')
      ? 'Agents'
      : 'Sub-agents'

const OWN_LABEL: Record<TokenUsageNode['kind'], string> = {
  project: 'Everything else',
  session: 'Everything else',
  other: 'Everything else',
  agent: 'Main agent',
  subagent: 'This agent',
}

/** One level of the drill-down: its totals, what it is made of, and the models behind it. */
export function UsageNodeView({
  node,
  arrival,
  onOpen,
}: {
  node: TokenUsageNode
  arrival: Arrival
  onOpen: (childId: string) => void
}) {
  const heading = useRef<HTMLHeadingElement>(null)
  const cameFrom = useRef<HTMLButtonElement>(null)
  const children = listedChildren(node)
  const childId = arrival?.from === 'below' ? arrival.childId : null
  const [showAll, setShowAll] = useState(() => children.findIndex((c) => c.id === childId) >= TOP)

  useEffect(() => {
    if (arrival) (cameFrom.current ?? heading.current)?.focus()
    // Only on arriving: the view is remounted for every level.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const activeSessionId = useSessionStore((s) => s.activeSessionId)
  const isRoot = node.kind === 'project'
  const total = usageTotal(node.models)

  return (
    <div className="flex flex-col gap-3">
      {isRoot ? null : (
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <h4 ref={heading} tabIndex={-1} className="rounded-sm break-words text-sm font-semibold text-text focus-ring">
              {node.label}
            </h4>
            {node.detail ? <p className="break-words text-xs text-text-muted">{node.detail}</p> : null}
          </div>
          <OpenSession node={node} />
        </div>
      )}

      {hasUsage(node.models) ? (
        <div className="flex flex-col gap-1">
          <div className="grid grid-cols-2 gap-3">
            <Stat label="Est. cost" value={formatCost(total.cost)} />
            <Stat label="Tokens" value={formatTokens(total.tokens)} />
          </div>
          {total.unpriced ? (
            <p className="text-xs text-text-muted">
              {total.cost === null ? 'No known price for these tokens.' : 'Cost excludes tokens with no known price.'}
            </p>
          ) : null}
          {isRoot ? (
            <p className="text-xs text-text-muted">
              Estimated at API list prices. On a subscription this isn&apos;t your bill.
            </p>
          ) : null}
        </div>
      ) : null}
      {node.note ? <p className="text-xs text-text-muted">{node.note}</p> : null}

      {children.length > 0 ? (
        <div className="flex flex-col gap-1">
          <UsageRows title={childrenTitle(node)}>
            {hasUsage(node.own) ? <UsageRow label={OWN_LABEL[node.kind]} total={usageTotal(node.own)} /> : null}
            {(showAll ? children : children.slice(0, TOP)).map((child) => (
              <UsageRow
                key={child.id}
                buttonRef={child.id === childId ? cameFrom : undefined}
                label={child.label}
                detail={child.detail}
                total={hasUsage(child.models) ? usageTotal(child.models) : null}
                active={child.kind === 'session' && child.sessionId === activeSessionId}
                onClick={() => onOpen(child.id)}
              />
            ))}
          </UsageRows>
          {children.length > TOP ? (
            <Button variant="ghost" size="sm" className="-ml-2 self-start" onClick={() => setShowAll(!showAll)}>
              {showAll ? 'Show fewer' : `Show all ${children.length}`}
            </Button>
          ) : null}
        </div>
      ) : null}

      {hasUsage(node.models) ? (
        <>
          <UsageRows title="By model">
            {node.models
              .filter((m) => hasUsage([m]))
              .map((m) => (
                <UsageRow
                  key={`${m.model}:${m.fast}`}
                  label={`${modelName(m.model)}${m.fast ? ' fast' : ''}`}
                  total={usageTotal([m])}
                />
              ))}
          </UsageRows>
          <UsageRows title="By type">
            {usageByKind(node.models).map(({ label, ...kind }) => (
              <UsageRow key={label} label={label} unit={label === 'Web searches' ? 'searches' : undefined} total={kind} />
            ))}
          </UsageRows>
        </>
      ) : null}
    </div>
  )
}

/** Switches the app to the session on screen, unless it is there already. */
function OpenSession({ node }: { node: TokenUsageNode }) {
  const { sessions, activeSessionId, setActiveSession } = useSessionStore()
  const repoPath = useProjectStore((s) => s.projects.find((p) => p.id === s.activeProjectId)?.repoPath)
  const session = node.kind === 'session' ? sessions.find((s) => s.id === node.sessionId) : undefined
  if (!session || session.id === activeSessionId) return null
  return (
    <Button variant="secondary" size="sm" onClick={() => void setActiveSession(session.id, repoPath)}>
      Open session
    </Button>
  )
}
