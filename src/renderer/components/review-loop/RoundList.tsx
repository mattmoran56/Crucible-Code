import React from 'react'
import type {
  ReviewLoopDecision,
  ReviewLoopIssue,
  ReviewLoopRound,
  ReviewLoopState,
  ReviewLoopTriagedIssue,
} from '../../../shared/types'
import { Badge, Banner, Spinner, type Tone } from '../ui'
import { Disclosure } from './Disclosure'
import { PhaseColumns } from './PhaseColumns'
import { RoundHeading } from './RoundHeading'

/** Lite and Pro: one block per round, newest first. Only the round in progress starts open. */
export function RoundList({ state, sessionName }: { state: ReviewLoopState; sessionName: string }) {
  const running = state.status === 'running'
  const last = state.rounds.length - 1
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3">
      {running && state.rounds.length === 0 ? (
        <p className="flex items-center gap-2 text-sm text-text-muted">
          <Spinner /> Starting the first round
        </p>
      ) : null}
      {state.rounds
        .map((round, i) => {
          const active = running && i === last
          return (
            <Disclosure
              key={round.index}
              open={active || !!round.errorMessage}
              boxed
              heading={<RoundHeading round={round} active={active} />}
            >
              <RoundBody round={round} sessionId={state.sessionId} sessionName={sessionName} />
            </Disclosure>
          )
        })
        .reverse()}
    </div>
  )
}

function RoundBody({
  round,
  sessionId,
  sessionName,
}: {
  round: ReviewLoopRound
  sessionId: string
  sessionName: string
}) {
  // Findings start undecided and are replaced one by one as triage rules on them.
  const triaged = new Map(round.triaged.map((t) => [t.id, t]))
  const issues = [
    ...round.rawIssues.map((issue) => triaged.get(issue.id) ?? issue),
    ...round.triaged.filter((t) => !round.rawIssues.some((issue) => issue.id === t.id)),
  ]
  return (
    <div className="flex flex-col gap-3 p-3">
      {round.errorMessage ? <Banner tone="danger">{round.errorMessage}</Banner> : null}
      <PhaseColumns round={round} sessionId={sessionId} sessionName={sessionName} />
      {issues.length > 0 ? (
        <ul aria-label="Findings" className="flex flex-col divide-y divide-border">
          {issues.map((issue) => (
            <IssueRow key={issue.id} issue={issue} />
          ))}
        </ul>
      ) : null}
      {round.log.length > 0 ? (
        <Disclosure heading={<span className="text-xs text-text-muted">Log</span>}>
          <pre className="max-h-40 overflow-y-auto whitespace-pre-wrap break-words py-1 pl-5 font-mono text-xs text-text-muted">
            {round.log.join('\n')}
          </pre>
        </Disclosure>
      ) : null}
    </div>
  )
}

const DECISION: Record<ReviewLoopDecision, { word: string; tone: Tone }> = {
  fix: { word: 'Fix', tone: 'success' },
  skip: { word: 'Skip', tone: 'neutral' },
  defer: { word: 'Defer', tone: 'neutral' },
  noop: { word: 'No change', tone: 'neutral' },
}

function IssueRow({ issue }: { issue: ReviewLoopIssue | ReviewLoopTriagedIssue }) {
  const ruling = 'decision' in issue ? issue : null
  const fileName = issue.file?.split('/').pop()
  return (
    <li className="flex items-start gap-3 py-2 first:pt-0 last:pb-0">
      <span className="flex w-18 shrink-0 pt-px">
        {ruling ? (
          <Badge tone={DECISION[ruling.decision].tone}>{DECISION[ruling.decision].word}</Badge>
        ) : (
          <Badge>Undecided</Badge>
        )}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline gap-3">
          <span className="min-w-0 flex-1 text-sm text-text">{issue.title}</span>
          {fileName ? (
            <span className="max-w-1/2 shrink-0 truncate font-mono text-xs text-text-muted" title={issue.file}>
              {fileName}
              {issue.line ? `:${issue.line}` : ''}
            </span>
          ) : null}
        </div>
        <p className="mt-0.5 text-xs text-text-muted">{ruling?.justification || issue.description}</p>
      </div>
    </li>
  )
}
