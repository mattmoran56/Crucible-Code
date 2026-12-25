import { describe, expect, it, vi } from 'vitest'

vi.mock('../../../src/main/services/terminal.service', () => ({
  AUTO_PERMISSION_MODE_ARGS: [],
}))

import {
  conversationIdIn,
  lineReader,
  normalise,
  partialDeltaIn,
  permissionRequestIn,
  rateLimitsIn,
  resultSpendIn,
  usageIn,
  assistantMessageIdIn,
  controlResponseIn,
  modelsIn,
  type NormaliseContext,
} from '../../../src/main/services/visual-agent/normalise'
import {
  agentArgv,
  localOrchestratorSystemPrompt,
  appendedSystemPrompt,
  forkArgv,
  interruptFrame,
  isValidModel,
  permissionResponseFrame,
  questionAnswerFrame,
  resolveModel,
  setModelFrame,
  sideQuestionPreamble,
  userMessageFrame,
} from '../../../src/main/services/visual-agent/launch'
import { parseSubagentRelay, subagentRelayText } from '../../../src/shared/visual-agent'

const SID = '14b03bfe-3bf5-4a09-adb1-896839d8a45d'

const ctx = (over: Partial<NormaliseContext> = {}): NormaliseContext => {
  let n = 0
  return { seq: 0, fallbackId: () => `fb-${n++}`, now: () => '2026-10-21T00:00:00.000Z', lastSession: null, ...over }
}

// Lines shaped like real Claude Code 2.1.306 output (trimmed).
const INIT = {
  type: 'system',
  subtype: 'init',
  cwd: '/wt',
  session_id: SID,
  tools: ['Task', 'Bash', 'Read'],
  mcp_servers: [
    { name: 'notion', status: 'connected' },
    { name: 'broken', status: 'failed' },
    { name: 'gmail', status: 'needs-auth' },
  ],
  model: 'claude-haiku-5-5',
  permissionMode: 'auto',
  uuid: 'init-uuid',
}
const COMMANDS_CHANGED = { type: 'system', subtype: 'commands_changed', commands: [], session_id: 'never-persisted', uuid: 'cc' }
const ASSISTANT_TEXT = {
  type: 'assistant',
  message: {
    model: 'claude-haiku-5-5',
    id: 'msg_011CgFFMkqpmchVUTazqyMKR',
    type: 'message',
    role: 'assistant',
    content: [{ type: 'text', text: 'Hi! What can I help you with today?' }],
    usage: { input_tokens: 2, cache_creation_input_tokens: 11648, cache_read_input_tokens: 12693, output_tokens: 14 },
  },
  parent_tool_use_id: null,
  session_id: SID,
  uuid: 'a-uuid',
  timestamp: '2026-10-21T10:46:31.997Z',
}
const ASSISTANT_TOOL = {
  type: 'assistant',
  message: {
    id: 'msg_tool',
    role: 'assistant',
    content: [
      { type: 'thinking', thinking: 'Let me look.' },
      { type: 'tool_use', id: 'toolu_017o', name: 'Bash', input: { command: 'touch probe.txt' } },
      { type: 'tool_use', id: 'toolu_task', name: 'Task', input: { description: 'explore' } },
    ],
  },
  parent_tool_use_id: null,
  session_id: SID,
  uuid: 't-uuid',
}
const TOOL_RESULT = {
  type: 'user',
  message: {
    role: 'user',
    content: [{ tool_use_id: 'toolu_017o', type: 'tool_result', content: '(Bash completed with no output)', is_error: false }],
  },
  parent_tool_use_id: null,
  session_id: SID,
  uuid: 'r-uuid',
}
const SUBAGENT = {
  type: 'assistant',
  message: { id: 'msg_sub', role: 'assistant', content: [{ type: 'text', text: 'Searching src/' }] },
  parent_tool_use_id: 'toolu_task',
  session_id: SID,
  uuid: 's-uuid',
}
const RESULT = {
  type: 'result',
  subtype: 'success',
  is_error: false,
  duration_ms: 3456,
  total_cost_usd: 0.0024,
  result: 'Hi!',
  usage: { input_tokens: 2, cache_creation_input_tokens: 11648, cache_read_input_tokens: 12693, output_tokens: 14 },
  session_id: SID,
  uuid: 'res-uuid',
}
const CAN_USE_TOOL = {
  type: 'control_request',
  request_id: 'req-1',
  request: {
    subtype: 'can_use_tool',
    tool_name: 'Bash',
    input: { command: 'git push' },
    tool_use_id: 'toolu_push',
    description: '\u001b[33mPush the branch\u001b[0m',
    decision_reason: 'Pushing affects shared state',
    permission_suggestions: [
      { type: 'addRules', behavior: 'allow', destination: 'localSettings', rules: [{ toolName: 'Bash', ruleContent: 'git push:*' }] },
      { type: 'setMode', mode: 'acceptEdits', destination: 'session' },
    ],
  },
}
const DELTA = {
  type: 'stream_event',
  event: { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'Hi!' } },
  session_id: SID,
  parent_tool_use_id: null,
  uuid: 'd1',
  api_message_id: 'msg_011CgFFMkqpmchVUTazqyMKR',
}

describe('normalise', () => {
  it('maps system/init to a session event with failed MCP servers only', () => {
    const [e] = normalise(INIT, ctx())
    expect(e).toMatchObject({
      kind: 'session',
      claudeSessionId: SID,
      model: 'claude-haiku-5-5',
      cwd: '/wt',
      tools: ['Task', 'Bash', 'Read'],
      mcpFailed: ['broken'],
      threadId: 'main',
      seq: 0,
    })
  })

  it('emits a session event only when the session/model changes (init repeats per turn)', () => {
    const c = ctx()
    expect(normalise(INIT, c)).toHaveLength(1)
    expect(normalise(INIT, c)).toHaveLength(0)
    expect(normalise({ ...INIT, model: 'claude-sonnet-5-5' }, c)).toHaveLength(1)
  })

  it('ignores system/commands_changed — for events and for the session id', () => {
    expect(normalise(COMMANDS_CHANGED, ctx())).toEqual([])
    expect(conversationIdIn(COMMANDS_CHANGED)).toBeNull()
    expect(conversationIdIn(INIT)).toBe(SID)
    expect(conversationIdIn(ASSISTANT_TEXT)).toBe(SID)
    expect(conversationIdIn(RESULT)).toBe(SID)
    expect(conversationIdIn(TOOL_RESULT)).toBe(SID)
  })

  it('maps assistant text, using the line timestamp', () => {
    const [e] = normalise(ASSISTANT_TEXT, ctx())
    expect(e).toMatchObject({ kind: 'text', role: 'assistant', text: 'Hi! What can I help you with today?', at: '2026-10-21T10:46:31.997Z', uuid: 'a-uuid' })
  })

  it('maps thinking + tool_use blocks into separate events with distinct uuids', () => {
    const events = normalise(ASSISTANT_TOOL, ctx())
    expect(events.map((e) => e.kind)).toEqual(['thinking', 'tool', 'tool'])
    expect(events[1]).toMatchObject({ kind: 'tool', id: 'toolu_017o', name: 'Bash', input: { command: 'touch probe.txt' }, spawnsThread: false })
    expect(events[2]).toMatchObject({ kind: 'tool', name: 'Task', spawnsThread: true })
    expect(new Set(events.map((e) => e.uuid)).size).toBe(3)
    expect(events.map((e) => e.seq)).toEqual([0, 1, 2])
  })

  it('maps a user tool_result', () => {
    const [e] = normalise(TOOL_RESULT, ctx())
    expect(e).toMatchObject({ kind: 'tool-result', id: 'toolu_017o', ok: true, text: '(Bash completed with no output)' })
    const [err] = normalise(
      { ...TOOL_RESULT, message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'x', is_error: true, content: [{ type: 'text', text: 'boom' }] }] } },
      ctx()
    )
    expect(err).toMatchObject({ ok: false, text: 'boom' })
  })

  it('threads sub-agent messages under parent_tool_use_id', () => {
    const [e] = normalise(SUBAGENT, ctx())
    expect(e).toMatchObject({ kind: 'text', threadId: 'toolu_task' })
  })

  it('maps background task start and end to task events, keyed by the spawning call', () => {
    const started = { type: 'system', subtype: 'task_started', task_id: 'a63', tool_use_id: 'toolu_bg', task_type: 'local_agent', uuid: 't1' }
    expect(normalise(started, ctx())).toEqual([
      expect.objectContaining({ kind: 'task', toolUseId: 'toolu_bg', taskId: 'a63', status: 'running', threadId: 'main' }),
    ])
    for (const status of ['completed', 'failed', 'stopped']) {
      const [e] = normalise({ type: 'system', subtype: 'task_notification', task_id: 'a63', tool_use_id: 'toolu_bg', status }, ctx())
      expect(e).toMatchObject({ kind: 'task', toolUseId: 'toolu_bg', status })
    }
    expect(normalise({ type: 'system', subtype: 'task_notification', task_id: 'a63', status: 'completed' }, ctx())).toEqual([])
    expect(normalise({ type: 'system', subtype: 'task_notification', task_id: 'a63', tool_use_id: 'x', status: 'odd' }, ctx())).toEqual([])
    expect(normalise({ type: 'system', subtype: 'task_updated', task_id: 'a63', patch: { status: 'completed' } }, ctx())).toEqual([])
  })

  describe('sub-agent metadata', () => {
    // Shapes captured from Claude Code 2.1 stream-json.
    it('reads type, background and spawn depth from task_started', () => {
      const line = {
        type: 'system', subtype: 'task_started', task_id: 'a70', tool_use_id: 'toolu_n', description: 'nested probe',
        subagent_type: 'general-purpose', is_backgrounded: true, spawn_depth: 2, task_type: 'local_agent', uuid: 't1',
      }
      const events = normalise(line, ctx())
      expect(events).toHaveLength(2)
      expect(events[1]).toMatchObject({
        kind: 'agent-info',
        toolUseId: 'toolu_n',
        info: { agentType: 'general-purpose', background: true, depth: 2 },
      })
      expect(events[0]!.uuid).not.toBe(events[1]!.uuid)
    })

    it('dates a line by when the CLI wrote it', () => {
      const [e] = normalise(
        { type: 'system', subtype: 'task_notification', task_id: 'a70', tool_use_id: 'toolu_n', status: 'completed', written_at: '2026-12-02T14:56:41.914Z' },
        ctx()
      )
      expect(e!.at).toBe('2026-12-02T14:56:41.914Z')
    })

    it('reads running totals and the last tool from task_progress', () => {
      const [e] = normalise(
        {
          type: 'system', subtype: 'task_progress', task_id: 'a70', tool_use_id: 'toolu_n', subagent_type: 'general-purpose',
          usage: { total_tokens: 25790, tool_uses: 1, duration_ms: 1101 }, last_tool_name: 'Agent', uuid: 'p1',
        },
        ctx()
      )
      expect(e).toMatchObject({
        kind: 'agent-info',
        toolUseId: 'toolu_n',
        info: { totalTokens: 25790, toolUses: 1, durationMs: 1101, lastTool: 'Agent' },
      })
      expect(normalise({ type: 'system', subtype: 'task_progress', task_id: 'a70', usage: {} }, ctx())).toEqual([])
    })

    it('reads the summary, output file and totals from task_notification', () => {
      const events = normalise(
        {
          type: 'system', subtype: 'task_notification', task_id: 'a70', tool_use_id: 'toolu_n', status: 'completed',
          output_file: '/tmp/tasks/a70.output', summary: 'pong', usage: { total_tokens: 15831, tool_uses: 0, duration_ms: 973 },
        },
        ctx()
      )
      expect(events.map((e) => e.kind)).toEqual(['task', 'agent-info'])
      expect(events[1]).toMatchObject({
        info: { summary: 'pong', outputFile: '/tmp/tasks/a70.output', totalTokens: 15831, toolUses: 0, durationMs: 973 },
      })
    })

    it('reads the resolved model and totals from the Agent tool_use_result', () => {
      const events = normalise(
        {
          type: 'user',
          parent_tool_use_id: null,
          message: { role: 'user', content: [{ tool_use_id: 'toolu_s', type: 'tool_result', content: [{ type: 'text', text: 'pong' }] }] },
          tool_use_result: {
            status: 'completed', agentId: 'a46', agentType: 'Explore', resolvedModel: 'claude-haiku-5-5',
            totalDurationMs: 978, totalTokens: 15831, totalToolUseCount: 0,
            usage: { input_tokens: 2, output_tokens: 4, cache_creation_input_tokens: 15825, cache_read_input_tokens: 0 },
          },
        },
        ctx()
      )
      expect(events.map((e) => e.kind)).toEqual(['tool-result', 'agent-info'])
      expect(events[1]).toMatchObject({
        toolUseId: 'toolu_s',
        info: {
          model: 'claude-haiku-5-5', agentType: 'Explore', taskId: 'a46', totalTokens: 15831, toolUses: 0, durationMs: 978,
          usage: { input: 2, output: 4, cacheRead: 0, cacheWrite: 15825 },
        },
      })
    })

    it('ignores a tool_use_result that is not a sub-agent\'s', () => {
      const events = normalise(
        {
          type: 'user',
          message: { role: 'user', content: [{ tool_use_id: 'toolu_r', type: 'tool_result', content: 'x' }] },
          tool_use_result: { type: 'text', file: { filePath: '/a' } },
        },
        ctx()
      )
      expect(events.map((e) => e.kind)).toEqual(['tool-result'])
    })

    it('reports the model a sub-agent answers on, once per change', () => {
      const c = ctx()
      const line = (model: string) => ({
        type: 'assistant',
        parent_tool_use_id: 'toolu_n',
        message: { id: 'm', role: 'assistant', model, content: [{ type: 'text', text: 'hi' }] },
      })
      expect(normalise(line('claude-haiku-5-5'), c).map((e) => e.kind)).toEqual(['text', 'agent-info'])
      expect(normalise(line('claude-haiku-5-5'), c).map((e) => e.kind)).toEqual(['text'])
      const [, changed] = normalise(line('claude-sonnet-5-5'), c)
      expect(changed).toMatchObject({ kind: 'agent-info', toolUseId: 'toolu_n', threadId: 'toolu_n', info: { model: 'claude-sonnet-5-5' } })
      // Claude Code's own messages and the main thread add nothing.
      expect(normalise(line('<synthetic>'), c).map((e) => e.kind)).toEqual(['text'])
      expect(
        normalise({ ...line('claude-opus-5-5'), parent_tool_use_id: null }, c).map((e) => e.kind)
      ).toEqual(['text'])
    })
  })

  it('files a message relayed to a sub-agent under that sub-agent, as what the person typed', () => {
    const text = subagentRelayText({ toolUseId: 'toolu_bg', agentId: 'a63', name: 'Look around' }, 'Also check tests/')
    const [e] = normalise(
      { type: 'user', message: { role: 'user', content: [{ type: 'text', text }] }, parent_tool_use_id: null },
      ctx()
    )
    expect(e).toMatchObject({ kind: 'text', role: 'user', threadId: 'toolu_bg', text: 'Also check tests/' })
  })

  it('round-trips a relay, and leaves ordinary messages alone', () => {
    const typed = 'line one\n</subagent-message>\nline three'
    const text = subagentRelayText({ toolUseId: 'toolu_bg', agentId: 'a 6"3', name: 'Say "hi"\nnow' }, typed)
    expect(text).toContain('SendMessage (to: "a63")')
    expect(text).toContain('sub-agent "Say \'hi\' now"')
    expect(parseSubagentRelay(text)).toEqual({ toolUseId: 'toolu_bg', agentId: 'a63', text: typed })
    expect(parseSubagentRelay('hello')).toBeNull()
    expect(parseSubagentRelay('<subagent-message tool-use-id="x" agent-id="y">\nno end')).toBeNull()
  })

  it('maps result with cost, duration and usage', () => {
    const [e] = normalise(RESULT, ctx())
    expect(e).toMatchObject({
      kind: 'result',
      ok: true,
      costUsd: 0.0024,
      durationMs: 3456,
      usage: { input: 2, output: 14, cacheRead: 12693, cacheWrite: 11648 },
      text: 'Hi!',
    })
    const [bad] = normalise({ ...RESULT, is_error: true, result: 'Invalid API key' }, ctx())
    expect(bad).toMatchObject({ ok: false })
  })

  it('maps control_request can_use_tool to an ask (ANSI stripped, always offered)', () => {
    const [e] = normalise(CAN_USE_TOOL, ctx())
    expect(e).toMatchObject({
      kind: 'ask',
      id: 'req-1',
      tool: 'Bash',
      input: { command: 'git push' },
      toolUseId: 'toolu_push',
      description: 'Push the branch',
      reason: 'Pushing affects shared state',
      canAlwaysAllow: true,
    })
    const req = permissionRequestIn(CAN_USE_TOOL)!
    // setMode suggestions are never part of an "always".
    expect(req.grants).toEqual([{ toolName: 'Bash', ruleContent: 'git push:*' }])
    const [noAlways] = normalise(
      { ...CAN_USE_TOOL, request: { ...CAN_USE_TOOL.request, suppress_always_allow_rule: true } },
      ctx()
    )
    expect(noAlways).toMatchObject({ canAlwaysAllow: false })
  })

  it('ignores other control requests and our own non-permission control responses', () => {
    expect(normalise({ type: 'control_request', request_id: 'x', request: { subtype: 'interrupt' } }, ctx())).toEqual([])
    expect(normalise({ type: 'control_response', response: { subtype: 'success', request_id: 'i1', response: { still_queued: [] } } }, ctx())).toEqual([])
  })

  it('reads ask decisions back off our control_response frames', () => {
    const req = permissionRequestIn(CAN_USE_TOOL)!
    const decisionOf = (frame: string) => (normalise(JSON.parse(frame), ctx())[0] as any)?.decision
    expect(decisionOf(permissionResponseFrame(req, 'allow'))).toBe('allow')
    expect(decisionOf(permissionResponseFrame(req, 'always'))).toBe('always')
    expect(decisionOf(permissionResponseFrame(req, 'deny'))).toBe('deny')
  })

  it('classifies Claude-authored user messages as notes', () => {
    const userLine = (text: string, extra: Record<string, unknown> = {}) => ({
      type: 'user',
      message: { role: 'user', content: [{ type: 'text', text }] },
      parent_tool_use_id: null,
      ...extra,
    })
    expect(normalise(userLine('[Request interrupted by user]'), ctx())[0]).toMatchObject({ kind: 'note', source: 'interrupt' })
    expect(
      normalise({ type: 'user', message: { role: 'user', content: '<local-command-stdout>Set model to `x`</local-command-stdout>' }, isReplay: true }, ctx())[0]
    ).toMatchObject({ kind: 'note', source: 'command-output' })
    expect(normalise(userLine('Base directory for this skill: /x/skills/foo\n\n# Foo', { isSynthetic: true }), ctx())[0]).toMatchObject({
      kind: 'note',
      source: 'skill',
      label: 'Loaded skill foo',
    })
    expect(normalise(userLine('why does <system-reminder> show up?'), ctx())[0]).toMatchObject({ kind: 'text', role: 'user' })
    // Our own outgoing frame replays as the person's message.
    expect(normalise(JSON.parse(userMessageFrame('say hi')), ctx())[0]).toMatchObject({ kind: 'text', role: 'user', text: 'say hi' })
  })

  it('flags replayed events', () => {
    const [e] = normalise(ASSISTANT_TEXT, ctx({ replayed: true }))
    expect(e.replayed).toBe(true)
    expect(normalise(ASSISTANT_TEXT, ctx())[0].replayed).toBeUndefined()
  })

  it('drops stream_event partials from events but exposes text deltas', () => {
    expect(normalise(DELTA, ctx())).toEqual([])
    expect(partialDeltaIn(DELTA)).toEqual({ messageId: 'msg_011CgFFMkqpmchVUTazqyMKR', threadId: 'main', text: 'Hi!' })
    expect(partialDeltaIn({ ...DELTA, event: { type: 'content_block_delta', delta: { type: 'input_json_delta', partial_json: '{' } } })).toBeNull()
    expect(partialDeltaIn({ ...DELTA, event: { type: 'message_start' } })).toBeNull()
    expect(partialDeltaIn({ ...DELTA, parent_tool_use_id: 'toolu_task' })?.threadId).toBe('toolu_task')
    expect(assistantMessageIdIn(ASSISTANT_TEXT)).toBe('msg_011CgFFMkqpmchVUTazqyMKR')
  })

  it('reads usage, control responses, and drops unknown lines', () => {
    expect(usageIn(ASSISTANT_TEXT)).toEqual({ input: 2, output: 14, cacheRead: 12693, cacheWrite: 11648 })
    // A sub-agent's message is a separate context window.
    expect(usageIn({ ...(ASSISTANT_TEXT as object), parent_tool_use_id: 'toolu_1' })).toBeNull()
    expect(controlResponseIn({ type: 'control_response', response: { subtype: 'error', request_id: 'm1', error: 'nope' } })).toEqual({ requestId: 'm1', ok: false, error: 'nope' })
    expect(normalise({ type: 'rate_limit_event' }, ctx())).toEqual([])
    expect(normalise('garbage', ctx())).toEqual([])
  })
})

describe('usage-panel readers', () => {
  it('rateLimitsIn reads the unified windows as percentages', () => {
    const line = {
      type: 'rate_limit_event',
      rate_limit_info: {
        status: 'allowed',
        rateLimitType: 'seven_day',
        unifiedWindows: {
          seven_day: { utilization: 0.47, resetsAt: 1794308400, status: 'allowed' },
          five_hour: { utilization: 0.125, resetsAt: 1794000000, status: 'allowed' },
        },
      },
    }
    expect(rateLimitsIn(line)).toEqual({
      sevenDay: { usedPercentage: 47, resetsAt: 1794308400 },
      fiveHour: { usedPercentage: 13, resetsAt: 1794000000 },
    })
  })

  it('rateLimitsIn falls back to the single-window form', () => {
    const line = {
      type: 'rate_limit_event',
      rate_limit_info: { rateLimitType: 'five_hour', utilization: 0.9, resetsAt: 5 },
    }
    expect(rateLimitsIn(line)).toEqual({ fiveHour: { usedPercentage: 90, resetsAt: 5 } })
  })

  it('rateLimitsIn reads the per-model weekly windows', () => {
    const line = {
      type: 'rate_limit_event',
      rate_limit_info: {
        unifiedWindows: {
          seven_day_opus: { utilization: 0.38, resetsAt: 7 },
          seven_day_sonnet: { utilization: 0.05, resetsAt: 8 },
          // Doesn't name its model, so it can't be labelled.
          seven_day_overage_included: { utilization: 0.71, resetsAt: 9 },
        },
      },
    }
    expect(rateLimitsIn(line)).toEqual({
      sevenDayOpus: { usedPercentage: 38, resetsAt: 7 },
      sevenDaySonnet: { usedPercentage: 5, resetsAt: 8 },
    })
    const single = (rateLimitType: string) =>
      rateLimitsIn({
        type: 'rate_limit_event',
        rate_limit_info: { rateLimitType, utilization: 0.9, resetsAt: 5 },
      })
    expect(single('seven_day_opus')).toEqual({ sevenDayOpus: { usedPercentage: 90, resetsAt: 5 } })
    expect(single('seven_day_overage_included')).toBeNull()
  })

  it('rateLimitsIn ignores other lines and events with no utilisation', () => {
    expect(rateLimitsIn({ type: 'assistant' })).toBeNull()
    expect(rateLimitsIn({ type: 'rate_limit_event', rate_limit_info: { status: 'allowed' } })).toBeNull()
  })

  it('resultSpendIn reads the running cost and the turn duration', () => {
    expect(
      resultSpendIn({ type: 'result', total_cost_usd: 0.0077, duration_ms: 3540, duration_api_ms: 5763 })
    ).toEqual({ totalCostUsd: 0.0077, totalApiDurationMs: 5763, turnDurationMs: 3540 })
    expect(resultSpendIn({ type: 'result' })).toBeNull()
    expect(resultSpendIn({ type: 'assistant', total_cost_usd: 1 })).toBeNull()
  })
})

describe('lineReader', () => {
  it('reassembles lines split across chunks and reports noise', () => {
    const lines: unknown[] = []
    const noise: string[] = []
    const r = lineReader((v) => lines.push(v), (n) => noise.push(n))
    r.push('{"a":1}\n{"b"')
    r.push(':2}\nwarning: x\n{"c":3}')
    r.flush()
    expect(lines).toEqual([{ a: 1 }, { b: 2 }, { c: 3 }])
    expect(noise).toEqual(['warning: x'])
  })
})

describe('launch argv', () => {
  const FORBIDDEN = ['--permission-mode', '--dangerously-skip-permissions', 'acceptEdits', 'bypassPermissions', 'dontAsk']

  it('connects Claude in Chrome for the main agent (a -p process never does from the default setting alone)', () => {
    expect(agentArgv({ model: 'claude-opus-5-5' })).toContain('--chrome')
    expect(agentArgv({ model: 'claude-opus-5-5', resume: 'abc' })).toContain('--chrome')
  })

  it('passes --effort only for a known level', () => {
    const argv = agentArgv({ model: 'claude-opus-5-5', effort: 'xhigh' })
    expect(argv[argv.indexOf('--effort') + 1]).toBe('xhigh')
    expect(agentArgv({ model: 'claude-opus-5-5' })).not.toContain('--effort')
    expect(agentArgv({ model: 'claude-opus-5-5', effort: null })).not.toContain('--effort')
    expect(agentArgv({ model: 'claude-opus-5-5', effort: 'turbo' as any })).not.toContain('--effort')
  })

  it('leaves Chrome off a /btw fork, which has no tools', () => {
    expect(forkArgv({ parentSessionId: 'p', forkSessionId: 'f', model: 'claude-opus-5-5' })).not.toContain('--chrome')
  })

  it('main argv speaks stream-json both ways with partials and the stdio prompt tool, and never sets a permission mode', () => {
    const argv = agentArgv({ model: 'claude-opus-5-5' })
    expect(argv.slice(0, 6)).toEqual(['-p', '--output-format', 'stream-json', '--input-format', 'stream-json', '--verbose'])
    expect(argv).toContain('--include-partial-messages')
    expect(argv).toContain('--forward-subagent-text')
    expect(argv[argv.indexOf('--permission-prompt-tool') + 1]).toBe('stdio')
    expect(argv[argv.indexOf('--model') + 1]).toBe('claude-opus-5-5')
    expect(argv).not.toContain('--resume')
    for (const f of FORBIDDEN) expect(argv).not.toContain(f)
  })

  it('appends the orchestrator system prompt only for a local orchestrator with a valid branch', () => {
    expect(agentArgv({ model: 'claude-opus-5-5' })).not.toContain('--append-system-prompt')
    expect(agentArgv({ model: 'claude-opus-5-5', orchestratorBranch: null })).not.toContain('--append-system-prompt')
    const argv = agentArgv({ model: 'claude-opus-5-5', orchestratorBranch: 'session/big' })
    const prompt = argv[argv.indexOf('--append-system-prompt') + 1]
    expect(prompt).toBe(localOrchestratorSystemPrompt('session/big'))
    expect(prompt).toContain('You are an orchestrator session')
    expect(prompt).toContain('`session/big`')
    expect(agentArgv({ model: 'claude-opus-5-5', orchestratorBranch: '--evil' })).not.toContain('--append-system-prompt')
    for (const f of FORBIDDEN) expect(argv).not.toContain(f)
  })

  it('passes the orchestrator prompt once, on resumes too', () => {
    const argv = agentArgv({ model: 'claude-opus-5-5', orchestratorBranch: 'session/big', resume: SID })
    expect(argv.filter((a) => a === '--append-system-prompt')).toHaveLength(1)
    expect(argv[argv.indexOf('--append-system-prompt') + 1]).toBe(localOrchestratorSystemPrompt('session/big'))
    expect(argv[argv.indexOf('--resume') + 1]).toBe(SID)
    expect(appendedSystemPrompt({ orchestratorBranch: '--evil' })).toBeNull()
    expect(appendedSystemPrompt({ orchestratorBranch: null })).toBeNull()
  })

  it('adds --resume and validates the model', () => {
    const argv = agentArgv({ model: 'claude-opus-5-5[1m]', resume: SID })
    expect(argv[argv.indexOf('--resume') + 1]).toBe(SID)
    expect(argv[argv.indexOf('--model') + 1]).toBe('claude-opus-5-5[1m]')
    expect(agentArgv({ model: 'opus; rm -rf /' })).toContain('claude-opus-5-5')
    expect(isValidModel('claude-sonnet-5-5')).toBe(true)
    expect(isValidModel('gpt-4')).toBe(false)
    expect(isValidModel('claude-x[2m]')).toBe(false)
    expect(resolveModel(undefined)).toBe('claude-opus-5-5')
  })

  it('fork argv resumes + forks with no tools, strict MCP, and no permission flags', () => {
    const argv = forkArgv({ parentSessionId: SID, forkSessionId: 'f-uuid', model: 'claude-sonnet-5-5' })
    expect(argv[argv.indexOf('--resume') + 1]).toBe(SID)
    expect(argv).toContain('--fork-session')
    expect(argv[argv.indexOf('--session-id') + 1]).toBe('f-uuid')
    expect(argv[argv.indexOf('--tools') + 1]).toBe('')
    expect(argv).toContain('--strict-mcp-config')
    expect(argv[argv.indexOf('--model') + 1]).toBe('claude-sonnet-5-5')
    expect(argv).not.toContain('--permission-prompt-tool')
    expect(argv).not.toContain('--include-partial-messages')
    for (const f of FORBIDDEN) expect(argv).not.toContain(f)
  })
})

describe('stdin frames', () => {
  const req = permissionRequestIn(CAN_USE_TOOL)!

  it('user message frame', () => {
    const frame = userMessageFrame('hello')
    expect(frame.endsWith('\n')).toBe(true)
    expect(JSON.parse(frame)).toEqual({
      type: 'user',
      message: { role: 'user', content: [{ type: 'text', text: 'hello' }] },
      parent_tool_use_id: null,
    })
  })

  it('allow echoes the input and adds no rules', () => {
    expect(JSON.parse(permissionResponseFrame(req, 'allow'))).toEqual({
      type: 'control_response',
      response: { subtype: 'success', request_id: 'req-1', response: { behavior: 'allow', updatedInput: { command: 'git push' } } },
    })
  })

  it('always rewrites the destination to session (never localSettings)', () => {
    const parsed = JSON.parse(permissionResponseFrame(req, 'always'))
    expect(parsed.response.response.updatedPermissions).toEqual([
      { type: 'addRules', rules: [{ toolName: 'Bash', ruleContent: 'git push:*' }], behavior: 'allow', destination: 'session' },
    ])
    expect(JSON.stringify(parsed)).not.toContain('localSettings')
    // A request that forbids standing rules degrades to a plain allow.
    const noRule = JSON.parse(permissionResponseFrame({ ...req, noStandingRule: true }, 'always'))
    expect(noRule.response.response.updatedPermissions).toBeUndefined()
  })

  it('deny carries a message and the tool use id', () => {
    expect(JSON.parse(permissionResponseFrame(req, 'deny')).response.response).toEqual({
      behavior: 'deny',
      message: 'Denied from CodeCrucible.',
      toolUseID: 'toolu_push',
    })
  })

  it('AskUserQuestion answers ride on updatedInput.answers', () => {
    const q = { ...req, tool: 'AskUserQuestion', input: { questions: [{ question: 'Which DB?' }] } }
    expect(JSON.parse(questionAnswerFrame(q, { 'Which DB?': 'Postgres' })).response.response).toEqual({
      behavior: 'allow',
      updatedInput: { questions: [{ question: 'Which DB?' }], answers: { 'Which DB?': 'Postgres' } },
    })
  })

  it('control request frames', () => {
    expect(JSON.parse(interruptFrame('i1'))).toEqual({ type: 'control_request', request_id: 'i1', request: { subtype: 'interrupt' } })
    expect(JSON.parse(setModelFrame('m1', 'claude-haiku-5-5'))).toEqual({
      type: 'control_request',
      request_id: 'm1',
      request: { subtype: 'set_model', model: 'claude-haiku-5-5' },
    })
    expect(sideQuestionPreamble('why?').endsWith('\nwhy?')).toBe(true)
  })
})

describe('modelsIn', () => {
  const reply = (models: unknown, subtype = 'success') => ({
    type: 'control_response',
    response: { subtype, request_id: 'r1', response: { commands: [], models } },
  })

  it('reads the initialize reply into menu items keyed by full model id', () => {
    // Shaped like Claude Code 2.1.322's reply (trimmed).
    const models = modelsIn(
      reply([
        { value: 'default', resolvedModel: 'claude-opus-5-5', displayName: 'Default (recommended)', description: 'Opus 5.5 · Best for everyday, complex tasks' },
        { value: 'opus', resolvedModel: 'claude-opus-5-5', displayName: 'Opus 5.5', description: 'Best for everyday, complex tasks' },
        { value: 'fable', resolvedModel: 'claude-fable-5-2', displayName: 'Fable 5.2', description: 'Most capable for your hardest and longest-running tasks' },
        { value: 'claude-fable-5-1', resolvedModel: 'claude-fable-5-1', displayName: 'Fable 5.1', description: 'Older' },
        { value: 'claude-opus-4-8', displayName: 'Opus 4.8', description: 'No resolvedModel field' },
      ])
    )
    expect(models).toEqual([
      { id: 'claude-opus-5-5', label: 'Opus 5.5', hint: 'Best for everyday, complex tasks' },
      { id: 'claude-fable-5-2', label: 'Fable 5.2', hint: 'Most capable for your hardest and longest-running tasks' },
      { id: 'claude-fable-5-1', label: 'Fable 5.1', hint: 'Older' },
      { id: 'claude-opus-4-8', label: 'Opus 4.8', hint: 'No resolvedModel field' },
    ])
  })

  it('drops entries without a usable model id, and returns null for anything else', () => {
    expect(modelsIn(reply([{ value: 'opus' }, { value: 'claude-x; rm -rf /' }, 'junk']))).toBeNull()
    expect(modelsIn(reply([{ value: 'claude-sonnet-5-5' }]))).toEqual([
      { id: 'claude-sonnet-5-5', label: 'sonnet-5-5', hint: '' },
    ])
    expect(modelsIn(reply([{ value: 'claude-sonnet-5-5' }], 'error'))).toBeNull()
    expect(modelsIn({ type: 'control_response', response: { subtype: 'success', request_id: 'r1', response: {} } })).toBeNull()
    expect(modelsIn(INIT)).toBeNull()
  })
})
