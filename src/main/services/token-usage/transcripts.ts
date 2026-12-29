/**
 * Token usage out of Claude Code's own transcripts:
 *
 *   <project dir>/<conversation>.jsonl                            the main thread
 *   <project dir>/<conversation>/subagents/…/agent-<id>.jsonl   sub-agents
 *   <project dir>/agent-<id>.jsonl                                sub-agents (older versions)
 *
 * Together these can be hundreds of MB, so files are streamed, only lines that
 * can matter are parsed, and what was read is kept in a compact form: a file
 * that grew is read from where the last read stopped.
 */
import { createReadStream, promises as fs } from 'node:fs'
import { join } from 'node:path'
import { TELEPORT_AUTO_MESSAGE } from '../../../shared/visual-agent'
import { countsOf, isEmpty, obj, str, totalOf, type Raw, type Spend } from './counts'

const SAFE_ID = /^[A-Za-z0-9-]+$/
const AGENT_FILE = /^agent-([A-Za-z0-9_-]+)\.jsonl$/
/** Deepest folder looked at under `subagents` (workflows/wf_x/ is two). */
const MAX_DEPTH = 5
const READ_AT_ONCE = 8
/** Bytes kept from just before the read position, to tell a file that grew from one that was replaced. */
const TAIL_BYTES = 64
const TITLE_CHARS = 60

/**
 * One API request, whatever number of rows it was written as. There can be
 * hundreds of thousands of these in memory, so it holds no more than it must.
 */
export interface UsageRecord extends Spend {
  /** Starts with the API message id (`messageIdOf`). */
  key: string
  at: number | null
  /** Advisor calls made inside it, billed on top, on their own model. */
  advisor?: Spend[]
  /** Not the conversation's main thread. */
  side: boolean
  /** The sub-agent named on the row, for side rows inside a main transcript. */
  agentId: string | null
  /** Pulled down from a cloud session by a teleport. */
  remote: boolean
  /** Its final token count was never written. */
  partial: boolean
}

export interface TranscriptRef {
  path: string
  /** The project dir it was found in. */
  dir: string
  /** Null for older sub-agent files: their rows name the conversation. */
  conversationId: string | null
  /** Null for a main thread. */
  agentId: string | null
}

export interface AgentMeta {
  description: string | null
  agentType: string | null
  toolUseId: string | null
}

export interface TranscriptData {
  records: Map<string, UsageRecord>
  /** The conversation its rows say they belong to. */
  sessionId: string | null
  customTitle: string | null
  aiTitle: string | null
  firstPrompt: string | null
  /** Tool calls made here that could have started a sub-agent. */
  toolUseIds: Set<string>
  /** Sub-agents started here, with their description. */
  launched: Map<string, string>
}

export interface Transcript extends TranscriptRef {
  data: TranscriptData
  meta: AgentMeta | null
  /** For telling which of two copies is the original. */
  bornAt: number
  /** Changes whenever what is held of the file does. */
  version: number
}

/* --- rows ------------------------------------------------------------------- */

/** '' when the API gave none. */
export const messageIdOf = ({ key }: UsageRecord): string => {
  const end = key.indexOf('|')
  return end < 0 ? key : key.slice(0, end)
}

/** The same few names come on every row: keep one copy of each. */
const names = new Map<string, string>()
function shared<T extends string | null>(name: T): T {
  if (name === null) return name
  const held = names.get(name)
  if (held !== undefined) return held as T
  if (names.size > 5000) names.clear()
  names.set(name, name)
  return name
}

/** Which of two records of one request to believe: most output, then most tokens, then the main thread's. */
function isFuller(a: UsageRecord, b: UsageRecord): boolean {
  const output = a.tokens.output - b.tokens.output
  if (output !== 0) return output > 0
  const total = totalOf(a.tokens) - totalOf(b.tokens)
  if (total !== 0) return total > 0
  return b.side && !a.side
}

const earliest = (a: number | null, b: number | null): number | null =>
  a === null ? b : b === null ? a : Math.min(a, b)

/** The fuller record's counts, whole, with what the other one knows about the request. */
export function mergeRecords(a: UsageRecord, b: UsageRecord): UsageRecord {
  const best = isFuller(b, a) ? b : a
  return {
    ...best,
    at: earliest(a.at, b.at),
    side: a.side && b.side,
    agentId: a.side && b.side ? a.agentId ?? b.agentId : null,
    remote: a.remote || b.remote,
    partial: a.partial && b.partial,
  }
}

function recordOf(row: Raw, ref: TranscriptRef): UsageRecord | null {
  const message = obj(row.message)
  const usage = obj(message?.usage)
  if (!message || !usage) return null
  const model = shared(str(message.model))
  if (!model || model === '<synthetic>') return null
  const from = str(obj(row.forkedFrom)?.sessionId)
  if (from && from !== (ref.conversationId ?? str(row.sessionId))) return null

  const fast = usage.speed === 'fast'
  const geo = shared(str(usage.inference_geo))
  const tokens = countsOf(usage)
  const advisor: Spend[] = []
  // Every other iteration is already in the top-level counts.
  for (const entry of Array.isArray(usage.iterations) ? usage.iterations : []) {
    const it = obj(entry)
    if (it?.type !== 'advisor_message') continue
    const extra = countsOf(it)
    if (isEmpty(extra)) continue
    advisor.push({ model: shared(str(it.model) ?? str(row.advisorModel) ?? 'unknown'), fast: it.speed === 'fast', geo, tokens: extra })
  }
  if (isEmpty(tokens) && advisor.length === 0) return null

  const id = str(message.id) ?? ''
  const requestId = str(row.requestId)
  const timestamp = str(row.timestamp) ?? ''
  const at = Date.parse(timestamp)
  // Bedrock and Vertex give no request id, but their message ids are still
  // unique, and each block's row has its own timestamp. Some proxies reuse
  // ids of their own making, so those need more to go on.
  const key = requestId
    ? `${id}|${requestId}`
    : id.startsWith('msg_')
      ? id
      : `${id}|${id ? '' : str(row.uuid)}|${str(row.sessionId)}|${timestamp}`
  return {
    key,
    at: Number.isFinite(at) ? at : null,
    model,
    fast,
    geo,
    tokens,
    ...(advisor.length > 0 ? { advisor } : {}),
    side: ref.agentId !== null || row.isSidechain === true,
    agentId: ref.agentId ?? shared(str(row.agentId)),
    remote: row.remoteSourced === true,
    partial: str(message.stop_reason) === null,
  }
}

const oneLine = (text: string): string => {
  const flat = text.replace(/\s+/g, ' ').trim()
  return flat.length > TITLE_CHARS ? `${flat.slice(0, TITLE_CHARS - 1).trimEnd()}…` : flat
}

/** What a person typed, or null for tool results, commands and rows Claude Code wrote. */
function promptOf(row: Raw): string | null {
  if (row.isMeta === true || row.isSidechain === true || row.isCompactSummary === true) return null
  const content = obj(row.message)?.content
  let text = ''
  if (typeof content === 'string') text = content
  else if (Array.isArray(content)) {
    if (content.some((b) => obj(b)?.type === 'tool_result')) return null
    text = content.map((b) => (obj(b)?.type === 'text' ? str(obj(b)?.text) ?? '' : '')).join(' ')
  }
  text = text.trim()
  if (!text || text.startsWith('<') || text === TELEPORT_AUTO_MESSAGE) return null
  return oneLine(text)
}

/** Tools that never start a sub-agent, and make nearly all the calls. */
const PLAIN_TOOL = /^(?:Bash|BashOutput|Read|Edit|MultiEdit|Write|Glob|Grep|LS|TodoWrite|WebFetch|WebSearch|ToolSearch|mcp__.*)$/

function readRow(line: string, ref: TranscriptRef, data: TranscriptData): void {
  let row: Raw | null
  try {
    row = obj(JSON.parse(line))
  } catch {
    return
  }
  if (!row) return
  if (row.type === 'custom-title') data.customTitle = str(row.customTitle) ?? data.customTitle
  else if (row.type === 'ai-title') data.aiTitle = str(row.aiTitle) ?? data.aiTitle
  else if (row.type === 'user') {
    data.sessionId ??= str(row.sessionId)
    if (ref.agentId === null) data.firstPrompt ??= promptOf(row)
    const result = obj(row.toolUseResult)
    const agentId = str(result?.agentId)
    const description = str(result?.description)
    if (agentId && description) data.launched.set(agentId, oneLine(description))
  } else if (row.type === 'assistant') {
    data.sessionId ??= str(row.sessionId)
    const content = obj(row.message)?.content
    for (const block of Array.isArray(content) ? content : []) {
      const b = obj(block)
      const id = b?.type === 'tool_use' && !PLAIN_TOOL.test(str(b.name) ?? '') ? str(b.id) : null
      if (id) data.toolUseIds.add(id)
    }
    const record = recordOf(row, ref)
    if (!record) return
    const held = data.records.get(record.key)
    data.records.set(record.key, held ? mergeRecords(held, record) : record)
  }
}

/** Cheap look at the bytes: most of a transcript is tool output nobody needs parsed. */
function matters(line: Buffer, ref: TranscriptRef, data: TranscriptData): boolean {
  if (line.includes('"usage"')) return true
  const result = line.indexOf('"toolUseResult"')
  if (result >= 0 && line.indexOf('"agentId"', result) >= 0) return true
  if (ref.agentId !== null) return false
  if (line.includes('"custom-title"') || line.includes('"ai-title"')) return true
  return data.firstPrompt === null && line.includes('"type":"user"')
}

/* --- files ------------------------------------------------------------------ */

interface CachedFile {
  size: number
  mtimeMs: number
  ino: number
  /** Bytes read so far: up to the end of the last whole line. */
  offset: number
  tail: Buffer
  data: TranscriptData
  meta: AgentMeta | null
  version: number
}

let versions = 0
const cache = new Map<string, CachedFile>()
const loading = new Map<string, Promise<Transcript | null>>()

const newData = (): TranscriptData => ({
  records: new Map(),
  sessionId: null,
  customTitle: null,
  aiTitle: null,
  firstPrompt: null,
  toolUseIds: new Set(),
  launched: new Map(),
})

const NEWLINE = 0x0a

const isWholeJson = (line: Buffer): boolean => {
  try {
    return !!obj(JSON.parse(line.toString('utf-8')))
  } catch {
    return false
  }
}

/** Read `path` from `from` up to `size` into `data`. Returns where to carry on from next time. */
async function readLines(
  ref: TranscriptRef,
  data: TranscriptData,
  from: number,
  size: number
): Promise<{ offset: number; read: number; tail: Buffer }> {
  let offset = from
  let read = 0
  let tail: Buffer = Buffer.alloc(0)
  /** The pieces of a line that is not finished yet. */
  let pieces: Buffer[] = []
  const take = (line: Buffer): void => {
    offset += line.length
    if (matters(line, ref, data)) readRow(line.toString('utf-8'), ref, data)
    tail = Buffer.from(line.subarray(-TAIL_BYTES))
  }
  if (size > from) {
    const stream = createReadStream(ref.path, { start: from, end: size - 1, highWaterMark: 256 * 1024 })
    for await (const chunk of stream as AsyncIterable<Buffer>) {
      read += chunk.length
      let start = 0
      for (let end = chunk.indexOf(NEWLINE); end >= 0; end = chunk.indexOf(NEWLINE, start)) {
        const piece = chunk.subarray(start, end + 1)
        take(pieces.length > 0 ? Buffer.concat([...pieces, piece]) : piece)
        pieces = []
        start = end + 1
      }
      if (start < chunk.length) pieces.push(chunk.subarray(start))
    }
  }
  // The last line may be half written: leave it for next time unless it is whole.
  const rest = Buffer.concat(pieces)
  if (rest.length > 0 && isWholeJson(rest)) take(rest)
  return { offset, read, tail }
}

/** Whether the bytes before the read position are still the ones that were read. */
async function sameStart(path: string, held: CachedFile): Promise<boolean> {
  if (held.tail.length === 0) return held.offset === 0
  const handle = await fs.open(path, 'r')
  try {
    const now = Buffer.alloc(held.tail.length)
    await handle.read(now, 0, now.length, held.offset - now.length)
    return now.equals(held.tail)
  } finally {
    await handle.close()
  }
}

async function readMeta(ref: TranscriptRef): Promise<AgentMeta | null> {
  if (ref.agentId === null) return null
  try {
    const raw = obj(JSON.parse(await fs.readFile(ref.path.replace(/\.jsonl$/, '.meta.json'), 'utf-8')))
    if (!raw) return null
    const description = str(raw.description)
    return {
      description: description && oneLine(description),
      agentType: str(raw.agentType),
      toolUseId: str(raw.toolUseId),
    }
  } catch {
    return null
  }
}

async function load(ref: TranscriptRef): Promise<Transcript | null> {
  try {
    const stat = await fs.stat(ref.path)
    let held = cache.get(ref.path)
    if (!held || held.size !== stat.size || held.mtimeMs !== stat.mtimeMs) {
      const grew = !!held && stat.size > held.size && stat.ino === held.ino && (await sameStart(ref.path, held))
      // Dropped while it is being added to, so a failed read is not taken for a whole one.
      cache.delete(ref.path)
      const data = grew ? held!.data : newData()
      const from = grew ? held!.offset : 0
      const { offset, read, tail } = await readLines(ref, data, from, stat.size)
      held = {
        size: from + read,
        mtimeMs: stat.mtimeMs,
        ino: stat.ino,
        offset,
        tail: tail.length > 0 ? tail : grew ? held!.tail : tail,
        data,
        meta: held?.meta ?? null,
        version: ++versions,
      }
      cache.set(ref.path, held)
    }
    if (!held.meta && (held.meta = await readMeta(ref))) held.version = ++versions
    const bornAt = stat.birthtimeMs > 0 ? Math.min(stat.birthtimeMs, stat.mtimeMs) : stat.mtimeMs
    return { ...ref, data: held.data, meta: held.meta, bornAt, version: held.version }
  } catch {
    // Deleted or unreadable: nothing to count.
    cache.delete(ref.path)
    return null
  }
}

/** One read of a file at a time: two reports can want it at once. */
function loadOnce(ref: TranscriptRef): Promise<Transcript | null> {
  const going = loading.get(ref.path)
  if (going) return going
  const started = load(ref).finally(() => loading.delete(ref.path))
  loading.set(ref.path, started)
  return started
}

async function mapLimited<T, R>(items: readonly T[], fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length)
  let next = 0
  const work = async (): Promise<void> => {
    while (next < items.length) {
      const i = next++
      out[i] = await fn(items[i])
    }
  }
  await Promise.all(Array.from({ length: Math.min(READ_AT_ONCE, items.length) }, work))
  return out
}

/** Transcripts by path, oldest file first. Unreadable ones are left out. */
export async function loadTranscripts(refs: readonly TranscriptRef[]): Promise<Transcript[]> {
  const unique = [...new Map(refs.map((r) => [r.path, r])).values()]
  const loaded = await mapLimited(unique, loadOnce)
  return loaded
    .filter((t): t is Transcript => t !== null)
    .sort((a, b) => a.bornAt - b.bornAt || (a.path < b.path ? -1 : 1))
}

/* --- finding them ----------------------------------------------------------- */

async function list(dir: string): Promise<{ name: string; isDir: boolean }[]> {
  try {
    return (await fs.readdir(dir, { withFileTypes: true })).map((e) => ({ name: e.name, isDir: e.isDirectory() }))
  } catch {
    return []
  }
}

async function subagentRefs(dir: string, projectDir: string, conversationId: string, depth = 0): Promise<TranscriptRef[]> {
  const out: TranscriptRef[] = []
  for (const { name, isDir } of await list(dir)) {
    const agentId = isDir ? null : AGENT_FILE.exec(name)?.[1]
    if (agentId) out.push({ path: join(dir, name), dir: projectDir, conversationId, agentId })
    else if (isDir && depth < MAX_DEPTH) out.push(...(await subagentRefs(join(dir, name), projectDir, conversationId, depth + 1)))
  }
  return out
}

/** Every transcript in a project dir, or only those of the conversations in `only`. */
export async function findTranscripts(dir: string, only?: ReadonlySet<string>): Promise<TranscriptRef[]> {
  const out: TranscriptRef[] = []
  const folders: string[] = []
  for (const { name, isDir } of await list(dir)) {
    const older = isDir ? null : AGENT_FILE.exec(name)
    if (older) {
      if (!only) out.push({ path: join(dir, name), dir, conversationId: null, agentId: older[1] })
      continue
    }
    const id = isDir ? name : name.endsWith('.jsonl') ? name.slice(0, -'.jsonl'.length) : ''
    if (!SAFE_ID.test(id) || (only && !only.has(id))) continue
    if (isDir) folders.push(id)
    else out.push({ path: join(dir, name), dir, conversationId: id, agentId: null })
  }
  const subs = await mapLimited(folders, (id) => subagentRefs(join(dir, id, 'subagents'), dir, id))
  return out.concat(...subs)
}

/**
 * Conversations that ran in some other folder. One pass over the project dirs
 * for all of them, as an id whose transcript was cleaned up is in none.
 */
export async function findElsewhere(projectsRoot: string, ids: ReadonlySet<string>): Promise<TranscriptRef[]> {
  if (ids.size === 0) return []
  const dirs = (await list(projectsRoot)).filter((e) => e.isDir).map((e) => join(projectsRoot, e.name))
  return (await mapLimited(dirs, (dir) => findTranscripts(dir, ids))).flat()
}

/* --- keeping the cache small -------------------------------------------------- */

const KEPT_PROJECTS = 4
const KEPT_FOR_MS = 30 * 60_000

/** When each file was last asked for, and for which project. */
const lastUse = new Map<string, { dir: string; projectId: string; at: number }>()

/**
 * Note that a project's report is about to use `refs`, having looked through
 * the folders `searched`, and forget what isn't wanted any more: files gone
 * from those folders, and ones not asked for in a while. A report that asks
 * for less for a moment (another project, sessions still loading) costs nothing.
 */
export function noteUse(projectId: string, refs: readonly TranscriptRef[], searched: ReadonlySet<string>): void {
  const now = Date.now()
  const asked = new Set<string>()
  for (const { path, dir } of refs) {
    asked.add(path)
    lastUse.set(path, { dir, projectId, at: now })
  }
  const projects = new Map<string, number>([[projectId, Infinity]])
  for (const use of lastUse.values()) projects.set(use.projectId, Math.max(projects.get(use.projectId) ?? 0, use.at))
  const kept = new Set([...projects].sort((a, b) => b[1] - a[1]).slice(0, KEPT_PROJECTS).map(([id]) => id))
  for (const [path, use] of lastUse) {
    if (asked.has(path)) continue
    if (!searched.has(use.dir) && kept.has(use.projectId) && now - use.at < KEPT_FOR_MS) continue
    lastUse.delete(path)
    cache.delete(path)
  }
}

/** Test-only: the files held. */
export const __cachedTranscripts = (): string[] => [...cache.keys()]
