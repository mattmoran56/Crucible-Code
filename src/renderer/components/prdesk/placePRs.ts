import {
  DESK_STAGES,
  deskStageOf,
  involvesMe,
  parkedReason,
  ticketKey,
  type DeskPR,
  type DeskProject,
  type DeskStage,
  type DeskTicket,
} from '../../../shared/prDesk'
import type { PRDeskScope } from '../../stores/prDeskStore'

export interface PlacedPR {
  pr: DeskPR
  ticket: DeskTicket | null
  stage: DeskStage
  parkedWhy: string | null
}

export type PRsByStage = Record<DeskStage, PlacedPR[]>

const emptyStages = (): PRsByStage => ({ draft: [], pending: [], ready: [], assigned: [], parked: [] })

/** Places each PR in its stage, applying the Mine/All scope. */
export function placePRs(
  prs: DeskPR[],
  opts: { tickets: Record<string, DeskTicket>; parked: number[]; me: string | null; scope: PRDeskScope }
): PRsByStage {
  const parked = new Set(opts.parked)
  const out = emptyStages()
  for (const pr of prs) {
    if (opts.scope === 'mine' && !involvesMe(pr, opts.me)) continue
    const key = pr.ticket ? ticketKey(pr.ticket) : null
    const ticket = key ? opts.tickets[key] ?? null : null
    const ctx = { me: opts.me, parked, ticket }
    const stage = deskStageOf(pr, ctx)
    out[stage].push({ pr, ticket, stage, parkedWhy: stage === 'parked' ? parkedReason(pr, ctx) : null })
  }
  for (const list of Object.values(out)) list.sort((a, b) => b.pr.updatedAt.localeCompare(a.pr.updatedAt))
  return out
}

export interface ProjectRow {
  /** Project id, or null for PRs without one. */
  id: string | null
  project: DeskProject | null
  stages: PRsByStage
  count: number
}

/**
 * Splits placed PRs into one row per Notion project: oldest project first (as
 * PR Desk orders them), then any without a created date by name, and PRs with
 * no known project last.
 */
export function groupByProject(placed: PRsByStage, projects: Record<string, DeskProject>): ProjectRow[] {
  const rows = new Map<string | null, ProjectRow>()
  for (const stage of DESK_STAGES) {
    for (const p of placed[stage.id]) {
      const pid = p.ticket?.projectId ?? null
      const id = pid && projects[pid] ? pid : null
      let row = rows.get(id)
      if (!row) {
        row = { id, project: id ? projects[id] : null, stages: emptyStages(), count: 0 }
        rows.set(id, row)
      }
      row.stages[stage.id].push(p)
      row.count++
    }
  }
  const time = (r: ProjectRow) => (r.project?.createdAt ? Date.parse(r.project.createdAt) : NaN)
  return [...rows.values()].sort((a, b) => {
    if (!a.project || !b.project) return a.project ? -1 : b.project ? 1 : 0
    const ta = time(a)
    const tb = time(b)
    if (!Number.isNaN(ta) && !Number.isNaN(tb) && ta !== tb) return ta - tb
    if (Number.isNaN(ta) !== Number.isNaN(tb)) return Number.isNaN(ta) ? 1 : -1
    return a.project.title.localeCompare(b.project.title)
  })
}
