import { useEffect } from 'react'
import type { Meta, StoryObj } from '@storybook/react'
import App from '../App'
import { useSettingsStore } from '../stores/settingsStore'
import { setupStoresForStory, resetStores } from './helpers/storeSetup'
import { useNotificationStore } from '../stores/notificationStore'
import { usePRDeskStore } from '../stores/prDeskStore'
import { usePRStore } from '../stores/prStore'
import type { SessionStatus } from '../../shared/types'
import { mockReviewLoopRunning, mockReviewLoopCompleted, mockReviewLoopHeadless, mockReviewLoopEfficient } from '@mock/mockData'

const meta: Meta<typeof App> = {
  title: 'App/Full Layout',
  component: App,
  parameters: { layout: 'fullscreen' },
  decorators: [
    (Story) => {
      resetStores()
      return (
        <div style={{ height: '100vh', width: '100vw' }}>
          <Story />
        </div>
      )
    },
  ],
}
export default meta

type Story = StoryObj<typeof App>

export const Default: Story = {
  decorators: [
    (Story) => {
      setupStoresForStory()
      return <Story />
    },
  ],
}

export const GitView: Story = {
  decorators: [
    (Story) => {
      setupStoresForStory({ activeWorkspaceTab: 'git' })
      return <Story />
    },
  ],
}

/** The PR list moved into the full-width bottom bar (PR Desk), compact cards. */
export const PRDeskCompact: Story = {
  decorators: [
    (Story) => {
      setupStoresForStory()
      usePRStore.setState({ currentUser: 'alice' })
      usePRDeskStore.setState({ open: true, collapsed: false, view: 'compact', scope: 'all', height: 240 })
      return <Story />
    },
  ],
}

/** PR Desk with expanded cards: Notion ticket, review state, Notion/GitHub links and Park. */
export const PRDeskExpanded: Story = {
  decorators: [
    (Story) => {
      setupStoresForStory()
      usePRStore.setState({ currentUser: 'alice' })
      usePRDeskStore.setState({ open: true, collapsed: false, view: 'expanded', scope: 'all', height: 760 })
      return <Story />
    },
  ],
}

export const PRReview: Story = {
  decorators: [
    (Story) => {
      setupStoresForStory({ activePRNumber: 42, activeWorkspaceTab: 'pr' })
      return <Story />
    },
  ],
}

export const EditorView: Story = {
  decorators: [
    (Story) => {
      setupStoresForStory({ editorMode: true })
      return <Story />
    },
  ],
}

/** Auto-clicks the Code-nav branch picker after mount so the dropdown is open. */
function OpenBranchPickerAfterMount() {
  useEffect(() => {
    const id = setTimeout(() => {
      const trigger = document.querySelector<HTMLButtonElement>(
        '[aria-haspopup="listbox"][aria-expanded]'
      )
      trigger?.click()
    }, 200)
    return () => clearTimeout(id)
  }, [])
  return null
}

export const EditorBranchPicker: Story = {
  decorators: [
    (Story) => {
      setupStoresForStory({ editorMode: true })
      return (
        <>
          <OpenBranchPickerAfterMount />
          <Story />
        </>
      )
    },
  ],
}

export const EditorWorktreeView: Story = {
  decorators: [
    (Story) => {
      setupStoresForStory({
        editorMode: true,
        editorActiveTab: 'git',
      })
      return <Story />
    },
  ],
}

export const Settings: Story = {
  decorators: [
    (Story) => {
      setupStoresForStory({ settingsOpen: true })
      return <Story />
    },
  ],
}

export const CustomButtons: Story = {
  decorators: [
    (Story) => {
      setupStoresForStory()
      return <Story />
    },
  ],
}

export const OpenedAsMainBranch: Story = {
  decorators: [
    (Story) => {
      setupStoresForStory({ openedAsMainBranch: 'sess-1', didStash: true })
      return <Story />
    },
  ],
}

export const ButtonSettings: Story = {
  decorators: [
    (Story) => {
      setupStoresForStory({ settingsOpen: true })
      useSettingsStore.setState({ section: 'buttons' })
      return <Story />
    },
  ],
}

// Stories demonstrating per-agent attention indicators added in
// "Route notifications to specific agent tabs and treat Code/PRs as session contexts"

export const CodeAttention: Story = {
  decorators: [
    (Story) => {
      setupStoresForStory({
        editorMode: true,
        contextStatuses: {
          'code-editor:proj-1': { 'agent:1': 'attention' },
        },
      })
      return <Story />
    },
  ],
}

export const PRAttention: Story = {
  decorators: [
    (Story) => {
      setupStoresForStory({
        sessionStatuses: { 'sess-1': 'running', 'sess-2': 'attention' },
        contextStatuses: {
          '__pr__:42': { 'agent:1': 'attention' },
        },
      })
      return <Story />
    },
  ],
}

/**
 * Re-applies an attention status for the active session AFTER App's auto-clear
 * effect has had a chance to run, so the screenshot shows the agent tab with
 * its yellow dot rather than the cleared 'running' state.
 */
function ApplyAttentionAfterMount({ contextId, tabId, status }: { contextId: string; tabId: string; status: SessionStatus }) {
  useEffect(() => {
    const id = setTimeout(() => {
      useNotificationStore.setState((state) => {
        const next = new Map<string, Map<string, SessionStatus>>()
        for (const [k, v] of state.contextStatuses) next.set(k, new Map(v))
        const tabs = next.get(contextId) ?? new Map<string, SessionStatus>()
        tabs.set(tabId, status)
        next.set(contextId, tabs)
        return { contextStatuses: next }
      })
    }, 150)
    return () => clearTimeout(id)
  }, [contextId, tabId, status])
  return null
}

export const TabAttention: Story = {
  decorators: [
    (Story) => {
      setupStoresForStory({})
      return (
        <>
          <ApplyAttentionAfterMount contextId="sess-1" tabId="agent" status="attention" />
          <Story />
        </>
      )
    },
  ],
}

/** Dispatches the in-app "create-session" event so the New Session dialog opens. */
function OpenNewSessionDialogAfterMount() {
  useEffect(() => {
    const id = setTimeout(() => {
      window.dispatchEvent(new Event('app:create-session'))
    }, 200)
    return () => clearTimeout(id)
  }, [])
  return null
}

/** Opens the dialog and picks the startup prompt with the given label, so its input appears. */
function PickStartupPromptAfterMount({ label }: { label: string }) {
  useEffect(() => {
    const open = setTimeout(() => window.dispatchEvent(new Event('app:create-session')), 200)
    const pick = setInterval(() => {
      const select = document.querySelector<HTMLSelectElement>('[role="dialog"] select')
      const option = Array.from(select?.options ?? []).find((o) => o.text === label)
      if (!select || !option) return
      clearInterval(pick)
      // React only sees a value set through the element's own setter.
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set?.call(select, option.value)
      select.dispatchEvent(new Event('change', { bubbles: true }))
    }, 250)
    return () => {
      clearTimeout(open)
      clearInterval(pick)
    }
  }, [label])
  return null
}

export const NewSessionDialog: Story = {
  decorators: [
    (Story) => {
      setupStoresForStory()
      return (
        <>
          <OpenNewSessionDialogAfterMount />
          <Story />
        </>
      )
    },
  ],
}

export const NewSessionDialogWithInput: Story = {
  decorators: [
    (Story) => {
      setupStoresForStory()
      return (
        <>
          <PickStartupPromptAfterMount label="Notion Ticket" />
          <Story />
        </>
      )
    },
  ],
}

/** Opens the rename dialog for the first session card by programmatically
 *  clicking its Actions button (invisible until hover, but clickable via JS)
 *  and then the "Rename…" menu item. */
// Storybook re-mounts decorators on HMR, so we guard with a window flag and
// drive the click chain via a global setTimeout (immune to React unmount
// cleanup) until a dialog appears. The DropdownMenu's outside-click handler
// listens on mousedown, so we dispatch a full mousedown+mouseup+click sequence
// to mimic a real user click.
function OpenRenameDialogAfterMount() {
  useEffect(() => {
    const w = window as unknown as { __renameDialogOpened__?: boolean }
    if (w.__renameDialogOpened__) return
    w.__renameDialogOpened__ = true

    const fireFull = (el: HTMLElement) => {
      const opts = { bubbles: true, cancelable: true, view: window }
      el.dispatchEvent(new MouseEvent('mousedown', opts))
      el.dispatchEvent(new MouseEvent('mouseup', opts))
      el.dispatchEvent(new MouseEvent('click', opts))
    }

    const start = Date.now()
    const tick = () => {
      if (document.querySelector('[role="dialog"]:not([aria-hidden="true"])')) return
      const items = Array.from(document.querySelectorAll<HTMLButtonElement>('[role="menuitem"]'))
      const rename = items.find((b) => b.textContent?.trim() === 'Rename…')
      if (rename) {
        fireFull(rename)
      } else {
        const actionBtn = document.querySelector<HTMLButtonElement>('[aria-label^="Actions for"]')
        if (actionBtn) fireFull(actionBtn)
      }
      if (Date.now() - start < 8000) setTimeout(tick, 300)
    }
    setTimeout(tick, 400)
  }, [])
  return null
}

export const RenameSessionDialog: Story = {
  decorators: [
    (Story) => {
      setupStoresForStory()
      return (
        <>
          <OpenRenameDialogAfterMount />
          <Story />
        </>
      )
    },
  ],
}

export const StartupPromptSettings: Story = {
  decorators: [
    (Story) => {
      setupStoresForStory({ settingsOpen: true })
      useSettingsStore.setState({ section: 'startup-prompts' })
      return <Story />
    },
  ],
}

/** Opens settings and clicks "Add prompt" so the editor dialog is shown. */
function OpenStartupPromptEditorAfterMount() {
  useEffect(() => {
    const id = setTimeout(() => {
      const buttons = Array.from(document.querySelectorAll<HTMLButtonElement>('button'))
      const addBtn = buttons.find((b) => b.textContent?.trim() === 'Add prompt')
      addBtn?.click()
    }, 600)
    return () => clearTimeout(id)
  }, [])
  return null
}

export const StartupPromptEditor: Story = {
  decorators: [
    (Story) => {
      setupStoresForStory({ settingsOpen: true })
      useSettingsStore.setState({ section: 'startup-prompts' })
      return (
        <>
          <OpenStartupPromptEditorAfterMount />
          <Story />
        </>
      )
    },
  ],
}

export const ReviewLoopRunning: Story = {
  decorators: [
    (Story) => {
      setupStoresForStory({
        activeWorkspaceTab: 'review-loop',
        reviewLoopState: mockReviewLoopRunning,
      })
      return <Story />
    },
  ],
}

export const ReviewLoopCompleted: Story = {
  decorators: [
    (Story) => {
      setupStoresForStory({
        activeWorkspaceTab: 'review-loop',
        reviewLoopState: mockReviewLoopCompleted,
      })
      return <Story />
    },
  ],
}

export const ReviewLoopHeadless: Story = {
  decorators: [
    (Story) => {
      setupStoresForStory({
        activeWorkspaceTab: 'review-loop',
        reviewLoopState: mockReviewLoopHeadless,
      })
      return <Story />
    },
  ],
}

/** A terminal showing the worker's side of the loop. */
const workerTerminal = (): string => {
  const mock = (window as unknown as { api: { __mock: { pty: (lines: string[]) => string } } }).api.__mock
  return mock.pty([
    '\x1b[1;36m>\x1b[0m Round 1 found 2 issues. Triage them, fix what is real, then commit and push.\r\n\r\n',
    '\x1b[1;33m⏺\x1b[0m Both are real and both came in on this branch. Fixing them.\r\n\r\n',
    '  \x1b[33mEdit\x1b[0m src/renderer/stores/prStore.ts\r\n',
    '  \x1b[33mEdit\x1b[0m src/renderer/components/pullrequests/PRCard.tsx\r\n',
    '  \x1b[32m✓\x1b[0m 2 fixed, committed and pushed\r\n\r\n',
    '\x1b[1;36m>\x1b[0m Round 2 found 1 issue. Triage it.\r\n\r\n',
    '\x1b[1;33m⏺\x1b[0m Checking whether the listener outlives the component.\r\n',
  ])
}

export const ReviewLoopEfficient: Story = {
  decorators: [
    (Story) => {
      setupStoresForStory({
        activeWorkspaceTab: 'review-loop',
        reviewLoopState: { ...mockReviewLoopEfficient, persistentTerminalId: workerTerminal() },
      })
      return <Story />
    },
  ],
}

export const ReviewLoopSettings: Story = {
  decorators: [
    (Story) => {
      setupStoresForStory({ settingsOpen: true })
      useSettingsStore.setState({ section: 'review-loop' })
      return <Story />
    },
  ],
}

// The Agent tab's visual agent seeded with the demo conversation — tool cards, a sub-agent and a
// pending permission card.
export const VisualAgent: Story = {
  decorators: [
    (Story) => {
      setupStoresForStory({ visualAgent: {} })
      return <Story />
    },
  ],
}

// A /btw aside: a second conversation in a full-height panel slid out beside the main chat.
export const VisualAgentAside: Story = {
  decorators: [
    (Story) => {
      setupStoresForStory({ visualAgent: { openForkId: 'fork-demo-01' } })
      return <Story />
    },
  ],
}

// A cloud session (Claude Code on the web): the Agent tab shows the cloud
// panel with the embedded claude.ai page (stubbed outside Electron), its
// branch, and Open in browser / Teleport.
export const CloudSession: Story = {
  decorators: [
    (Story) => {
      setupStoresForStory({ cloudSession: true })
      return <Story />
    },
  ],
}

/** An agent without a worktree: it runs in the project's own checkout, so it has only an Agent tab. */
export const RepoAgent: Story = {
  decorators: [
    (Story) => {
      setupStoresForStory({ repoAgent: true, visualAgent: {} })
      return <Story />
    },
  ],
}
