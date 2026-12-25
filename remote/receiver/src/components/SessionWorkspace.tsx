import { useCallback, useEffect, useState } from 'react'
import { Banner, EmptyState, IconButton, Spinner, Tab, Tabs } from '@renderer/components/ui'
import { AgentIcon, PlusIcon, ReviewIcon, TerminalIcon, type IconComponent } from '@renderer/components/ui/icons'
import { api } from '../api/wsClient'
import type { Session } from '../types'
import { RemoteTerminal } from './RemoteTerminal'

const POLL_MS = 4000

interface OpenTerminal {
  terminalId: string
  tabId: string
}

/** Tab ids are the desktop's: `agent`, `review`, `agent:2`, `terminal:1`. */
function describe(tabId: string): { label: string; icon: IconComponent } {
  const [kind, number] = tabId.split(':')
  const suffix = number ? ` ${number}` : ''
  if (kind === 'agent') return { label: `Agent${suffix}`, icon: AgentIcon }
  if (kind === 'review') return { label: `Review${suffix}`, icon: ReviewIcon }
  if (kind === 'terminal') return { label: `Terminal${suffix}`, icon: TerminalIcon }
  return { label: tabId, icon: TerminalIcon }
}

export function SessionWorkspace({ session }: { session: Session }) {
  const { id: sessionId, worktreePath } = session
  const [terminals, setTerminals] = useState<OpenTerminal[] | null>(null)
  const [activeTabId, setActiveTabId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    try {
      const list = (await api.terminal.listForSession(sessionId)) as OpenTerminal[]
      setTerminals(list)
      setActiveTabId((was) => (list.some((t) => t.tabId === was) ? was : (list[0]?.tabId ?? null)))
      setError(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }, [sessionId])

  useEffect(() => {
    void refresh()
    const timer = window.setInterval(refresh, POLL_MS)
    return () => window.clearInterval(timer)
  }, [refresh])

  const openTerminal = async () => {
    const used = (terminals ?? []).map((t) => Number(/^terminal:(\d+)$/.exec(t.tabId)?.[1] ?? 0))
    const tabId = `terminal:${Math.max(0, ...used) + 1}`
    try {
      await api.terminal.spawn(
        sessionId,
        worktreePath!,
        'shell',
        'dark',
        undefined,
        worktreePath,
        false,
        sessionId,
        tabId
      )
      await refresh()
      setActiveTabId(tabId)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }

  const active = terminals?.find((t) => t.tabId === activeTabId)

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-9 shrink-0 items-center border-b border-border bg-bg-secondary pr-1 pointer-coarse:h-12">
        <Tabs label="Terminals" className="h-full flex-1 pointer-coarse:h-full">
          {(terminals ?? []).map(({ tabId }) => {
            const { label, icon } = describe(tabId)
            return (
              <Tab key={tabId} icon={icon} active={tabId === activeTabId} onClick={() => setActiveTabId(tabId)}>
                {label}
              </Tab>
            )
          })}
        </Tabs>
        {worktreePath ? (
          <IconButton label="New terminal" onClick={() => void openTerminal()}>
            <PlusIcon />
          </IconButton>
        ) : null}
      </div>

      {error ? (
        <Banner edge tone="danger" role="alert">
          {error}
        </Banner>
      ) : null}

      {active ? (
        <RemoteTerminal key={active.terminalId} terminalId={active.terminalId} />
      ) : terminals ? (
        <EmptyState
          icon={TerminalIcon}
          title="Nothing running here"
          description={
            worktreePath
              ? 'Start the agent on your desktop, or open a terminal with the + above.'
              : 'Start the agent on your desktop.'
          }
        />
      ) : error ? null : (
        <div className="flex flex-1 items-center justify-center text-text-muted">
          <Spinner size={20} label="Loading terminals" />
        </div>
      )}
    </div>
  )
}
