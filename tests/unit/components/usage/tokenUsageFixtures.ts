import type { ModelTokenUsage, TokenUsageNode, TokenUsageReport } from '../../../../src/shared/types'

const COUNTS = { input: 0, output: 0, cacheRead: 0, cacheWrite5m: 0, cacheWrite1h: 0, webSearches: 0 }

/** All of it output, so the total is easy to read off. */
export const model = (id: string, output: number, cost: number | null, fast = false): ModelTokenUsage => ({
  model: id,
  fast,
  tokens: { ...COUNTS, output },
  cost: cost === null ? null : { input: 0, output: cost, cacheRead: 0, cacheWrite: 0, webSearch: 0, total: cost },
})

/** One entry per model, as the main process sends them. */
const merged = (models: ModelTokenUsage[]): ModelTokenUsage[] => {
  const byModel = new Map<string, ModelTokenUsage>()
  for (const m of models) {
    const key = `${m.model}:${m.fast}`
    const held = byModel.get(key)
    const cost = held ? (held.cost && m.cost ? held.cost.total + m.cost.total : null) : (m.cost?.total ?? null)
    byModel.set(key, model(m.model, (held?.tokens.output ?? 0) + m.tokens.output, cost, m.fast))
  }
  return [...byModel.values()]
}

export function node(
  kind: TokenUsageNode['kind'],
  id: string,
  own: ModelTokenUsage[],
  children: TokenUsageNode[] = [],
  extra: Partial<TokenUsageNode> = {}
): TokenUsageNode {
  return {
    id,
    kind,
    label: `${kind} ${id}`,
    sessionId: kind === 'session' ? id : undefined,
    own,
    models: merged([...own, ...children.flatMap((c) => c.models)]),
    lastAt: 1,
    children,
    ...extra,
  }
}

export const makeReport = (
  lifetime: TokenUsageReport['lifetime'] = {},
  children: TokenUsageNode[] = []
): TokenUsageReport => ({ root: node('project', 'p1', [], children), lifetime, generatedAt: 1 })
