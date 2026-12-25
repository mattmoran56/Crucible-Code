// What is known about one sub-agent: the model and effort it runs on, its
// type, how it runs, its totals, and every sub-agent beneath it. The key facts
// are always shown at the top of its sheet; the full list and the tree of
// nested agents open under "Details".

import React, { useState } from 'react'
import { useNow } from '../../hooks/useNow'
import { cn } from '../../lib/cn'
import { absoluteTime } from '../../lib/time'
import type { ClaudeEffort } from '../../../shared/types'
import { Button, Pressable, SectionLabel, StatusDot } from '../ui'
import { ChevronRightIcon } from '../ui/icons'
import { THREAD_STATUS } from './status'
import {
  effortName,
  modelName,
  spanOf,
  subagentModel,
  subagentSpan,
  tokensOf,
  type Thread,
} from './transcript'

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

/** One line with everything at a glance, for a tooltip. */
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

/** The key facts under the sheet's title. */
export function SubagentFacts({ thread, labels }: { thread: Thread; labels?: SubagentLabels }) {
  const { info } = thread
  const now = useNow(1000, thread.status === 'running')
  const span = subagentSpan(thread, now)
  const facts: { label: string; value: string | null; title?: string }[] = [
    { label: 'Model', value: modelText(thread, labels), title: info.model ?? info.requestedModel ?? undefined },
    { label: 'Effort', value: effortText(thread, labels) },
    { label: 'Type', value: info.agentType },
    { label: 'Runs', value: info.background === null ? null : info.background ? 'Background' : 'Foreground' },
    { label: 'Depth', value: info.depth > 1 ? String(info.depth) : null },
    {
      label: 'Tokens',
      value: info.totalTokens === null ? null : tokensOf(info.totalTokens),
      title: info.totalTokens === null ? undefined : info.totalTokens.toLocaleString(),
    },
    { label: 'Tool uses', value: info.toolUses === null ? null : String(info.toolUses) },
    { label: 'Time', value: span === null ? null : spanOf(span) },
  ]
  return (
    <ul aria-label="Sub-agent facts" className="flex flex-wrap gap-x-4 gap-y-0.5 text-xs">
      {facts.map(({ label, value, title }) =>
        value ? (
          <li key={label} title={title} className="flex max-w-full gap-1">
            <span className="text-text-muted">{label}</span>
            <span className="min-w-0 truncate tabular-nums text-text">{value}</span>
          </li>
        ) : null
      )}
    </ul>
  )
}

function Item({ term, children, mono }: { term: string; children: React.ReactNode; mono?: boolean }) {
  return (
    <>
      <dt className="text-text-muted">{term}</dt>
      <dd className={cn('min-w-0 break-words text-text', mono && 'font-mono text-xs [overflow-wrap:anywhere]')}>
        {children}
      </dd>
    </>
  )
}

/** Every known fact about the sub-agent, as a definition list. */
export function SubagentFactList({ thread, labels }: { thread: Thread; labels?: SubagentLabels }) {
  const { info } = thread
  const now = useNow(1000, thread.status === 'running')
  const span = subagentSpan(thread, now)
  const asked = info.requestedModel && info.model && info.requestedModel !== info.model ? info.requestedModel : null
  const direct = thread.children.length
  return (
    <dl aria-label="Sub-agent details" className="grid grid-cols-[max-content_minmax(0,1fr)] gap-x-3 gap-y-1 text-sm">
      <Item term="Status">{THREAD_STATUS[thread.status].word}</Item>
      <Item term="Agent type">{info.agentType ?? `${thread.tool || 'sub-agent'} (default)`}</Item>
      <Item term="Model">
        {info.model ? (
          <>
            {modelName(info.model, labels?.models)} <span className="font-mono text-xs text-text-muted">{info.model}</span>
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
      {info.startedAt ? <Item term="Started">{absoluteTime(info.startedAt)}</Item> : null}
      {info.endedAt ? <Item term="Ended">{absoluteTime(info.endedAt)}</Item> : null}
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
          <pre className="max-h-48 overflow-auto whitespace-pre-wrap rounded-md border border-border bg-bg-secondary p-2 font-mono text-xs leading-relaxed text-text">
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
    <ul className={cn('flex flex-col gap-0.5', path.length > 0 && 'ml-2 border-l border-border pl-2')}>
      {ids.map((id) => {
        const thread = threads.get(id)
        if (!thread) return null
        const here = [...path, id]
        const model = modelText(thread, labels)
        const span = subagentSpan(thread)
        return (
          <li key={id}>
            <Pressable
              onClick={() => onOpen(here)}
              title={subagentSummary(thread, labels)}
              className="flex w-full min-w-0 items-center gap-2 px-1 py-0.5 text-sm text-text hover:bg-hover"
            >
              <StatusDot tone={THREAD_STATUS[thread.status].tone} pulse={thread.status === 'running'} label={THREAD_STATUS[thread.status].word} />
              <span className="min-w-0 flex-1 truncate">{thread.brief || thread.info.agentType || thread.tool || 'Sub-agent'}</span>
              <span className="shrink-0 text-xs tabular-nums text-text-muted">
                {[model, thread.info.totalTokens === null ? null : `${tokensOf(thread.info.totalTokens)} tokens`, span === null ? null : spanOf(span)]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
            </Pressable>
            <SubagentTree ids={thread.children} threads={threads} labels={labels} onOpen={onOpen} path={here} />
          </li>
        )
      })}
    </ul>
  )
}

/** The key facts plus a fold with the full list and the tree beneath it. */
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
      <Button
        variant="ghost"
        size="sm"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((was) => !was)}
        className="-ml-2 mt-1"
      >
        <ChevronRightIcon size={12} className={cn('transition-transform', open && 'rotate-90')} />
        {open ? 'Hide details' : 'Details'}
        {thread.info.descendants ? ` · ${countOf(thread.info.descendants, 'sub-agent')} beneath` : ''}
      </Button>
      {open ? (
        <div id={panelId} className="mt-1.5 flex max-h-[45vh] flex-col gap-3 overflow-y-auto pr-1">
          {thread.children.length ? (
            <section aria-label="Sub-agents beneath this one">
              <SectionLabel className="mb-1">Beneath this one</SectionLabel>
              <SubagentTree ids={thread.children} threads={threads} labels={labels} onOpen={onOpenDescendant} />
            </section>
          ) : null}
          <SubagentFactList thread={thread} labels={labels} />
        </div>
      ) : null}
    </div>
  )
}
