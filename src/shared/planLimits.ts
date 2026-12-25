import type { PlanLimit } from './types'

/**
 * Identity and labels of the plan-limit windows, shared by the main-process
 * parser and the renderer's merge so both name the same window the same way.
 */
type LimitKey = Pick<PlanLimit, 'id' | 'label' | 'scope'>

export const SESSION_LIMIT: LimitKey = { id: 'session', label: 'Session (5h)', scope: 'session' }
export const WEEK_LIMIT: LimitKey = { id: 'week', label: 'Week (all models)', scope: 'week' }

/** A model's own weekly window, e.g. `modelLimit('Fable')`. Ids ignore case. */
export const modelLimit = (name: string): LimitKey => ({
  id: `model:${name.trim().toLowerCase()}`,
  label: name.trim(),
  scope: 'model',
})
