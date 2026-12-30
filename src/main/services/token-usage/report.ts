/**
 * The usage tab's drill-down: project > session > agent > sub-agent, by model.
 *
 * Local usage comes from Claude Code's transcripts (exact, per request) and
 * cloud usage from the ledger the cloud agents keep. Every request counts
 * once: resuming or forking a conversation copies its rows into a new file,
 * and those stay with the oldest file that has them.
 */
import { promises as fs } from 'node:fs'
import { isAbsolute, join } from 'node:path'
import { cloudApiSessionId } from '../../../shared/cloud-native'
import type {
  ModelTokenUsage,
  TokenUsageNode,
  TokenUsageReport,
  TokenUsageRequest,
  TokenUsageSessionRef,
} from '../../../shared/types'
import { claudeConfigRoot, projectDirsFor } from '../cloud-session.service'
import { beyondTranscript, readCloudLedger, splitCloudUsage, type CloudLedger, type PulledRequest } from './cloud-ledger'
import { byCostThenTokens, ModelTotals, obj, priced, str } from './counts'
import {
  findElsewhere,
  findTranscripts,
  loadTranscripts,
  mergeRecords,
  messageIdOf,
  noteUse,
  type Transcript,
  type TranscriptRef,
  type UsageRecord,
} from './transcripts'

const CUT_SHORT = 'Some replies have no final token count in the transcript, so the output here is a little low.'
const INPUT_ONLY = "Input only. A cloud sub-agent's output is counted under Sub-agent output and background calls."
const TURN_OPEN = 'Output since the last finished turn is not counted yet.'
const UNREAD =
  "These turns haven't been read, so they can't be split by agent. Opening the session reads them, unless it is very long."
const MAY_MISS =
  "Some earlier usage may be missing, as the session's older events haven't been read. Opening it reads them, unless it is very long."

/* --- the request ----------------------------------------------------------------- */

const SAFE_ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/
const SAFE_CONVERSATION = /^[A-Za-z0-9-]{1,128}$/
const MAX_SESSIONS = 5000
const MAX_CONVERSATIONS = 1000
const MAX_TEXT = 500

const text = (v: unknown): string => (typeof v === 'string' ? v.slice(0, MAX_TEXT) : '')

/** An absolute path that doesn't climb, else ''. */
const cleanPath = (v: unknown): string =>
  typeof v === 'string' && v.length <= 4096 && isAbsolute(v) && !v.includes('\0') && !v.split(/[\\/]/).includes('..') ? v : ''

function cleanSession(raw: unknown): TokenUsageSessionRef | null {
  const s = obj(raw)
  const id = str(s?.id)
  if (!s || !id || !SAFE_ID.test(id)) return null
  const conversations: TokenUsageSessionRef['conversations'] = []
  for (const entry of Array.isArray(s.conversations) ? s.conversations.slice(0, MAX_CONVERSATIONS) : []) {
    const claudeSessionId = str(obj(entry)?.claudeSessionId)
    if (claudeSessionId && SAFE_CONVERSATION.test(claudeSessionId)) {
      conversations.push({ claudeSessionId, label: text(obj(entry)?.label) })
    }
  }
  return {
    id,
    name: text(s.name) || 'Session',
    worktreePath: cleanPath(s.worktreePath),
    repoRoot: s.repoRoot === true,
    conversations,
    // Checked again by the ledger.
    ...(str(s.cloudSessionId) ? { cloudSessionId: cloudApiSessionId(text(s.cloudSessionId)) } : {}),
  }
}

/** The request can come from a paired phone, so nothing in it is taken on trust. */
function cleanRequest(raw: unknown): TokenUsageRequest {
  const r = obj(raw)
  const projectId = str(r?.projectId)
  if (!r || !projectId || !SAFE_ID.test(projectId) || !Array.isArray(r.sessions)) {
    throw new Error('Not a token usage request')
  }
  let configDir: string | undefined
  if (str(r.configDir)) {
    const given = String(r.configDir)
    const checked = given.startsWith('~/') ? cleanPath(given.slice(1)) && given : cleanPath(given)
    if (!checked) throw new Error('Not a config directory')
    configDir = checked
  }
  const sessions = new Map<string, TokenUsageSessionRef>()
  for (const entry of r.sessions.slice(0, MAX_SESSIONS)) {
    const session = cleanSession(entry)
    if (session && !sessions.has(session.id)) sessions.set(session.id, session)
  }
  return {
    projectId,
    projectName: text(r.projectName) || 'Project',
    repoPath: cleanPath(r.repoPath),
    ...(configDir ? { configDir } : {}),
    sessions: [...sessions.values()],
    ...(typeof r.since === 'number' && Number.isFinite(r.since) ? { since: r.since } : {}),
  }
}

/* --- the tree ------------------------------------------------------------------- */

/** A node being filled in. */
class Branch {
  readonly own = new ModelTotals()
  readonly children: Branch[] = []
  lastAt: number | null = null
  note?: string

  constructor(
    readonly facts: Pick<TokenUsageNode, 'id' | 'kind' | 'label' | 'detail' | 'sessionId'>,
    readonly since: number | undefined
  ) {}

  /** Count one request's use of a model, if it is in range. */
  add(usage: ModelTokenUsage, at: number | null, note?: string): void {
    if (this.since !== undefined && (at === null || at < this.since)) return
    this.own.add(usage)
    if (at !== null) this.lastAt = Math.max(this.lastAt ?? at, at)
    if (note) this.note = note
  }

  child(facts: Branch['facts']): Branch {
    const child = new Branch(facts, this.since)
    this.children.push(child)
    return child
  }

  /** Null when nothing was used here in range. */
  finish(): TokenUsageNode | null {
    const children = this.children.map((c) => c.finish()).filter((n): n is TokenUsageNode => n !== null)
    const all = new ModelTotals()
    const own = this.own.list()
    for (const usage of own) all.add(usage)
    for (const child of children) for (const usage of child.models) all.add(usage)
    if (all.empty) return null
    children.sort((a, b) => byCostThenTokens(a.models, b.models))
    const { detail, sessionId, ...facts } = this.facts
    return {
      ...facts,
      ...(detail ? { detail } : {}),
      ...(sessionId ? { sessionId } : {}),
      models: all.list(),
      own,
      lastAt: children.reduce<number | null>(
        (last, c) => (c.lastAt === null ? last : Math.max(last ?? c.lastAt, c.lastAt)),
        this.lastAt
      ),
      children,
      ...(this.note ? { note: this.note } : {}),
    }
  }
}

/* --- local conversations ------------------------------------------------------------ */

interface Conversation {
  id: string
  dirs: Set<string>
  main: Transcript[]
  /** Sub-agents by id. */
  agents: Map<string, Transcript[]>
}

/** Older sub-agents were written into the conversation's own file, without a name. */
const UNNAMED = ''

const conversationOf = (t: Transcript): string | null => t.conversationId ?? t.data.sessionId

function groupConversations(transcripts: readonly Transcript[]): Map<string, Conversation> {
  const out = new Map<string, Conversation>()
  for (const t of transcripts) {
    const id = conversationOf(t)
    if (!id) continue
    let c = out.get(id)
    if (!c) out.set(id, (c = { id, dirs: new Set(), main: [], agents: new Map() }))
    c.dirs.add(t.dir)
    if (t.agentId === null) c.main.push(t)
    else c.agents.set(t.agentId, [...(c.agents.get(t.agentId) ?? []), t])
  }
  return out
}

interface OwnedRecord {
  record: UsageRecord
  /** Null for the main thread. */
  agentId: string | null
}

/** Longest stretch of adding up before the app gets a turn. */
const SLICE_MS = 12

/** Call it for every item of a long loop, and wait for `rest` when it says so. */
class Pace {
  private count = 0
  private since = performance.now()

  due(): boolean {
    return (++this.count & 127) === 0 && performance.now() - this.since > SLICE_MS
  }

  async rest(): Promise<void> {
    await new Promise((resolve) => setImmediate(resolve))
    this.since = performance.now()
  }
}

/** Each request once, under the conversation it belongs to. `transcripts` is oldest first. */
async function ownRecords(transcripts: readonly Transcript[], pace: Pace): Promise<Map<string, OwnedRecord[]>> {
  // Sub-agents that start from the conversation so far repeat its messages under new request ids.
  const onSide = new Set<string>()
  const repeated = new Set<string>()
  for (const side of [true, false]) {
    for (const { data } of transcripts) {
      if (!side && onSide.size === 0) break
      for (const record of data.records.values()) {
        if (pace.due()) await pace.rest()
        if (record.side !== side) continue
        const id = messageIdOf(record)
        if (side) onSide.add(id)
        else if (id && onSide.has(id)) repeated.add(id)
      }
    }
  }
  const byKey = new Map<string, OwnedRecord>()
  const out = new Map<string, OwnedRecord[]>()
  for (const t of transcripts) {
    const conversation = conversationOf(t)
    if (!conversation) continue
    let list = out.get(conversation)
    for (const record of t.data.records.values()) {
      if (pace.due()) await pace.rest()
      if (record.side && repeated.size > 0 && repeated.has(messageIdOf(record))) continue
      const held = byKey.get(record.key)
      if (held) {
        // The first file keeps it; the counts are the fuller copy's.
        held.record = mergeRecords(held.record, record)
        continue
      }
      const owned = { record, agentId: record.side ? record.agentId ?? UNNAMED : null }
      byKey.set(record.key, owned)
      if (!list) out.set(conversation, (list = []))
      list.push(owned)
    }
  }
  return out
}

const lastOf = <T>(items: readonly T[], pick: (item: T) => string | null): string | null =>
  items.reduce<string | null>((found, item) => pick(item) ?? found, null)

const titleOf = (c: Conversation): string | null =>
  lastOf(c.main, (t) => t.data.customTitle) ??
  lastOf(c.main, (t) => t.data.aiTitle) ??
  c.main.map((t) => t.data.firstPrompt).find((p) => p !== null) ??
  null

/** The sub-agent that started `agentId`, or null for the conversation itself. */
function parentOf(c: Conversation, agentId: string): string | null {
  const callId = c.agents.get(agentId)?.map((t) => t.meta?.toolUseId).find(Boolean)
  const started = (t: Transcript): boolean => (callId ? t.data.toolUseIds.has(callId) : t.data.launched.has(agentId))
  // The conversation first: a sub-agent that starts from it repeats its calls, its own included.
  if (c.main.some(started)) return null
  for (const [id, transcripts] of c.agents) if (id !== agentId && transcripts.some(started)) return id
  return null
}

function subagentFacts(c: Conversation, agentId: string): { label: string; detail?: string } {
  if (agentId === UNNAMED) return { label: 'Sub-agents' }
  const metas = (c.agents.get(agentId) ?? []).map((t) => t.meta)
  const type = metas.map((m) => m?.agentType).find(Boolean) ?? undefined
  const description =
    metas.map((m) => m?.description).find(Boolean) ??
    [...c.main, ...[...c.agents.values()].flat()].map((t) => t.data.launched.get(agentId)).find(Boolean)
  return { label: description ?? type ?? 'Sub-agent', ...(type && description ? { detail: type } : {}) }
}

/** Put a conversation's records under `parent`: its own on an agent, the rest on nested sub-agents. */
async function addConversation(
  pace: Pace,
  parent: Branch,
  lifetime: ModelTotals | null,
  c: Conversation,
  records: readonly OwnedRecord[],
  listed: string | undefined,
  sessionId: string | undefined
): Promise<void> {
  const title = titleOf(c)
  const inSession = sessionId ? { sessionId } : {}
  const agent = parent.child({
    id: `agent:${c.id}`,
    kind: 'agent',
    label: listed || title || 'Conversation',
    ...(listed && title && title !== listed ? { detail: title } : {}),
    ...inSession,
  })
  const branches = new Map<string, Branch>()
  /** `below` holds the sub-agents on the way down here: meeting one again is a cycle. */
  const branchFor = (agentId: string, below: ReadonlySet<string> = new Set()): Branch => {
    const held = branches.get(agentId)
    if (held) return held
    const seen = new Set(below).add(agentId)
    const parentId = agentId === UNNAMED ? null : parentOf(c, agentId)
    const under = parentId === null || seen.has(parentId) ? agent : branchFor(parentId, seen)
    const branch = under.child({
      id: `subagent:${c.id}:${agentId || 'unnamed'}`,
      kind: 'subagent',
      ...subagentFacts(c, agentId),
      ...inSession,
    })
    branches.set(agentId, branch)
    return branch
  }
  for (const { record, agentId } of records) {
    if (pace.due()) await pace.rest()
    const branch = agentId === null ? agent : branchFor(agentId)
    for (const spend of record.advisor ? [record, ...record.advisor] : [record]) {
      const usage = priced(spend)
      lifetime?.add(usage)
      branch.add(usage, record.at, record.partial ? CUT_SHORT : undefined)
    }
  }
}

/* --- cloud sessions -------------------------------------------------------------- */

/** A cloud session's agent, its sub-agents, and what can't be put on either. */
function addCloud(
  session: Branch,
  id: string,
  label: string,
  ledger: CloudLedger,
  pulled: readonly PulledRequest[],
  lifetime: ModelTotals
): void {
  const usage = splitCloudUsage(ledger)
  const spends = beyondTranscript(usage.spends, pulled)
  const sessionId = session.facts.sessionId
  const agent = session.child({ id: `cloud:${id}`, kind: 'agent', label, detail: 'Cloud', sessionId })
  const branches = new Map<string, Branch>()
  const branchFor = (key: string, make: () => Pick<TokenUsageNode, 'kind' | 'label' | 'detail'>): Branch => {
    const held = branches.get(key)
    if (held) return held
    const made = agent.child({ id: `cloud:${id}:${key}`, sessionId, ...make() })
    branches.set(key, made)
    return made
  }
  for (const { who, at, spend } of spends) {
    const used = priced(spend)
    lifetime.add(used)
    if (who.kind === 'main') agent.add(used, at)
    else if (who.kind === 'agent') {
      const { description, agentType } = usage.agents.get(who.key)!
      branchFor(`agent:${who.key}`, () => ({
        kind: 'subagent',
        label: description ?? agentType ?? 'Sub-agent',
        ...(description && agentType ? { detail: agentType } : {}),
      })).add(used, at, INPUT_ONLY)
    } else if (who.kind === 'rest') {
      branchFor('rest', () => ({
        kind: 'other',
        label: usage.agents.size > 0 ? 'Sub-agent output and background calls' : 'Background calls',
      })).add(used, at)
    } else {
      branchFor('unread', () => ({ kind: 'other', label: 'Earlier turns' })).add(used, at, UNREAD)
    }
  }
  const notes: string[] = []
  if (spends.some(({ at }) => at > (usage.lastResultAt ?? -Infinity))) notes.push(TURN_OPEN)
  // What is missing came before the gap's end.
  if ([...ledger.gaps].some((at) => at >= (session.since ?? -Infinity))) {
    notes.push(MAY_MISS)
    agent.note = MAY_MISS
  }
  // On the session too: the agent may have nothing else to show.
  if (notes.length > 0) session.note = notes.join(' ')
}

/* --- the report -------------------------------------------------------------------- */

const KEPT_REPORTS = 8
/** The last few reports, with what they were made from. */
const made = new Map<string, { from: string; report: TokenUsageReport }>()

async function build(request: TokenUsageRequest, key: string): Promise<TokenUsageReport> {
  const { configDir, since } = request
  const repoDirs = new Set(request.repoPath ? await projectDirsFor(request.repoPath, configDir) : [])

  /** Each project dir belongs to the first worktree session using it. */
  const dirOwner = new Map<string, string>()
  for (const session of request.sessions) {
    if (session.repoRoot || !session.worktreePath) continue
    for (const dir of await projectDirsFor(session.worktreePath, configDir)) {
      if (!repoDirs.has(dir) && !dirOwner.has(dir)) dirOwner.set(dir, session.id)
    }
  }

  const refs: TranscriptRef[] = []
  const dirs = [...repoDirs, ...dirOwner.keys()]
  for (const dir of await realDirs(dirs)) refs.push(...(await findTranscripts(dir)))
  const found = new Set(refs.map((r) => r.conversationId))
  const missing = new Set(
    request.sessions.flatMap((s) => s.conversations.map((c) => c.claudeSessionId)).filter((id) => !found.has(id))
  )
  refs.push(...(await findElsewhere(join(claudeConfigRoot(configDir), 'projects'), missing)))
  noteUse(request.projectId, refs, new Set(dirs))
  const transcripts = await loadTranscripts(refs)

  const ledgers = new Map<string, CloudLedger>()
  for (const { cloudSessionId } of request.sessions) {
    if (!cloudSessionId || ledgers.has(cloudSessionId)) continue
    const ledger = await readCloudLedger(cloudSessionId)
    if (ledger) ledgers.set(cloudSessionId, ledger)
  }

  // The panel asks again every so often, mostly for the same answer.
  const from = [...transcripts.map((t) => t.version), 'cloud', ...[...ledgers.values()].map((l) => l.version)].join()
  const last = made.get(key)
  if (last?.from === from) return { ...last.report, generatedAt: Date.now() }

  const pace = new Pace()
  // Whose each conversation is: named by a session first, then by where it ran.
  const conversations = groupConversations(transcripts)
  const ownerOf = new Map<string, string>()
  const labels = new Map<string, string>()
  for (const session of request.sessions) {
    for (const { claudeSessionId, label } of session.conversations) {
      if (ownerOf.has(claudeSessionId)) continue
      ownerOf.set(claudeSessionId, session.id)
      labels.set(claudeSessionId, label)
    }
  }
  for (const c of conversations.values()) {
    if (ownerOf.has(c.id)) continue
    const owner = [...c.dirs].map((dir) => dirOwner.get(dir)).find(Boolean)
    if (owner) ownerOf.set(c.id, owner)
  }

  const records = await ownRecords(transcripts, pace)
  const pulled = await pulledFromCloud(request, records, ownerOf, ledgers, pace)

  const root = new Branch({ id: `project:${request.projectId}`, kind: 'project', label: request.projectName }, since)
  const lifetime: TokenUsageReport['lifetime'] = {}
  const cloudShown = new Set<string>()
  const ofSession = new Map<string, string[]>()
  for (const id of records.keys()) {
    const owner = ownerOf.get(id)
    if (owner) ofSession.set(owner, [...(ofSession.get(owner) ?? []), id])
  }
  for (const session of request.sessions) {
    const branch = root.child({ id: `session:${session.id}`, kind: 'session', label: session.name, sessionId: session.id })
    const all = new ModelTotals()
    const { cloudSessionId } = session
    const ledger = cloudSessionId && ledgers.get(cloudSessionId)
    // A cloud session linked to two sessions counts once.
    if (ledger && !cloudShown.has(cloudSessionId)) {
      cloudShown.add(cloudSessionId)
      // The tab's own name, when no local conversation has taken it.
      const label = session.conversations.find((c) => !conversations.has(c.claudeSessionId))?.label
      addCloud(branch, cloudSessionId, label || 'Agent', ledger, pulled.get(cloudSessionId) ?? [], all)
    }
    for (const id of ofSession.get(session.id) ?? []) {
      await addConversation(pace, branch, all, conversations.get(id)!, records.get(id)!, labels.get(id), session.id)
    }
    lifetime[session.id] = all.list()
  }
  const checkout = root.child({
    id: 'other:main-checkout',
    kind: 'other',
    label: 'Main checkout',
    detail: 'Code workspace agents and your own Claude Code runs',
  })
  for (const [id, owned] of records) {
    if (!ownerOf.has(id)) await addConversation(pace, checkout, null, conversations.get(id)!, owned, undefined, undefined)
  }

  const node: TokenUsageNode = root.finish() ?? {
    ...root.facts,
    models: [],
    own: [],
    lastAt: null,
    children: [],
  }
  node.children.sort((a, b) => Number(a.kind === 'other') - Number(b.kind === 'other'))
  const report = { root: node, lifetime, generatedAt: Date.now() }
  made.delete(key)
  made.set(key, { from, report })
  while (made.size > KEPT_REPORTS) made.delete(made.keys().next().value!)
  return report
}

/** The requests of each cloud session that a teleport brought down, wherever they ended up. */
async function pulledFromCloud(
  request: TokenUsageRequest,
  records: ReadonlyMap<string, readonly OwnedRecord[]>,
  ownerOf: ReadonlyMap<string, string>,
  ledgers: ReadonlyMap<string, CloudLedger>,
  pace: Pace
): Promise<Map<string, PulledRequest[]>> {
  const out = new Map<string, PulledRequest[]>()
  if (ledgers.size === 0) return out
  const cloudOf = new Map(request.sessions.map((s) => [s.id, s.cloudSessionId]))
  const cloudOfMessage = new Map<string, string>()
  for (const [cloudId, { messages }] of ledgers) for (const id of messages.keys()) cloudOfMessage.set(id, cloudId)
  // Dated by the cloud's own clock where it can be, in case the rows were
  // stamped when they were pulled down: a row is no later than the next one
  // the ledger has, so going backwards through the file.
  for (const [conversation, owned] of records) {
    const linked = cloudOf.get(ownerOf.get(conversation) ?? '')
    let latest = Infinity
    for (let i = owned.length - 1; i >= 0; i--) {
      if (pace.due()) await pace.rest()
      const { record } = owned[i]
      const id = messageIdOf(record)
      const cloudId = cloudOfMessage.get(id) ?? (record.remote ? linked : undefined)
      if (!cloudId || !ledgers.has(cloudId) || record.at === null) continue
      const seen = ledgers.get(cloudId)!.messages.get(id)?.at
      const at = seen ?? (record.side ? record.at : Math.min(record.at, latest))
      if (seen !== undefined && !record.side) latest = seen
      const list = out.get(cloudId) ?? []
      out.set(cloudId, list)
      for (const spend of record.advisor ? [record, ...record.advisor] : [record]) list.push({ id, at, spend })
    }
  }
  return out
}

/** `dirs` without the ones that are another by a second name (a symlinked config folder, or case alone). */
async function realDirs(dirs: readonly string[]): Promise<string[]> {
  const seen = new Set<string>()
  const out: string[] = []
  for (const dir of dirs) {
    let real: string
    try {
      real = await fs.realpath(dir)
    } catch {
      continue
    }
    if (seen.has(real)) continue
    seen.add(real)
    out.push(dir)
  }
  return out
}

const running = new Map<string, Promise<TokenUsageReport>>()

/** The report for a project. Asking for the same one while it is being made waits for that. */
export async function getTokenUsage(raw: unknown): Promise<TokenUsageReport> {
  const request = cleanRequest(raw)
  const key = JSON.stringify(request)
  const going = running.get(key)
  if (going) return going
  const started = build(request, key).finally(() => running.delete(key))
  running.set(key, started)
  return started
}
