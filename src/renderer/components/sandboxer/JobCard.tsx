import React, { useEffect, useRef, useState } from 'react'
import type { SandboxJob } from '../../../shared/types'
import { formatDuration } from '../../lib/time'
import { useNow } from '../../hooks/useNow'
import { Button, Card, Spinner } from '../ui'
import { ErrorIcon, SuccessIcon } from '../ui/icons'

function headline(job: SandboxJob): string | null {
  if (job.state === 'running') return job.step ?? 'Starting'
  if (job.state === 'succeeded') return null
  return `Failed${job.exitCode != null ? ` (exit ${job.exitCode})` : ''}`
}

/** A running or finished `sandboxer up` or build, with its output. */
export function JobCard({
  job,
  onCancel,
  onDismiss,
}: {
  job: SandboxJob
  onCancel: () => void
  onDismiss: () => void
}) {
  const running = job.state === 'running'
  const [open, setOpen] = useState(job.state === 'failed')
  const now = useNow(1000, running)
  const log = useRef<HTMLPreElement>(null)

  useEffect(() => {
    if (job.state === 'failed') setOpen(true)
  }, [job.state])

  useEffect(() => {
    if (open && log.current) log.current.scrollTop = log.current.scrollHeight
  }, [open, job.lines.length])

  const summary = headline(job)
  return (
    <Card className="flex flex-col gap-2 p-3" data-testid="sandbox-job">
      <div className="flex items-center gap-2">
        {running ? (
          <Spinner className="text-accent" />
        ) : job.state === 'succeeded' ? (
          <SuccessIcon className="text-success" aria-label="Done" />
        ) : (
          <ErrorIcon className="text-danger" />
        )}
        <span className="min-w-0 flex-1 truncate text-sm font-medium text-text">{job.title}</span>
        <span className="shrink-0 text-xs tabular-nums text-text-muted">
          {formatDuration((job.finishedAt ? Date.parse(job.finishedAt) : now) - Date.parse(job.startedAt))}
        </span>
      </div>
      {summary ? (
        <p className="truncate text-xs text-text-muted" title={summary}>
          {summary}
        </p>
      ) : null}
      {open ? (
        <pre
          ref={log}
          className="max-h-56 overflow-y-auto whitespace-pre-wrap break-all rounded-md border border-border bg-bg p-2 font-mono text-xs text-text-muted"
        >
          {job.lines.join('\n')}
        </pre>
      ) : null}
      <div className="flex gap-2">
        <Button size="sm" variant="secondary" onClick={() => setOpen(!open)}>
          {open ? 'Hide output' : 'Show output'}
        </Button>
        <Button size="sm" variant="ghost" onClick={running ? onCancel : onDismiss}>
          {running ? 'Cancel' : 'Dismiss'}
        </Button>
      </div>
    </Card>
  )
}
