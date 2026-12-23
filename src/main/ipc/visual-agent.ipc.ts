import { BrowserWindow } from 'electron'
import { handle } from './handle'
import { IPC } from '../../shared/constants'
import type { ClaudeEffort } from '../../shared/types'
import type { VisualAgentAskDecision, VisualAgentAttachment, VisualAgentStartOptions } from '../../shared/visual-agent'
import {
  answerVisualAgent,
  forkVisualAgent,
  getVisualAgentState,
  interruptVisualAgent,
  sendVisualAgentFork,
  sendVisualAgentMessage,
  setVisualAgentEffort,
  setVisualAgentModel,
  setVisualAgentWindow,
  startVisualAgent,
  stopVisualAgent,
  stopVisualAgentFork,
} from '../services/visual-agent/visual-agent.service'
import {
  answerCloudAgent,
  ensureCloudAgent,
  focusCloudAgent,
  getCloudAgentState,
  interruptCloudAgent,
  isCloudAgent,
  retryCloudAgent,
  sendCloudAgentMessage,
  setCloudTransportFactory,
  startCloudAgent,
  stopCloudAgent,
} from '../services/visual-agent/cloud-agent'
import { partitionTransport } from '../services/visual-agent/cloud-transport'

const CLOUD_ONLY = 'Not available for cloud sessions'

/** Refuse what a cloud-backed agent cannot do (it has no process to change). */
const notForCloud = (agentId: string): void => {
  if (isCloudAgent(agentId)) throw new Error(CLOUD_ONLY)
}

export function registerVisualAgentHandlers(window: BrowserWindow): void {
  setVisualAgentWindow(window)
  setCloudTransportFactory(partitionTransport)

  // `opts.cloud` picks the backing on start; after that, the agent id does.
  handle(IPC.VISUAL_AGENT_START, async (_e, opts: VisualAgentStartOptions) =>
    opts?.cloud ? startCloudAgent(opts) : startVisualAgent(opts)
  )
  handle(
    IPC.VISUAL_AGENT_SEND,
    async (_e, agentId: string, text: string, attachments?: VisualAgentAttachment[]) =>
      isCloudAgent(agentId)
        ? sendCloudAgentMessage(agentId, text, attachments)
        : sendVisualAgentMessage(agentId, text, attachments)
  )
  handle(IPC.VISUAL_AGENT_INTERRUPT, async (_e, agentId: string) =>
    isCloudAgent(agentId) ? interruptCloudAgent(agentId) : interruptVisualAgent(agentId)
  )
  handle(IPC.VISUAL_AGENT_STOP, async (_e, agentId: string) =>
    isCloudAgent(agentId) ? stopCloudAgent(agentId) : stopVisualAgent(agentId)
  )
  handle(
    IPC.VISUAL_AGENT_ANSWER,
    async (
      _e,
      agentId: string,
      requestId: string,
      decision: VisualAgentAskDecision,
      answers?: Record<string, string>
    ) =>
      isCloudAgent(agentId)
        ? answerCloudAgent(agentId, requestId, decision, answers)
        : answerVisualAgent(agentId, requestId, decision, answers)
  )
  handle(IPC.VISUAL_AGENT_SET_MODEL, async (_e, agentId: string, model: string) => {
    notForCloud(agentId)
    return setVisualAgentModel(agentId, model)
  })
  handle(IPC.VISUAL_AGENT_SET_EFFORT, async (_e, agentId: string, effort: ClaudeEffort | null) => {
    notForCloud(agentId)
    return setVisualAgentEffort(agentId, effort)
  })
  handle(IPC.VISUAL_AGENT_FORK, async (_e, agentId: string, question: string) => {
    notForCloud(agentId)
    return forkVisualAgent(agentId, question)
  })
  handle(IPC.VISUAL_AGENT_FORK_SEND, async (_e, agentId: string, forkId: string, text: string) => {
    notForCloud(agentId)
    return sendVisualAgentFork(agentId, forkId, text)
  })
  handle(IPC.VISUAL_AGENT_FORK_STOP, async (_e, agentId: string, forkId: string) => {
    notForCloud(agentId)
    return stopVisualAgentFork(agentId, forkId)
  })
  handle(IPC.VISUAL_AGENT_GET_STATE, async (_e, agentId: string) =>
    isCloudAgent(agentId) ? getCloudAgentState(agentId) : getVisualAgentState(agentId)
  )
  handle(IPC.VISUAL_AGENT_CLOUD_ENSURE, async (_e, opts: VisualAgentStartOptions) => ensureCloudAgent(opts))
  handle(IPC.VISUAL_AGENT_CLOUD_FOCUS, async (_e, agentId: string, visible: boolean) =>
    focusCloudAgent(agentId, visible === true)
  )
  handle(IPC.VISUAL_AGENT_CLOUD_RETRY, async (_e, agentId?: string | null) =>
    retryCloudAgent(typeof agentId === 'string' && agentId ? agentId : null)
  )
}
