import type { Meta, StoryObj } from '@storybook/react'
import { IPC } from '@protocol/channels'
import { mockProjects, mockSessions, mockTerminalOutput } from '@mock/mockData'
import { App } from './App'
import { wsClient } from './api/wsClient'
import { buildHash, type Route } from './route'

/** What the paired desktop answers. Anything not here resolves to null. */
const REPLIES: Record<string, (...args: string[]) => unknown> = {
  [IPC.PROJECT_LIST]: () => mockProjects,
  [IPC.SESSION_LIST]: (projectId) => mockSessions[projectId] ?? [],
  [IPC.NOTION_CONFIG_LOAD]: () => ({ enabled: true }),
  [IPC.TERMINAL_LIST_FOR_SESSION]: (sessionId) =>
    ['agent', 'terminal:1'].map((tabId) => ({ tabId, terminalId: `${sessionId}:${tabId}` })),
  [IPC.TERMINAL_GET_BUFFER]: () => mockTerminalOutput.slice(4).join(''),
}

/** A paired, connected client with no desktop behind it. */
function connectTo(route: Route): void {
  Object.assign(wsClient, {
    detectMode: async () => 'lan',
    getToken: () => 'story',
    connect: () => {},
    disconnect: () => {},
    onConnectionChange: (cb: (connected: boolean) => void) => {
      cb(true)
      return () => {}
    },
    invoke: async (channel: string, args: string[]) => REPLIES[channel]?.(...args) ?? null,
  })
  location.hash = buildHash(route)
}

const meta: Meta<{ route: Route }> = {
  title: 'Remote/App',
  parameters: { layout: 'fullscreen' },
  render: ({ route }) => {
    connectTo(route)
    return (
      <div className="h-dvh">
        <App />
      </div>
    )
  },
}
export default meta

type Story = StoryObj<{ route: Route }>

export const Project: Story = {
  args: { route: { name: 'project', projectId: 'proj-1', view: 'sessions' } },
}
export const SessionOpen: Story = {
  name: 'Session',
  args: { route: { name: 'session', projectId: 'proj-1', sessionId: 'sess-1' } },
}
export const Settings: Story = {
  args: { route: { name: 'project', projectId: 'proj-1', view: 'settings' } },
}
