// What is known about one sub-agent: the model and effort it runs on, its
// type, how it runs, its totals, and every sub-agent beneath it. A strip of
// facts is always shown at the top of its sheet; the full list and the tree
// of nested agents open under "Details".

import React, { useEffect, useState } from 'react'
import { cn } from '../../lib/cn'
import type { ClaudeEffort } from '../../../shared/types'
import { ChevronRight } from './icons'
import { StatusDot, THREAD_STATUS } from './parts'
import {
  effortName,
  modelName,
  spanOf,
  subagentModel,
  subagentSpan,
  tokensOf,
  type Thread,
} from './transcript'

/** Re-renders once a second while `active`, so a running clock moves. */
function useNow(active: boolean): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!active) return
    setNow(Date.now())
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [active])
  return now
}

export interface SubagentLabels {
  /** Model id → display name (the session's model menu). */
  models?: ReadonlyMap<string, string>
  /** The effort the session itself runs on; null: the account default. */
  sessionEffort?: ClaudeEffort | null
}

const countOf = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`

/** The model as shown: what it runs on, else what was asked for. Null when neither is known. */
export const modelText = (thread: Thread, labels?: SubagentLabels): string | null => {
  const model = subagentModel(thread.info)
  return model ? modelName(model, labels?.models) : null
}

/** The effort as shown: what the call asked for, else that it is inherited. */
export const effortText = (thread: Thread, labels?: SubagentLabels): string => {
  if (thread.info.effort) return effortName(thread.info.effort)
  const session = labels?.sessionEffort
  return session ? `Inherited (${effortName(session)})` : 'Inherited'
}

/** One line with everything at a glance, for a pill's tooltip. */
export const subagentSummary = (thread: Thread, labels?: SubagentLabels): string => {
  const { info } = thread
  const span = subagentSpan(thread)
  return [
    info.agentType ?? thread.tool ?? 'sub-agent',
    modelText(thread, labels) ? `model ${modelText(thread, labels)}` : null,
    `effort ${effortText(thread, labels).toLowerCase()}`,
    info.background === null ? null : info.background ? 'background' : 'foreground',
    info.depth > 1 ? `depth ${info.depth}` : null,
    info.totalTokens !== null ? `${tokensOf(info.totalTokens)} tokens` : null,
    info.toolUses !== null ? countOf(info.toolUses, 'tool use') : null,
    span !== null ? spanOf(span) : null,
    info.descendants ? countOf(info.descendants, 'sub-agent') + ' beneath' : null,
  ]
    .filter(Boolean)
    .join(' · ')
}

function Fact({ label, value, title }: { label: string; value: string; title?: string }) {
  return (
    <span
      title={title}
      className="inline-flex max-w-full items-center gap-1 rounded border border-border bg-bg px-1.5! py-px! text-[10.5px] leading-[16px]"
    >
      <span className="text-text-muted">{label}</span>
      <span className="min-w-0 truncate font-medium text-text">{value}</span>
    </span>
  )
}

/** The strip of key facts under the sheet's title. */
export function SubagentFacts({ thread, labels }: { thread: Thread; labels?: SubagentLabels }) {
  const { info } = thread
  const now = useNow(thread.status === 'running')
  const span = subagentSpan(thread, now)
  const model = modelText(thread, labels)
  return (
    <ul aria-label="Sub-agent facts" className="mt-1.5! flex flex-wrap gap-1">
      <li className="max-w-full">
        <Fact
          label="Model"
          value={model ?? 'Not reported yet'}
          title={info.model ?? info.requestedModel ?? undefined}
        />
      </li>
      <li className="max-w-full">
        <Fact label="Effort" value={effortText(thread, labels)} />
      </li>
      {info.agentType ? (
        <li className="max-w-full">
          <Fact label="Type" value={info.agentType} />
        </li>
      ) : null}
      {info.background !== null ? (
        <li>
          <Fact label="Runs" value={info.background ? 'Background' : 'Foreground'} />
        </li>
      ) : null}
      {info.depth > 0 ? (
        <li>
          <Fact label="Depth" value={String(info.depth)} />
        </li>
      ) : null}
      {info.totalTokens !== null ? (
        <li>
          <Fact label="Tokens" value={tokensOf(info.totalTokens)} title={`${info.totalTokens.toLocaleString()} tokens`} />
        </li>
      ) : null}
      {info.toolUses !== null ? (
        <li>
          <Fact label="Tool uses" value={String(info.toolUses)} />
        </li>
      ) : null}
      {span !== null ? (
        <li>
          <Fact label="Time" value={spanOf(span)} />
        </li>
      ) : null}
    </ul>
  )
}

const whenOf = (at: string | null): string | null => {
  if (!at) return null
  const date = new Date(at)
  return Number.isFinite(date.getTime()) ? date.toLocaleString() : null
}

function Item({ term, children, mono }: { term: string; children: React.ReactNode; mono?: boolean }) {
  return (
    <>
      <dt className="text-text-muted">{term}</dt>
      <dd className={cn('min-w-0 break-words text-text', mono && 'font-mono text-[11px] [overflow-wrap:anywhere]')}>
        {children}
      </dd>
    </>
  )
}

/** Every known fact about the sub-agent, as a definition list. */
export function SubagentFactList({ thread, labels }: { thread: Thread; labels?: SubagentLabels }) {
  const { info } = thread
  const now = useNow(thread.status === 'running')
  const span = subagentSpan(thread, now)
  const asked = info.requestedModel && info.model && info.requestedModel !== info.model ? info.requestedModel : null
  const direct = thread.children.length
  return (
    <dl aria-label="Sub-agent details" className="grid grid-cols-[max-content_minmax(0,1fr)] gap-x-3 gap-y-1 text-[11.5px]">
      <Item term="Status">{THREAD_STATUS[thread.status].word}</Item>
      <Item term="Agent type">{info.agentType ?? `${thread.tool || 'sub-agent'} (default)`}</Item>
      <Item term="Model">
        {info.model ? (
          <>
            {modelName(info.model, labels?.models)} <span className="font-mono text-[11px] text-text-muted">{info.model}</span>
          </>
        ) : info.requestedModel ? (
          <>
            {modelName(info.requestedModel, labels?.models)} <span className="text-text-muted">(asked for; not reported yet)</span>
          </>
        ) : (
          <span className="text-text-muted">Not reported yet (set by its agent type, or the session's)</span>
        )}
        {asked ? <span className="block text-text-muted">Asked for: {asked}</span> : null}
      </Item>
      <Item term="Effort">
        {info.effort ? `${effortName(info.effort)} (asked for)` : effortText(thread, labels)}
      </Item>
      {info.background !== null ? (
        <Item term="Runs">{info.background ? 'In the background' : 'In the foreground'}</Item>
      ) : null}
      {info.isolation ? <Item term="Isolation">{info.isolation}</Item> : null}
      {info.name ? <Item term="Name">{info.name}</Item> : null}
      <Item term="Depth">
        {info.depth <= 1 ? '1 — started by the main agent' : `${info.depth} — started by a sub-agent`}
      </Item>
      {thread.agentId ? (
        <Item term="Agent ID" mono>
          {thread.agentId}
        </Item>
      ) : null}
      <Item term="Tool call" mono>
        {thread.id}
      </Item>
      {whenOf(info.startedAt) ? <Item term="Started">{whenOf(info.startedAt)}</Item> : null}
      {whenOf(info.endedAt) ? <Item term="Ended">{whenOf(info.endedAt)}</Item> : null}
      {span !== null ? <Item term="Time">{spanOf(span)}</Item> : null}
      {info.totalTokens !== null ? (
        <Item term="Tokens">{info.totalTokens.toLocaleString()}</Item>
      ) : null}
      {info.usage ? (
        <Item term="Token split">
          {tokensOf(info.usage.input)} in · {tokensOf(info.usage.output)} out · {tokensOf(info.usage.cacheRead)} cache read ·{' '}
          {tokensOf(info.usage.cacheWrite)} cache write
        </Item>
      ) : null}
      {info.toolUses !== null ? <Item term="Tool uses">{info.toolUses}</Item> : null}
      {info.lastTool ? (
        <Item term="Last tool" mono>
          {info.lastTool}
        </Item>
      ) : null}
      <Item term="Steps">{thread.steps}</Item>
      <Item term="Sub-agents">
        {direct === 0 ? 'None' : `${direct} direct${info.descendants > direct ? `, ${info.descendants} in all` : ''}`}
      </Item>
      {info.outputFile ? (
        <Item term="Output file" mono>
          {info.outputFile}
        </Item>
      ) : null}
      {info.description ? <Item term="Description">{info.description}</Item> : null}
      {info.prompt ? (
        <Item term="Prompt">
          <pre className="max-h-48 overflow-auto whitespace-pre-wrap rounded border border-border bg-bg-secondary p-2! font-mono text-[11px] leading-relaxed text-text">
            {info.prompt}
          </pre>
        </Item>
      ) : null}
      {info.summary ? <Item term="Outcome">{info.summary}</Item> : null}
    </dl>
  )
}

/** Every sub-agent beneath `ids`, nested, each with its model, effort and totals. */
export function SubagentTree({
  ids,
  threads,
  labels,
  onOpen,
  path = [],
}: {
  ids: readonly string[]
  threads: Map<string, Thread>
  labels?: SubagentLabels
  /** Opens a sub-agent, given the path to it from the first level of `ids`. */
  onOpen: (path: string[]) => void
  path?: string[]
}) {
  if (!ids.length) return null
  return (
    <ul className={cn('flex flex-col gap-0.5', path.length > 0 && 'ml-2! border-l border-border pl-2!')}>
      {ids.map((id) => {
        const thread = threads.get(id)
        if (!thread) return null
        const here = [...path, id]
        const model = modelText(thread, labels)
        const span = subagentSpan(thread)
        return (
          <li key={id}>
            <button
              type="button"
              onClick={() => onOpen(here)}
              title={subagentSummary(thread, labels)}
              className="flex w-full min-w-0 items-center gap-1.5 rounded px-1! py-0.5! text-left text-[11.5px] text-text-muted hover:bg-bg-secondary hover:text-text focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <StatusDot status={thread.status} />
              <span className="shrink-0 font-mono text-text">{thread.info.agentType ?? (thread.tool || 'subagent')}</span>
              <span className="min-w-0 flex-1 truncate">{thread.brief}</span>
              {model ? <span className="shrink-0 font-mono text-[10.5px]">{model}</span> : null}
              {thread.info.effort ? <span className="shrink-0 text-[10.5px]">{effortName(thread.info.effort)}</span> : null}
              {thread.info.totalTokens !== null ? (
                <span className="shrink-0 tabular-nums text-[10.5px]">{tokensOf(thread.info.totalTokens)} tok</span>
              ) : null}
              {span !== null ? <span className="shrink-0 tabular-nums text-[10.5px]">{spanOf(span)}</span> : null}
            </button>
            <SubagentTree ids={thread.children} threads={threads} labels={labels} onOpen={onOpen} path={here} />
          </li>
        )
      })}
    </ul>
  )
}

/** The facts strip plus a fold with the full list and the tree beneath it. */
export function SubagentDetails({
  thread,
  threads,
  labels,
  onOpenDescendant,
}: {
  thread: Thread
  threads: Map<string, Thread>
  labels?: SubagentLabels
  /** Opens a sub-agent beneath this one, given the path to it from here. */
  onOpenDescendant: (path: string[]) => void
}) {
  const [open, setOpen] = useState(false)
  const panelId = `subagent-details-${thread.id}`
  return (
    <div>
      <SubagentFacts thread={thread} labels={labels} />
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((was) => !was)}
        className="mt-1! flex items-center gap-1 rounded px-1! text-[11px] text-text-muted hover:text-text focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        <ChevronRight size={10} className={cn('transition-transform motion-reduce:transition-none', open && 'rotate-90')} />
        {open ? 'Hide details' : 'Details'}
        {thread.info.descendants ? ` · ${countOf(thread.info.descendants, 'sub-agent')} beneath` : ''}
      </button>
      {open ? (
        <div id={panelId} className="mt-1.5! flex max-h-[45vh] flex-col gap-3 overflow-y-auto pr-1!">
          {thread.children.length ? (
            <section aria-label="Sub-agents beneath this one">
              <h3 className="mb-1! text-[10px] font-semibold uppercase tracking-[0.08em] text-text-muted">Agent tree</h3>
              <SubagentTree ids={thread.children} threads={threads} labels={labels} onOpen={onOpenDescendant} />
            </section>
          ) : null}
          <SubagentFactList thread={thread} labels={labels} />
        </div>
      ) : null}
    </div>
  )
}
