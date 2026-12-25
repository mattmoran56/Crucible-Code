import { describe, expect, it } from 'vitest'
import type { VisualAgentEvent } from '../../../../src/shared/visual-agent'
import { activityOf, sessionCost } from '../../../../src/renderer/components/visual-agent/activity'
import { byGeneration, modelLabel } from '../../../../src/renderer/components/visual-agent/ModelPicker'
import { buildTranscript } from '../../../../src/renderer/components/visual-agent/transcript'
import { VISUAL_AGENT_MODELS } from '../../../../src/shared/visual-agent'

let n = 0
const ev = (body: object, threadId = 'main'): VisualAgentEvent =>
  ({ uuid: `u${n}`, seq: n++, threadId, at: '2026-10-21T09:00:00.000Z', ...body }) as VisualAgentEvent
const result = (costUsd: number | null, threadId = 'main') =>
  ev({ kind: 'result', ok: true, costUsd, durationMs: 1, usage: null, text: '' }, threadId)

describe('sessionCost', () => {
  it('takes the last running total rather than adding them up', () => {
    expect(sessionCost([result(0.1), result(0.25), result(0.4)])).toBeCloseTo(0.4)
  })

  it('adds a restarted process, whose total starts again from zero', () => {
    expect(sessionCost([result(0.1), result(0.4), result(0.05), result(0.2)])).toBeCloseTo(0.6)
  })

  it('ignores results without a cost and those of sub-agents, and is null before the first', () => {
    expect(sessionCost([])).toBeNull()
    expect(sessionCost([result(null)])).toBeNull()
    expect(sessionCost([result(0.3), result(null), result(9, 'toolu_1')])).toBeCloseTo(0.3)
  })
})

describe('activityOf', () => {
  const doing = (...events: VisualAgentEvent[]) => activityOf(buildTranscript(events).main)
  const tool = (id: string, name: string, input: object, spawnsThread = false) => ev({ kind: 'tool', id, name, input, spawnsThread })
  const back = (id: string) => ev({ kind: 'tool-result', id, ok: true, text: '' })

  it('names the tool that has not come back yet', () => {
    expect(doing(tool('a', 'Bash', { command: 'npm test' }))).toBe('Running npm test')
    expect(doing(tool('a', 'Edit', { file_path: '/repo/src/App.tsx' }))).toBe('Editing App.tsx')
    expect(doing(tool('a', 'Read', { file_path: '/a.ts' }), tool('b', 'Grep', { pattern: 'foo' }), back('b'))).toBe('Reading a.ts')
    expect(doing(tool('a', 'Task', { description: 'Audit forms' }, true))).toBe('Sub-agent: Audit forms')
    expect(doing(tool('a', 'mcp__x__y', {}))).toBe('Using mcp__x__y')
  })

  it('says it is thinking or working otherwise, whatever an earlier turn left open', () => {
    expect(doing(tool('a', 'Read', { file_path: '/a.ts' }), back('a'))).toBe('Working')
    expect(doing(ev({ kind: 'thinking', text: '' }))).toBe('Thinking')
    expect(doing(tool('a', 'Bash', { command: 'sleep 99' }), ev({ kind: 'text', role: 'user', text: 'stop, do this' }))).toBe('Working')
  })
})

describe('the model list', () => {
  it('has every current family before the CLI has reported its own', () => {
    expect(VISUAL_AGENT_MODELS.map((m) => m.label.split(' ')[0]).sort()).toEqual(['Fable', 'Haiku', 'Opus', 'Sonnet'])
    expect(byGeneration(VISUAL_AGENT_MODELS).earlier).toEqual([])
  })

  it('puts the older models of a family after the current ones', () => {
    const ids = ['claude-opus-5-5', 'claude-opus-4-8', 'claude-fable-5-2', 'claude-fable-5-1', 'claude-haiku-5-5']
    const { current, earlier } = byGeneration(ids.map((id) => ({ id, label: id, hint: '' })))
    expect(current.map((m) => m.id)).toEqual(['claude-opus-5-5', 'claude-fable-5-2', 'claude-haiku-5-5'])
    expect(earlier.map((m) => m.id)).toEqual(['claude-opus-4-8', 'claude-fable-5-1'])
  })

  it('names a model it was not told about', () => {
    expect(modelLabel('claude-opus-5-6')).toBe('Opus 5.6')
  })
})
