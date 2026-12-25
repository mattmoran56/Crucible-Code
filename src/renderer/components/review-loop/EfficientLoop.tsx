import React from 'react'
import type { ReviewLoopState } from '../../../shared/types'
import { Disclosure } from './Disclosure'
import { LoopTerminal, OutputPane, PaneMessage, PhaseBadge, Transcript } from './PhaseColumns'
import { RoundHeading } from './RoundHeading'

/** Efficient: a fresh review per round on the left, the one worker that fixes them on the right. */
export function EfficientLoop({ state, sessionName }: { state: ReviewLoopState; sessionName: string }) {
  const running = state.status === 'running'
  const working = running && (state.currentPhase === 'triage' || state.currentPhase === 'fix')
  const newest = state.rounds.length - 1
  return (
    <div className="flex min-h-0 flex-1 flex-wrap gap-3 overflow-y-auto p-3">
      <OutputPane title="Reviews" className="min-h-60 grow-[2] basis-60">
        {state.rounds.length === 0 ? (
          <PaneMessage>{running ? 'Starting the first review' : 'No reviews ran'}</PaneMessage>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-2">
            {state.rounds
              .map((round, i) => {
                const review = round.phaseSlots.find((s) => s.phase === 'review')
                return (
                  <Disclosure
                    key={round.index}
                    open={running && i === newest}
                    boxed
                    heading={
                      <>
                        <RoundHeading round={round} active />
                        {review && review.status !== 'completed' ? <PhaseBadge status={review.status} /> : null}
                      </>
                    }
                  >
                    <div className="flex max-h-72 flex-col">
                      <Transcript lines={review?.transcript ?? []} error={review?.errorMessage} />
                    </div>
                  </Disclosure>
                )
              })
              .reverse()}
          </div>
        )}
      </OutputPane>
      <OutputPane
        title="Worker"
        trailing={working ? <PhaseBadge status="running" /> : null}
        className="min-h-80 grow-[3] basis-80"
      >
        {state.persistentTerminalId ? (
          <LoopTerminal
            terminalId={state.persistentTerminalId}
            tabId={state.persistentTabId}
            sessionId={state.sessionId}
            sessionName={sessionName}
          />
        ) : (
          <PaneMessage>{running ? 'Waiting for the first review' : 'The worker never started'}</PaneMessage>
        )}
      </OutputPane>
    </div>
  )
}
