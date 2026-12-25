import type { CIStatus, PRCheck } from '../../../shared/types'
import type { Tone } from '../ui'

export type CheckOutcome = 'failed' | 'running' | 'passed' | 'skipped'

const CONCLUSIONS: Record<NonNullable<PRCheck['conclusion']>, { outcome: CheckOutcome; label: string; tone: Tone }> = {
  failure: { outcome: 'failed', label: 'Failed', tone: 'danger' },
  timed_out: { outcome: 'failed', label: 'Timed out', tone: 'danger' },
  cancelled: { outcome: 'failed', label: 'Cancelled', tone: 'danger' },
  action_required: { outcome: 'failed', label: 'Action required', tone: 'warning' },
  success: { outcome: 'passed', label: 'Passed', tone: 'success' },
  neutral: { outcome: 'skipped', label: 'Neutral', tone: 'neutral' },
  skipped: { outcome: 'skipped', label: 'Skipped', tone: 'neutral' },
  stale: { outcome: 'skipped', label: 'Stale', tone: 'neutral' },
}

export interface CheckInfo {
  outcome: CheckOutcome
  label: string
  tone: Tone
  /** How long it ran, or has been running. Null when it hasn't started. */
  durationMs: number | null
}

export function checkInfo(check: PRCheck, now: number = Date.now()): CheckInfo {
  const start = check.startedAt ? Date.parse(check.startedAt) : NaN
  if (check.status !== 'completed') {
    const running = check.status === 'in_progress'
    return {
      outcome: 'running',
      label: running ? 'Running' : 'Waiting',
      tone: running ? 'accent' : 'neutral',
      durationMs: running && !Number.isNaN(start) ? Math.max(0, now - start) : null,
    }
  }
  const end = check.completedAt ? Date.parse(check.completedAt) : NaN
  const durationMs = Number.isNaN(start) || Number.isNaN(end) || end < start ? null : end - start
  // GitHub sends conclusions we don't know as they are added; those aren't passes.
  const known = CONCLUSIONS[check.conclusion ?? 'neutral'] ?? {
    outcome: 'failed' as const,
    label: String(check.conclusion).replace(/_/g, ' '),
    tone: 'danger' as const,
  }
  return { ...known, durationMs }
}

export type ChecksByOutcome = Record<CheckOutcome, PRCheck[]>

export function groupChecks(checks: PRCheck[]): ChecksByOutcome {
  const groups: ChecksByOutcome = { failed: [], running: [], passed: [], skipped: [] }
  for (const check of checks) groups[checkInfo(check).outcome].push(check)
  return groups
}

export function checksStatus(checks: PRCheck[]): CIStatus {
  const groups = groupChecks(checks)
  if (groups.failed.length) return 'failure'
  if (groups.running.length) return 'pending'
  return groups.passed.length ? 'success' : 'none'
}
