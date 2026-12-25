// What the session bar and the turn status say about a run: what Claude is
// doing right now, and what the session has cost.

import type { VisualAgentEvent } from '../../../shared/visual-agent'
import { MAIN_THREAD, oneLine, toolDigest, type Thread, type ToolEvent } from './transcript'

/**
 * What the session has cost. Each result carries its process's running total,
 * not the turn's own cost, so only the last one of a process counts. A total
 * that goes down means a new process (Restart, a changed effort) started again
 * from zero. Null until a turn has finished.
 */
export const sessionCost = (events: readonly VisualAgentEvent[]): number | null => {
  let earlier = 0
  let current: number | null = null
  for (const event of events) {
    if (event.kind !== 'result' || event.threadId !== MAIN_THREAD || event.costUsd === null) continue
    if (current !== null && event.costUsd < current) earlier += current
    current = event.costUsd
  }
  return current === null ? null : earlier + current
}

const VERB: Record<string, string> = {
  Bash: 'Running',
  Read: 'Reading',
  Edit: 'Editing',
  MultiEdit: 'Editing',
  NotebookEdit: 'Editing',
  Write: 'Writing',
  Grep: 'Searching for',
  Glob: 'Looking for',
  WebFetch: 'Fetching',
  WebSearch: 'Searching the web for',
}
const FILE_TOOLS = new Set(['Read', 'Edit', 'MultiEdit', 'NotebookEdit', 'Write'])

const describe = (call: ToolEvent, spawned: boolean): string => {
  const digest = toolDigest(call.input)
  if (spawned) return digest ? `Sub-agent: ${oneLine(digest, 60)}` : 'Running a sub-agent'
  if (call.name === 'TodoWrite') return 'Planning'
  const verb = VERB[call.name]
  if (!verb) return `Using ${call.name}`
  const subject = FILE_TOOLS.has(call.name) ? (digest.split(/[\\/]/).pop() ?? '') : oneLine(digest, 60)
  return subject ? `${verb} ${subject}` : `Using ${call.name}`
}

/** What Claude is doing in this turn, in a few words: "Running npm test". */
export const activityOf = (main: Pick<Thread, 'rows'>): string => {
  for (let i = main.rows.length - 1; i >= 0; i--) {
    const { event, result, spawned } = main.rows[i]
    if (event.kind === 'text' && event.role === 'user') break
    // Tools can run side by side: name the latest that has not come back.
    if (event.kind === 'tool' && !result) return describe(event, spawned !== null)
  }
  return main.rows[main.rows.length - 1]?.event.kind === 'thinking' ? 'Thinking' : 'Working'
}
