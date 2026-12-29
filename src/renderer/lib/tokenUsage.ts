// The pure half of the usage panel's "Tokens and cost": what to ask for, and
// how a node's per-model usage adds up. Prices arrive computed.

import type {
  ModelTokenUsage,
  Project,
  Session,
  TokenCost,
  TokenCounts,
  TokenUsageNode,
  TokenUsageRequest,
} from '../../shared/types'
import { tokensOf } from '../components/visual-agent/transcript'
import { getTabLabel, type WorkspaceTab } from '../stores/workspaceLayoutStore'
import { formatMoney } from './money'

export type TokenRange = 'today' | '7d' | '30d' | 'all'

export const TOKEN_RANGES: { value: TokenRange; label: string }[] = [
  { value: 'today', label: 'Today' },
  { value: '7d', label: '7 days' },
  { value: '30d', label: '30 days' },
  { value: 'all', label: 'All' },
]

const RANGE_DAYS = { today: 1, '7d': 7, '30d': 30 }

/** Local midnight on the range's first day, today being its last. Undefined for all time. */
export function rangeStart(range: TokenRange, now: number = Date.now()): number | undefined {
  if (range === 'all') return undefined
  const day = new Date(now)
  day.setHours(0, 0, 0, 0)
  day.setDate(day.getDate() - (RANGE_DAYS[range] - 1))
  return day.getTime()
}

/** What to ask about a project. `sessions` may still hold the previous project's. */
export function tokenUsageRequest(
  project: Project,
  sessions: Session[],
  configDir: string | undefined
): TokenUsageRequest {
  return {
    projectId: project.id,
    projectName: project.name,
    repoPath: project.repoPath,
    configDir,
    sessions: sessions
      .filter((s) => s.projectId === project.id)
      .map((s) => ({
        id: s.id,
        name: s.name,
        worktreePath: s.worktreePath,
        repoRoot: s.repoRoot,
        conversations: Object.entries(s.visualAgents ?? {})
          .filter(([, agent]) => agent.claudeSessionId)
          .map(([tab, agent]) => ({
            claudeSessionId: agent.claudeSessionId,
            label: getTabLabel(tab as WorkspaceTab),
          })),
        cloudSessionId: s.cloud?.sessionId,
      })),
  }
}

export const totalTokens = (t: TokenCounts): number =>
  t.input + t.output + t.cacheRead + t.cacheWrite5m + t.cacheWrite1h

export interface UsageTotal {
  tokens: number
  /** Null when nothing here has a known price. */
  cost: number | null
  /** Some of the tokens have no known price, so `cost` leaves them out. */
  unpriced: boolean
}

const isUsed = ({ tokens }: ModelTokenUsage) => totalTokens(tokens) > 0 || tokens.webSearches > 0

function addUp(
  models: ModelTokenUsage[],
  count: (tokens: TokenCounts) => number,
  price: (cost: TokenCost) => number
): UsageTotal {
  const used = models.filter((m) => count(m.tokens) > 0)
  const priced = used.filter((m) => m.cost !== null)
  return {
    tokens: used.reduce((sum, m) => sum + count(m.tokens), 0),
    cost: used.length > 0 && priced.length === 0 ? null : priced.reduce((sum, m) => sum + price(m.cost!), 0),
    unpriced: priced.length < used.length,
  }
}

export function usageTotal(models: ModelTokenUsage[]): UsageTotal {
  // Counting searches keeps a model that only searched from being dropped.
  const total = addUp(models, (t) => totalTokens(t) + t.webSearches, (c) => c.total)
  return { ...total, tokens: models.reduce((sum, m) => sum + totalTokens(m.tokens), 0) }
}

const KINDS: { label: string; count: (t: TokenCounts) => number; price: (c: TokenCost) => number }[] = [
  { label: 'Input', count: (t) => t.input, price: (c) => c.input },
  { label: 'Output', count: (t) => t.output, price: (c) => c.output },
  { label: 'Cache read', count: (t) => t.cacheRead, price: (c) => c.cacheRead },
  { label: 'Cache write', count: (t) => t.cacheWrite5m + t.cacheWrite1h, price: (c) => c.cacheWrite },
  { label: 'Web searches', count: (t) => t.webSearches, price: (c) => c.webSearch },
]

/** The usage by how it is billed, leaving out what wasn't used. `tokens` of web searches is their count. */
export const usageByKind = (models: ModelTokenUsage[]): (UsageTotal & { label: string })[] =>
  KINDS.map(({ label, count, price }) => ({ label, ...addUp(models, count, price) })).filter((k) => k.tokens > 0)

export const hasUsage = (models: ModelTokenUsage[]): boolean => models.some(isUsed)

/** Children worth a row: they used something, or say why their usage is missing. */
export const listedChildren = (node: TokenUsageNode): TokenUsageNode[] =>
  node.children.filter((child) => hasUsage(child.models) || child.note)

/** The nodes from `root` down the child ids in `path`, stopping where one is gone. */
export function resolvePath(root: TokenUsageNode, path: string[]): TokenUsageNode[] {
  const nodes = [root]
  for (const id of path) {
    const next = listedChildren(nodes[nodes.length - 1]).find((child) => child.id === id)
    if (!next) break
    nodes.push(next)
  }
  return nodes
}

/** "$6.13", "<$0.01" for less than a cent, "No price" when it isn't known. */
export function formatCost(cost: number | null): string {
  if (cost === null) return 'No price'
  return cost > 0 && cost < 0.01 ? `<${formatMoney(0.01)}` : formatMoney(cost)
}

/** "840", "12k", "4.2M", "1.3B": all-time cache reads do reach billions. */
export function formatTokens(tokens: number): string {
  if (tokens >= 999_950_000) return `${(tokens / 1_000_000_000).toFixed(1)}B`
  // Would otherwise round up to "1000k".
  if (tokens >= 999_500 && tokens < 1_000_000) return '1.0M'
  return tokensOf(tokens)
}
