// A permission request or a question, and its answers. While the turn is
// stopped on it, it is the most prominent thing in the log; once settled it
// folds to one line.

import React, { useState } from 'react'
import type { VisualAgentAskDecision } from '../../../shared/visual-agent'
import { cn } from '../../lib/cn'
import { Badge, Button, Pressable, TextInput } from '../ui'
import { CheckIcon, CommentIcon, KeyIcon } from '../ui/icons'
import { oneLine, toolDigest, type AskEvent, type AskResultEvent } from './transcript'

export interface AskQuestion {
  question: string
  header: string
  multiSelect: boolean
  options: { label: string; description: string }[]
}

/** The questions an AskUserQuestion call carries, or null for any other tool. */
export const questionsOf = (event: AskEvent): AskQuestion[] | null => {
  if (event.tool !== 'AskUserQuestion') return null
  const input = event.input as { questions?: unknown } | null
  if (!input || !Array.isArray(input.questions)) return null
  return input.questions.flatMap((q): AskQuestion[] => {
    if (!q || typeof q !== 'object') return []
    const held = q as Record<string, unknown>
    if (typeof held.question !== 'string') return []
    const options = Array.isArray(held.options)
      ? held.options.flatMap((o) => {
          if (typeof o === 'string') return [{ label: o, description: '' }]
          if (!o || typeof o !== 'object') return []
          const opt = o as Record<string, unknown>
          return typeof opt.label === 'string'
            ? [{ label: opt.label, description: typeof opt.description === 'string' ? opt.description : '' }]
            : []
        })
      : []
    return [
      {
        question: held.question,
        header: typeof held.header === 'string' ? held.header : '',
        multiSelect: held.multiSelect === true,
        options,
      },
    ]
  })
}

export type AskDecide = (id: string, decision: VisualAgentAskDecision, answers?: Record<string, string>) => void

const DECIDED_WORD: Record<VisualAgentAskDecision, string> = {
  allow: 'Allowed once',
  always: 'Always allowed',
  deny: 'Denied',
}

export function AskCard({
  event,
  decided,
  pending,
  busy = false,
  onDecide,
}: {
  event: AskEvent
  decided: AskResultEvent | null
  /** Whether the question can still be answered. */
  pending: boolean
  /** An answer is in flight. */
  busy?: boolean
  onDecide?: AskDecide
}) {
  const questions = questionsOf(event)
  const digest = questions ? '' : oneLine(toolDigest(event.input), 200)
  const Icon = questions ? CommentIcon : KeyIcon

  if (!pending) {
    const decision = decided?.decision
    return (
      <div className="flex min-h-7 items-center gap-2 text-sm text-text-muted">
        <Icon size={12} />
        <span className="shrink-0 font-medium text-text">{questions ? 'Question' : `Permission for ${event.tool}`}</span>
        <span className={cn('min-w-0 truncate', !questions && 'font-mono text-xs')}>
          {questions ? questions.map((q) => q.question).join(' ') : digest || event.description}
        </span>
        <Badge className="ml-auto" tone={decision === 'deny' ? 'danger' : 'neutral'}>
          {!decision ? 'Not answered' : questions && decision !== 'deny' ? 'Answered' : DECIDED_WORD[decision]}
        </Badge>
      </div>
    )
  }

  return (
    <div
      role="group"
      aria-label={`Permission request for ${event.tool}`}
      className="flex w-full flex-col gap-2 rounded-lg border border-warning-border bg-warning-subtle p-3 text-sm text-text"
    >
      <p className="flex items-center gap-2 text-base font-semibold">
        <Icon className="text-warning" />
        {questions ? 'Claude has a question for you' : `Allow Claude to use ${event.tool}?`}
      </p>
      {event.description && !questions ? <p>{event.description}</p> : null}
      {digest ? (
        <pre className="max-h-48 overflow-auto whitespace-pre-wrap break-words rounded-md border border-border bg-bg px-3 py-2 font-mono text-xs">
          {digest}
        </pre>
      ) : null}
      {event.reason ? <p className="text-text-muted">{event.reason}</p> : null}

      {questions ? (
        <QuestionForm
          questions={questions}
          enabled={!!onDecide && !busy}
          onSubmit={(answers) => onDecide?.(event.id, 'allow', answers)}
          onDeny={() => onDecide?.(event.id, 'deny')}
        />
      ) : onDecide ? (
        <div className="mt-1 flex flex-wrap items-center gap-2">
          <Button disabled={busy} onClick={() => onDecide(event.id, 'allow')}>
            Allow once
          </Button>
          {event.canAlwaysAllow ? (
            <Button variant="secondary" disabled={busy} onClick={() => onDecide(event.id, 'always')}>
              Always allow
            </Button>
          ) : null}
          <Button variant="ghost" disabled={busy} onClick={() => onDecide(event.id, 'deny')}>
            Deny
          </Button>
        </div>
      ) : null}
    </div>
  )
}

function QuestionForm({
  questions,
  enabled,
  onSubmit,
  onDeny,
}: {
  questions: AskQuestion[]
  enabled: boolean
  onSubmit: (answers: Record<string, string>) => void
  onDeny: () => void
}) {
  const [picked, setPicked] = useState<Record<string, string[]>>({})
  const [other, setOther] = useState<Record<string, string>>({})

  const toggle = (q: AskQuestion, label: string): void =>
    setPicked((was) => {
      const held = was[q.question] ?? []
      const next = !q.multiSelect ? [label] : held.includes(label) ? held.filter((l) => l !== label) : [...held, label]
      return { ...was, [q.question]: next }
    })

  const answerOf = (q: AskQuestion): string => {
    const own = other[q.question]?.trim()
    return [...(picked[q.question] ?? []), ...(own ? [own] : [])].join(', ')
  }

  return (
    <div className="flex flex-col gap-4">
      {questions.map((q) => (
        <fieldset key={q.question} disabled={!enabled} className="flex flex-col gap-2">
          <legend className="mb-2 font-medium">
            {q.question}
            {q.header ? <Badge className="ml-2">{q.header}</Badge> : null}
          </legend>
          <div className="flex flex-col gap-1" role={q.multiSelect ? 'group' : 'radiogroup'} aria-label={q.question}>
            {q.options.map((opt) => {
              const on = (picked[q.question] ?? []).includes(opt.label)
              return (
                <Pressable
                  key={opt.label}
                  role={q.multiSelect ? 'checkbox' : 'radio'}
                  aria-checked={on}
                  onClick={() => toggle(q, opt.label)}
                  className={cn(
                    'flex w-full items-start gap-2 rounded-md border bg-bg px-3 py-1.5',
                    on ? 'border-accent' : 'border-border-strong enabled:hover:bg-bg-secondary'
                  )}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">{opt.label}</span>
                    {opt.description ? <span className="block text-xs text-text-muted">{opt.description}</span> : null}
                  </span>
                  <CheckIcon className={cn('mt-0.5 text-accent', !on && 'invisible')} />
                </Pressable>
              )
            })}
          </div>
          <TextInput
            placeholder="Something else…"
            aria-label={`Other answer to: ${q.question}`}
            value={other[q.question] ?? ''}
            onChange={(e) => setOther((was) => ({ ...was, [q.question]: e.target.value }))}
          />
        </fieldset>
      ))}
      <div className="flex items-center gap-2">
        <Button
          disabled={!enabled || questions.some((q) => answerOf(q) === '')}
          onClick={() => onSubmit(Object.fromEntries(questions.map((q) => [q.question, answerOf(q)])))}
        >
          {questions.length === 1 ? 'Send answer' : 'Send answers'}
        </Button>
        <Button variant="ghost" disabled={!enabled} onClick={onDeny}>
          Decline
        </Button>
      </div>
    </div>
  )
}
