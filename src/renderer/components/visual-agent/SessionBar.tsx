import React, { useMemo, useState } from 'react'
import { modelsOf, type VisualAgentSnapshot } from '../../../shared/visual-agent'
import { useToastStore } from '../../stores/toastStore'
import { useVisualAgentStore } from '../../stores/visualAgentStore'
import { Button, ConfirmDialog, DropdownMenu, IconButton, StatusDot, type MenuItem } from '../ui'
import { CopyIcon, MoreIcon, PowerIcon, RestartIcon } from '../ui/icons'
import { sessionCost } from './activity'
import { modelLabel } from './ModelPicker'
import { RUN_STATE, hasEnded } from './status'
import { costOf, effortName, tokensOf } from './transcript'

export const agentBar = 'flex h-9 shrink-0 items-center gap-3 border-b border-border bg-bg-secondary pl-3 pr-2 text-xs @container'

/** How much of the conversation the model holds, and how it was billed. */
const contextTitle = ({ input, output, total }: NonNullable<VisualAgentSnapshot['usage']>): string =>
  `Context in use: ${total.toLocaleString()} tokens (${(total - input - output).toLocaleString()} cached, ${input.toLocaleString()} new, ${output.toLocaleString()} from the last reply)`

/** The state of one agent on a line: what it is doing, on which model, and what it is using. */
export function AgentStatus({ snap }: { snap: VisualAgentSnapshot }) {
  const { word, tone, pulse } = RUN_STATE[snap.state]
  const cost = useMemo(() => sessionCost(snap.events), [snap.events])
  return (
    <>
      <span className="flex shrink-0 items-center gap-1.5 text-sm font-medium text-text" role="status" aria-label={`Session ${word}`}>
        <StatusDot tone={tone} pulse={pulse} />
        {word}
      </span>
      <span className="min-w-0 truncate text-text-muted" title={snap.model}>
        {modelLabel(snap.model, modelsOf(snap))}
        {snap.effort ? `, ${effortName(snap.effort).toLowerCase()} effort` : ''}
      </span>
      {snap.usage?.total ? (
        <span className="hidden shrink-0 tabular-nums text-text-muted @md:inline" title={contextTitle(snap.usage)}>
          {tokensOf(snap.usage.total)} context
        </span>
      ) : null}
      {cost !== null ? (
        <span className="hidden shrink-0 tabular-nums text-text-muted @md:inline" title="What this session has cost so far, at API prices">
          {costOf(cost)}
        </span>
      ) : null}
    </>
  )
}

/** AgentStatus for an agent held in the store; nothing until it has started. */
export function StoredAgentStatus({ agentId }: { agentId: string }) {
  const snap = useVisualAgentStore((s) => s.agents[agentId])
  return snap ? <AgentStatus snap={snap} /> : null
}

export async function copyId(what: string, id: string): Promise<void> {
  const { addToast } = useToastStore.getState()
  try {
    await navigator.clipboard.writeText(id)
    addToast('success', `Copied the ${what}`)
  } catch {
    addToast('error', `Couldn't copy the ${what}`)
  }
}

export function SessionBar({
  snap,
  onEnd,
  onRestart,
}: {
  snap: VisualAgentSnapshot
  onEnd: () => void
  onRestart: () => void
}) {
  const [confirming, setConfirming] = useState(false)
  const ended = hasEnded(snap.state)
  const { claudeSessionId } = snap
  const items: MenuItem[] = []
  if (claudeSessionId) {
    items.push({
      label: 'Copy session ID',
      icon: CopyIcon,
      hint: claudeSessionId.slice(0, 8),
      onClick: () => void copyId('session ID', claudeSessionId),
    })
  }
  if (!ended) {
    items.push(
      { label: 'Restart Claude', icon: RestartIcon, onClick: onRestart, separatorAfter: true },
      { label: 'End session…', icon: PowerIcon, variant: 'danger', onClick: () => setConfirming(true) }
    )
  }

  return (
    <div className={agentBar}>
      <AgentStatus snap={snap} />
      <span className="ml-auto flex shrink-0 items-center gap-1">
        {ended ? (
          <Button variant="secondary" size="sm" icon={RestartIcon} onClick={onRestart} title="Start Claude again on this conversation">
            Restart
          </Button>
        ) : null}
        {items.length ? (
          <DropdownMenu items={items}>
            <IconButton label="Session actions">
              <MoreIcon />
            </IconButton>
          </DropdownMenu>
        ) : null}
      </span>
      <ConfirmDialog
        open={confirming}
        onClose={() => setConfirming(false)}
        action="End session"
        onConfirm={onEnd}
      >
        Claude stops, along with anything it is in the middle of. The conversation is kept, and Restart picks it up again.
      </ConfirmDialog>
    </div>
  )
}
