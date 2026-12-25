import React, { useState } from 'react'
import type { SandboxInfo, SandboxLinkState } from '../../../shared/types'
import { cn } from '../../lib/cn'
import { Badge, Button, ConfirmDialog, Pressable, StatusDot, type Tone } from '../ui'

export const isStopped = (state: string) => state === 'stopped' || state === 'exited'

function stateTone(state: string): Tone {
  if (state === 'running') return 'success'
  if (state === 'degraded' || state === 'failed') return 'danger'
  return isStopped(state) ? 'neutral' : 'accent'
}

const LINK: Record<SandboxLinkState | 'unknown', { tone: Tone; text: string }> = {
  ready: { tone: 'success', text: 'Ready' },
  starting: { tone: 'accent', text: 'Not answering yet' },
  'not-built': { tone: 'neutral', text: 'Not built in this sandbox' },
  unknown: { tone: 'neutral', text: 'Checking' },
}

/** One sandbox: its state, a link to each app in it, and what you can do to it. */
export function SandboxCard({
  sandbox,
  busy,
  canBuild,
  onOpen,
  onBuild,
  onStart,
  onStop,
  onLogs,
  onShell,
  onDestroy,
}: {
  sandbox: SandboxInfo
  busy: boolean
  canBuild: boolean
  onOpen: (url: string) => void
  onBuild: (label: string) => void
  onStart: () => void
  onStop: () => void
  onLogs: () => void
  onShell: () => void
  onDestroy: () => void
}) {
  const [confirming, setConfirming] = useState(false)
  const links = Object.entries(sandbox.urls ?? {})
  const ready = links.filter(([label]) => sandbox.links?.[label] === 'ready').length
  const stopped = isStopped(sandbox.state)
  const name = `${sandbox.project}/${sandbox.slug}`

  return (
    <section aria-label={name} className="flex flex-col gap-3" data-testid="sandbox-card">
      <div className="flex items-center gap-2">
        <span className="min-w-0 truncate font-mono text-sm font-medium text-text" title={name}>
          {name}
        </span>
        <Badge tone={stateTone(sandbox.state)}>{sandbox.state.charAt(0).toUpperCase() + sandbox.state.slice(1)}</Badge>
        {links.length > 0 && !stopped ? (
          <span className="ml-auto shrink-0 text-xs tabular-nums text-text-muted" data-testid="sandbox-ready-count">
            {ready} of {links.length} ready
          </span>
        ) : null}
      </div>

      {links.length > 0 ? (
        <ul className="-mx-2 flex flex-col">
          {links.map(([label, url]) => {
            const state = sandbox.links?.[label] ?? 'unknown'
            const { tone, text } = LINK[state]
            return (
              <li key={label} className="flex items-center gap-1 pr-2">
                <Pressable
                  onClick={() => onOpen(url)}
                  className="flex min-w-0 flex-1 items-center gap-2 px-2 py-1 text-sm hover:bg-hover"
                  title={`${url}\n${text}`}
                  data-link-state={state}
                >
                  <StatusDot tone={tone} pulse={state === 'starting'} label={text} />
                  <span className="w-20 shrink-0 truncate text-text">{label}</span>
                  <span className={cn('truncate text-xs', state === 'ready' ? 'text-accent' : 'text-text-muted')}>
                    {url.replace(/^https?:\/\//, '')}
                  </span>
                </Pressable>
                {state === 'not-built' ? (
                  <Button size="sm" variant="secondary" disabled={busy || !canBuild} onClick={() => onBuild(label)}>
                    Build
                  </Button>
                ) : null}
              </li>
            )
          })}
        </ul>
      ) : null}

      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="secondary" disabled={busy} onClick={stopped ? onStart : onStop}>
          {stopped ? 'Start' : 'Stop'}
        </Button>
        <Button size="sm" variant="secondary" onClick={onLogs}>
          Logs
        </Button>
        <Button size="sm" variant="secondary" onClick={onShell}>
          Shell
        </Button>
        <Button size="sm" variant="ghost" className="ml-auto" disabled={busy} onClick={() => setConfirming(true)}>
          Destroy
        </Button>
      </div>

      <ConfirmDialog
        open={confirming}
        onClose={() => setConfirming(false)}
        action="Destroy sandbox"
        onConfirm={() => void onDestroy()}
      >
        The container, database and uploads of this sandbox are deleted. The worktree stays.
      </ConfirmDialog>
    </section>
  )
}
