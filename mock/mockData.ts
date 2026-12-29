import { priceRequest } from '../src/shared/model-pricing'
import type { DeskPR, DeskProject, DeskTicket } from '../src/shared/prDesk'
import type {
  Project,
  Session,
  Commit,
  FileDiff,
  PullRequest,
  PRFile,
  PRComment,
  PRDetail,
  PRConversationComment,
  PRCheck,
  PRReviewThread,
  SessionUsage,
  UsageStats,
  PlanUsage,
  ModelTokenUsage,
  TokenCounts,
  TokenUsageNode,
  TokenUsageReport,
  Note,
  FileEntry,
  ClaudeAccount,
  CustomButton,
  CustomButtonGroup,
  StartupPrompt,
  ReviewLoopState,
  ReviewLoopSettings,
} from '../src/shared/types'

// --- Accounts ---

export const mockAccounts: ClaudeAccount[] = [
  { id: 'acc-1', label: 'Personal', configDir: '/Users/dev/.claude' },
  { id: 'acc-2', label: 'Work', configDir: '/Users/dev/.claude-work' },
]

// --- Projects ---

export const mockProjects: Project[] = [
  { id: 'proj-1', name: 'CodeCrucible', repoPath: '/Users/dev/repos/CodeCrucible', claudeAccountId: 'acc-1' },
  { id: 'proj-2', name: 'my-api-service', repoPath: '/Users/dev/repos/my-api-service', claudeAccountId: 'acc-2' },
  { id: 'proj-3', name: 'design-system', repoPath: '/Users/dev/repos/design-system' },
]

// --- Sessions ---

const now = new Date()
const hoursAgo = (h: number) => new Date(now.getTime() - h * 3600000).toISOString()
const daysAgo = (d: number) => new Date(now.getTime() - d * 86400000).toISOString()

export const mockSessions: Record<string, Session[]> = {
  'proj-1': [
    {
      id: 'sess-1',
      name: 'add-pr-review',
      branchName: 'session/add-pr-review',
      worktreePath: '/Users/dev/.codecrucible-worktrees/CodeCrucible/add-pr-review',
      projectId: 'proj-1',
      createdAt: daysAgo(3),
      lastActiveAt: hoursAgo(0.5),
      prNumber: 42,
      baseBranch: 'main',
    },
    {
      id: 'sess-2',
      name: 'fix-terminal-resize',
      branchName: 'session/fix-terminal-resize',
      worktreePath: '/Users/dev/.codecrucible-worktrees/CodeCrucible/fix-terminal-resize',
      projectId: 'proj-1',
      createdAt: daysAgo(1),
      lastActiveAt: hoursAgo(2),
      baseBranch: 'main',
    },
    {
      id: 'sess-3',
      name: 'usage-tracking',
      branchName: 'session/usage-tracking',
      worktreePath: '/Users/dev/.codecrucible-worktrees/CodeCrucible/usage-tracking',
      projectId: 'proj-1',
      createdAt: daysAgo(5),
      lastActiveAt: hoursAgo(6),
      baseBranch: 'main',
    },
    {
      id: 'sess-4',
      name: 'editor-view',
      branchName: 'session/editor-view',
      worktreePath: '/Users/dev/.codecrucible-worktrees/CodeCrucible/editor-view',
      projectId: 'proj-1',
      createdAt: daysAgo(2),
      lastActiveAt: hoursAgo(1),
      baseBranch: 'main',
    },
  ],
  'proj-2': [
    {
      id: 'sess-5',
      name: 'auth-middleware',
      branchName: 'session/auth-middleware',
      worktreePath: '/Users/dev/.codecrucible-worktrees/my-api-service/auth-middleware',
      projectId: 'proj-2',
      createdAt: daysAgo(2),
      lastActiveAt: hoursAgo(4),
      baseBranch: 'main',
    },
    {
      id: 'sess-6',
      name: 'rate-limiting',
      branchName: 'session/rate-limiting',
      worktreePath: '/Users/dev/.codecrucible-worktrees/my-api-service/rate-limiting',
      projectId: 'proj-2',
      createdAt: daysAgo(1),
      lastActiveAt: hoursAgo(0.2),
      baseBranch: 'main',
    },
  ],
  'proj-3': [
    {
      id: 'sess-7',
      name: 'button-variants',
      branchName: 'session/button-variants',
      worktreePath: '/Users/dev/.codecrucible-worktrees/design-system/button-variants',
      projectId: 'proj-3',
      createdAt: daysAgo(4),
      lastActiveAt: hoursAgo(12),
      baseBranch: 'main',
    },
  ],
}

// --- Commits ---

export const mockCommits: Commit[] = [
  { hash: 'a1b2c3d', message: 'Add PR review panel with conversation tab', author: 'Alice', date: hoursAgo(1) },
  { hash: 'e4f5g6h', message: 'Add file tree with viewed-file tracking', author: 'Alice', date: hoursAgo(3) },
  { hash: 'i7j8k9l', message: 'Add checks tab with CI status display', author: 'Alice', date: hoursAgo(5) },
  { hash: 'm0n1o2p', message: 'Fix diff viewer for renamed files', author: 'Bob', date: hoursAgo(8) },
  { hash: 'q3r4s5t', message: 'Add syntax highlighting to diff viewer', author: 'Bob', date: hoursAgo(12) },
  { hash: 'u6v7w8x', message: 'Implement session status indicators', author: 'Alice', date: daysAgo(1) },
  { hash: 'y9z0a1b', message: 'Add notification badge to project tabs', author: 'Alice', date: daysAgo(1) },
  { hash: 'g5h6i7j', message: 'Fix terminal theme sync on settings change', author: 'Alice', date: daysAgo(2) },
  { hash: 'k8l9m0n', message: 'Add worktree creation from remote branch', author: 'Bob', date: daysAgo(3) },
  { hash: 'o1p2q3r', message: 'Implement draggable project tabs', author: 'Alice', date: daysAgo(3) },
  { hash: 's4t5u6v', message: 'Add usage tracking panel with rate limits', author: 'Bob', date: daysAgo(4) },
  { hash: 'w7x8y9z', message: 'Initial project setup with Electron + React', author: 'Alice', date: daysAgo(14) },
]

// --- File diffs ---

export const mockFileDiffs: FileDiff[] = [
  { filePath: 'src/renderer/components/pullrequests/PRReviewPanel.tsx', status: 'added', insertions: 142, deletions: 0 },
  { filePath: 'src/renderer/components/pullrequests/PRConversationTab.tsx', status: 'added', insertions: 89, deletions: 0 },
  { filePath: 'src/renderer/components/pullrequests/FileTree.tsx', status: 'added', insertions: 67, deletions: 0 },
  { filePath: 'src/renderer/stores/prReviewStore.ts', status: 'added', insertions: 54, deletions: 0 },
  { filePath: 'src/renderer/components/layout/SessionWorkspace.tsx', status: 'modified', insertions: 23, deletions: 8 },
  { filePath: 'src/shared/types.ts', status: 'modified', insertions: 18, deletions: 2 },
  { filePath: 'src/main/ipc/github.ts', status: 'modified', insertions: 45, deletions: 12 },
  { filePath: 'src/renderer/components/git/OldDiffViewer.tsx', status: 'deleted', insertions: 0, deletions: 94 },
]

export const mockWorkingFiles: FileDiff[] = [
  { filePath: 'src/renderer/components/pullrequests/PRReviewPanel.tsx', status: 'modified', insertions: 5, deletions: 2 },
  { filePath: 'src/renderer/stores/prStore.ts', status: 'modified', insertions: 3, deletions: 1 },
]

// --- Unified diff string for DiffViewer ---

export const mockUnifiedDiff = `diff --git a/src/renderer/components/pullrequests/PRReviewPanel.tsx b/src/renderer/components/pullrequests/PRReviewPanel.tsx
index 1111111..2222222 100644
--- a/src/renderer/components/pullrequests/PRReviewPanel.tsx
+++ b/src/renderer/components/pullrequests/PRReviewPanel.tsx
@@ -1,6 +1,8 @@
 import React from 'react'
+import { TabBar, Tab } from '../ui'
+import { PRConversationTab } from './PRConversationTab'
 import { useSessionStore } from '../../stores/sessionStore'
-import { usePRStore } from '../../stores/prStore'
+import { usePRReviewStore } from '../../stores/prReviewStore'

 export function PRReviewPanel() {
-  const { activePRNumber } = useSessionStore()
+  const { activePRNumber } = useSessionStore()
+  const { files, selectedFile, setSelectedFile } = usePRReviewStore()
+
+  if (!activePRNumber) return null
+
   return (
-    <div className="p-4">
-      <h2>PR #{activePRNumber}</h2>
+    <div className="flex flex-col h-full">
+      <TabBar>
+        <Tab label="Conversation" />
+        <Tab label="Files" />
+        <Tab label="Checks" />
+        <Tab label="Commits" />
+      </TabBar>
+      <div className="flex-1 min-h-0 flex">
+        <FileTree files={files} selected={selectedFile} onSelect={setSelectedFile} />
+        <PRConversationTab prNumber={activePRNumber} />
+      </div>
     </div>
   )
 }`

// --- Pull Requests ---

export const mockPullRequests: PullRequest[] = [
  {
    number: 42,
    title: 'Add PR review panel with conversation and checks',
    headRefName: 'session/add-pr-review',
    baseRefName: 'main',
    author: 'alice',
    assignees: ['alice'],
    requestedReviewers: ['bob'],
    createdAt: daysAgo(3),
    updatedAt: hoursAgo(1),
    isDraft: false,
    state: 'OPEN',
    ciStatus: 'pending',
    labels: [
      { name: 'enhancement', color: 'a2eeef' },
      { name: 'needs-review', color: 'd4c5f9' },
    ],
    commentsCount: 4,
    reviews: [],
  },
  {
    number: 38,
    title: 'Fix terminal resize handling on split panes',
    headRefName: 'session/fix-terminal-resize',
    baseRefName: 'main',
    author: 'bob',
    assignees: [],
    requestedReviewers: ['alice'],
    createdAt: daysAgo(2),
    updatedAt: hoursAgo(5),
    isDraft: false,
    state: 'OPEN',
    ciStatus: 'success',
    labels: [{ name: 'bug', color: 'd73a4a' }],
    commentsCount: 2,
    reviews: [{ author: 'carol', state: 'APPROVED', submittedAt: hoursAgo(4) }],
  },
  {
    number: 35,
    title: 'WIP: Add code editor with file explorer',
    headRefName: 'session/editor-view',
    baseRefName: 'main',
    author: 'alice',
    assignees: ['alice'],
    requestedReviewers: [],
    createdAt: daysAgo(4),
    updatedAt: daysAgo(1),
    isDraft: true,
    state: 'OPEN',
    ciStatus: 'failure',
    labels: [{ name: 'wip', color: 'fbca04' }],
    commentsCount: 0,
    reviews: [],
  },
  {
    number: 31,
    title: 'Add usage tracking panel with rate limits',
    headRefName: 'session/usage-tracking',
    baseRefName: 'main',
    author: 'bob',
    assignees: ['bob'],
    requestedReviewers: ['alice'],
    createdAt: daysAgo(5),
    updatedAt: hoursAgo(6),
    isDraft: false,
    state: 'MERGED',
    ciStatus: 'success',
    labels: [],
    commentsCount: 8,
    reviews: [{ author: 'alice', state: 'APPROVED', submittedAt: hoursAgo(7) }],
  },
]

export const mockPRDetail: PRDetail = {
  body: '## Summary\n\nAdds a full PR review panel with:\n- Conversation tab showing PR description and comments\n- Checks tab with CI/CD status\n- File tree with viewed tracking\n- Inline diff viewer\n\n## Test Plan\n- [x] Open a PR from the sidebar\n- [x] Verify conversation renders markdown\n- [x] Verify checks show pass/fail status\n- [x] Verify file tree marks viewed files',
  author: 'alice',
  title: 'Add PR review panel with conversation and checks',
  createdAt: daysAgo(3),
  baseRefName: 'main',
  headRefName: 'session/add-pr-review',
  baseRefOid: 'deadbeef00000000000000000000000000000000',
  headRefOid: 'cafef00d00000000000000000000000000000000',
  requestedReviewers: ['carol'],
  reviews: [
    { author: 'bob', state: 'APPROVED', submittedAt: hoursAgo(2) },
  ],
}

/** The PR review panel's data for any mock PR: #42 is the detailed one, the rest follow the list. */
export const mockPRDetailFor = (number: number): PRDetail => {
  const pr = mockPullRequests.find((p) => p.number === number)
  if (!pr || number === 42) return mockPRDetail
  const { title, author, createdAt, baseRefName, headRefName, requestedReviewers, reviews } = pr
  return { ...mockPRDetail, title, author, createdAt, baseRefName, headRefName, requestedReviewers, reviews }
}

export const mockPRFiles: PRFile[] = [
  { path: 'src/renderer/components/pullrequests/PRReviewPanel.tsx', additions: 142, deletions: 0, status: 'added' },
  { path: 'src/renderer/components/pullrequests/PRConversationTab.tsx', additions: 89, deletions: 0, status: 'added' },
  { path: 'src/renderer/components/pullrequests/FileTree.tsx', additions: 67, deletions: 0, status: 'added' },
  { path: 'src/renderer/stores/prReviewStore.ts', additions: 54, deletions: 0, status: 'added' },
  { path: 'src/renderer/components/layout/SessionWorkspace.tsx', additions: 23, deletions: 8, status: 'modified' },
  { path: 'src/shared/types.ts', additions: 18, deletions: 2, status: 'modified' },
]

export const mockPRConversationComments: PRConversationComment[] = [
  {
    id: 1,
    body: 'This looks great! The tab structure is clean and the file tree is a nice touch. One question: should we add keyboard navigation to the file tree?',
    author: 'bob',
    createdAt: hoursAgo(2),
  },
  {
    id: 2,
    body: 'Good call — I\'ll add arrow key navigation using the existing `useRovingIndex` hook. Should be straightforward since `ListBox` already supports it.',
    author: 'alice',
    createdAt: hoursAgo(1),
  },
]

export const mockPRChecks: PRCheck[] = [
  { name: 'build', status: 'completed', conclusion: 'success', startedAt: hoursAgo(2), completedAt: hoursAgo(1.9), detailsUrl: null },
  { name: 'lint', status: 'completed', conclusion: 'success', startedAt: hoursAgo(2), completedAt: hoursAgo(1.95), detailsUrl: null },
  { name: 'typecheck', status: 'completed', conclusion: 'success', startedAt: hoursAgo(2), completedAt: hoursAgo(1.85), detailsUrl: null },
  { name: 'e2e-tests', status: 'in_progress', conclusion: null, startedAt: hoursAgo(0.5), completedAt: null, detailsUrl: null },
]

const checkUrl = (name: string) => `https://github.com/example/codecrucible/actions/${name}`

export const mockPRChecksFor = (number: number): PRCheck[] => {
  const passed = mockPRChecks.filter((c) => c.conclusion === 'success').map((c) => ({ ...c, detailsUrl: checkUrl(c.name) }))
  if (number === 42) return mockPRChecks
  if (number !== 35) return passed
  const ended = { status: 'completed' as const, startedAt: hoursAgo(2), completedAt: hoursAgo(1.8) }
  return [
    ...passed,
    { ...ended, name: 'unit-tests', conclusion: 'failure', detailsUrl: checkUrl('unit-tests') },
    { ...ended, name: 'e2e-tests', conclusion: 'timed_out', completedAt: hoursAgo(1), detailsUrl: checkUrl('e2e-tests') },
    { ...ended, name: 'deploy-preview', conclusion: 'cancelled', detailsUrl: null },
    { ...ended, name: 'docs', conclusion: 'skipped', detailsUrl: null },
  ]
}

export const mockPRReviewThreads: PRReviewThread[] = [
  {
    id: 'PRRT_1',
    path: 'src/renderer/components/pullrequests/PRReviewPanel.tsx',
    line: 42,
    startLine: null,
    side: 'RIGHT',
    isResolved: false,
    rootCommentId: 201,
    comments: [
      {
        id: 201,
        body: 'Consider memoizing this callback to avoid re-renders.',
        path: 'src/renderer/components/pullrequests/PRReviewPanel.tsx',
        line: 42,
        side: 'RIGHT',
        author: 'bob',
        createdAt: hoursAgo(2),
      },
      {
        id: 202,
        body: 'Good catch — wrapping it in `useCallback`.',
        path: 'src/renderer/components/pullrequests/PRReviewPanel.tsx',
        line: 42,
        side: 'RIGHT',
        author: 'alice',
        createdAt: hoursAgo(1.5),
        inReplyToId: 201,
      },
    ],
  },
  {
    id: 'PRRT_2',
    path: 'src/renderer/stores/prReviewStore.ts',
    line: 15,
    startLine: 12,
    side: 'RIGHT',
    isResolved: true,
    rootCommentId: 203,
    comments: [
      {
        id: 203,
        body: 'Should this initial state live in a constant?',
        path: 'src/renderer/stores/prReviewStore.ts',
        line: 15,
        side: 'RIGHT',
        author: 'bob',
        createdAt: hoursAgo(3),
      },
    ],
  },
]

export const mockPRComments: PRComment[] = [
  {
    id: 101,
    body: 'Consider memoizing this callback to avoid re-renders',
    path: 'src/renderer/components/pullrequests/PRReviewPanel.tsx',
    line: 42,
    side: 'RIGHT',
    author: 'bob',
    createdAt: hoursAgo(2),
  },
]

export const mockPRCommits: Commit[] = [
  { hash: 'abc123', message: 'Add basic PR review panel skeleton', author: 'alice', date: daysAgo(3) },
  { hash: 'def456', message: 'Add conversation tab with markdown rendering', author: 'alice', date: daysAgo(2) },
  { hash: 'ghi789', message: 'Add checks tab and file tree', author: 'alice', date: daysAgo(1) },
  { hash: 'jkl012', message: 'Add viewed-file tracking and keyboard nav', author: 'alice', date: hoursAgo(3) },
]

// --- Usage ---

export const mockSessionUsage: SessionUsage = {
  sessionId: 'sess-1',
  rateLimits: {
    fiveHour: { usedPercentage: 34, resetsAt: Math.floor(Date.now() / 1000) + 12000 },
    sevenDay: { usedPercentage: 12, resetsAt: Math.floor(Date.now() / 1000) + 400000 },
  },
  cost: {
    totalCostUsd: 2.47,
    totalDurationMs: 1800000,
    totalApiDurationMs: 900000,
    totalLinesAdded: 342,
    totalLinesRemoved: 87,
  },
  updatedAt: Date.now(),
}

const otherSessionUsage = (sessionId: string, totalCostUsd: number, minutes: number): SessionUsage => ({
  ...mockSessionUsage,
  sessionId,
  rateLimits: undefined,
  cost: { ...mockSessionUsage.cost, totalCostUsd, totalDurationMs: minutes * 60_000 },
})

export const mockSessionUsages: Record<string, SessionUsage> = {
  'sess-1': mockSessionUsage,
  'sess-2': otherSessionUsage('sess-2', 6.13, 74),
  'sess-3': otherSessionUsage('sess-3', 0.82, 9),
}

export const mockUsageStats: UsageStats = {
  dailyActivity: [
    { date: daysAgo(6).split('T')[0], messageCount: 45, sessionCount: 3, toolCallCount: 120 },
    { date: daysAgo(5).split('T')[0], messageCount: 62, sessionCount: 4, toolCallCount: 180 },
    { date: daysAgo(4).split('T')[0], messageCount: 38, sessionCount: 2, toolCallCount: 95 },
    { date: daysAgo(3).split('T')[0], messageCount: 71, sessionCount: 5, toolCallCount: 210 },
    { date: daysAgo(2).split('T')[0], messageCount: 55, sessionCount: 3, toolCallCount: 150 },
    { date: daysAgo(1).split('T')[0], messageCount: 83, sessionCount: 6, toolCallCount: 240 },
    { date: now.toISOString().split('T')[0], messageCount: 29, sessionCount: 2, toolCallCount: 78 },
  ],
  totalSessions: 47,
  totalMessages: 1250,
}

export const mockPlanUsage: PlanUsage = {
  subscriptionType: 'max',
  available: true,
  limits: [
    { id: 'session', label: 'Session (5h)', scope: 'session', usedPercentage: 34, resetsAt: Math.floor(Date.now() / 1000) + 12000 },
    { id: 'week', label: 'Week (all models)', scope: 'week', usedPercentage: 12, resetsAt: Math.floor(Date.now() / 1000) + 400000 },
    { id: 'model:fable', label: 'Fable', scope: 'model', usedPercentage: 71, resetsAt: Math.floor(Date.now() / 1000) + 400000 },
    { id: 'model:opus', label: 'Opus', scope: 'model', usedPercentage: 38, resetsAt: Math.floor(Date.now() / 1000) + 400000 },
  ],
  extraUsage: { enabled: true, usedAmount: 12.4, limitAmount: 50, currency: 'USD', usedPercentage: 24.8 },
  fetchedAt: Date.now(),
}

// --- Token usage ---

/** One conversation or sub-agent as written below; everything above it is added up. */
interface MockUsageNode {
  id: string
  kind: TokenUsageNode['kind']
  label: string
  detail?: string
  sessionId?: string
  /** Its own requests, and when the last of them ran. */
  own?: ModelTokenUsage[]
  hoursAgo?: number
  children?: MockUsageNode[]
}

/** Tokens in thousands: input, output, cache read, cache write. */
const used = (
  model: string,
  [input, output, cacheRead, cacheWrite]: [number, number, number, number],
  { fast = false, webSearches = 0 } = {}
): ModelTokenUsage => {
  const tokens: TokenCounts = {
    input: input * 1000,
    output: output * 1000,
    cacheRead: cacheRead * 1000,
    cacheWrite5m: 0,
    cacheWrite1h: cacheWrite * 1000,
    webSearches,
  }
  return { model, fast, tokens, cost: priceRequest({ model, tokens, fast, combined: true }) }
}

const mockUsageTree: MockUsageNode = {
  id: 'proj-1',
  kind: 'project',
  label: 'CodeCrucible',
  children: [
    {
      id: 'sess-2',
      kind: 'session',
      label: 'fix-terminal-resize',
      children: [
        {
          id: 'conv-2a',
          kind: 'agent',
          label: 'Agent',
          hoursAgo: 2,
          own: [used('claude-opus-5-6', [21, 92, 7200, 118])],
          children: [
            {
              id: 'conv-2a:1',
              kind: 'subagent',
              label: 'Trace resize events through the terminal',
              detail: 'Explore',
              hoursAgo: 3,
              own: [used('claude-haiku-5-5', [48, 21, 2900, 210])],
              children: [
                {
                  id: 'conv-2a:1:1',
                  kind: 'subagent',
                  label: 'Compare xterm fit addon versions',
                  detail: 'general-purpose',
                  hoursAgo: 3,
                  own: [used('glm-5', [36, 5, 410, 0])],
                },
              ],
            },
            {
              id: 'conv-2a:2',
              kind: 'subagent',
              label: 'Write the resize tests',
              detail: 'general-purpose',
              hoursAgo: 2,
              own: [used('claude-sonnet-5-6', [12, 34, 2600, 74], { webSearches: 4 })],
            },
          ],
        },
        {
          id: 'conv-2b',
          kind: 'agent',
          label: 'Agent 1',
          hoursAgo: 26,
          own: [used('claude-opus-5-6', [6, 11, 540, 19], { fast: true })],
        },
      ],
    },
    {
      id: 'sess-1',
      kind: 'session',
      label: 'add-pr-review',
      children: [
        {
          id: 'conv-1a',
          kind: 'agent',
          label: 'Agent',
          hoursAgo: 0.5,
          own: [used('claude-opus-5-6', [9, 41, 2800, 52])],
          children: [
            {
              id: 'conv-1a:1',
              kind: 'subagent',
              label: 'Review the comment thread code',
              detail: 'code-reviewer',
              hoursAgo: 1,
              own: [used('claude-sonnet-5-6', [7, 22, 1500, 32])],
            },
            {
              id: 'conv-1a:2',
              kind: 'subagent',
              label: 'Find where review comments are loaded',
              detail: 'Explore',
              hoursAgo: 20,
              own: [used('claude-haiku-5-5', [18, 7, 860, 62])],
            },
          ],
        },
      ],
    },
    {
      id: 'sess-3',
      kind: 'session',
      label: 'usage-tracking',
      children: [
        {
          id: 'conv-3a',
          kind: 'agent',
          label: 'Agent',
          hoursAgo: 80,
          own: [used('claude-sonnet-5-6', [14, 33, 2700, 48])],
        },
      ],
    },
    {
      id: 'other:main-checkout',
      kind: 'other',
      label: 'Main checkout',
      detail: 'Not part of a session',
      children: [
        {
          id: 'conv-m1',
          kind: 'agent',
          label: 'Explain how sessions are stored',
          hoursAgo: 50,
          own: [used('claude-haiku-5-5', [31, 16, 1100, 95])],
        },
        {
          id: 'conv-m2',
          kind: 'agent',
          label: 'Draft the release notes',
          hoursAgo: 15 * 24,
          own: [used('claude-opus-5-6', [5, 14, 620, 27])],
        },
      ],
    },
  ],
}

/** The same models added together, most expensive first. */
function sumModels(lists: ModelTokenUsage[][]): ModelTokenUsage[] {
  const sums = new Map<string, ModelTokenUsage>()
  const add = <T extends object>(a: T, b: T) =>
    Object.fromEntries(Object.entries(a).map(([key, value]) => [key, value + b[key as keyof T]])) as T
  for (const m of lists.flat()) {
    const key = `${m.model}:${m.fast}`
    const sum = sums.get(key)
    sums.set(
      key,
      sum ? { ...sum, tokens: add(sum.tokens, m.tokens), cost: sum.cost && m.cost && add(sum.cost, m.cost) } : m
    )
  }
  return [...sums.values()].sort((a, b) => (b.cost?.total ?? 0) - (a.cost?.total ?? 0))
}

const nodeCost = (node: TokenUsageNode) => node.models.reduce((sum, m) => sum + (m.cost?.total ?? 0), 0)

function buildUsageNode({ own = [], hoursAgo: age, children = [], ...node }: MockUsageNode, since: number): TokenUsageNode {
  const at = age === undefined ? null : now.getTime() - age * 3600000
  const ownInRange = at !== null && at >= since ? own : []
  const built = children
    .map((child) => buildUsageNode({ sessionId: node.kind === 'session' ? node.id : node.sessionId, ...child }, since))
    .filter((child) => child.models.length > 0)
    .sort((a, b) => nodeCost(b) - nodeCost(a))
  const times = [ownInRange.length > 0 ? at : null, ...built.map((c) => c.lastAt)].filter((t) => t !== null)
  return {
    ...node,
    sessionId: node.kind === 'session' ? node.id : node.sessionId,
    models: sumModels([ownInRange, ...built.map((c) => c.models)]),
    own: ownInRange,
    lastAt: times.length > 0 ? Math.max(...times) : null,
    children: built,
  }
}

/** Only the first project has been used. Requests before `since` are left out, as in the app. */
export function mockTokenUsage(projectId: string, since = 0): TokenUsageReport {
  const tree: MockUsageNode =
    projectId === 'proj-1'
      ? mockUsageTree
      : { id: projectId, kind: 'project', label: mockProjects.find((p) => p.id === projectId)?.name ?? projectId }
  const sessions = buildUsageNode(tree, 0).children.filter((c) => c.kind === 'session')
  return {
    root: buildUsageNode(tree, since),
    lifetime: Object.fromEntries(sessions.map((s) => [s.id, s.models])),
    generatedAt: Date.now(),
  }
}

// --- Notes ---

export const mockNotes: Note[] = [
  {
    id: 'note-1',
    title: 'PR Review Checklist',
    content: '- Check for proper error handling\n- Verify keyboard navigation\n- Ensure toast messages show raw errors\n- Test with large PRs (300+ files)',
    createdAt: daysAgo(5),
    updatedAt: daysAgo(1),
  },
  {
    id: 'note-2',
    title: 'Architecture Notes',
    content: 'All IPC channels in shared/constants.ts\nRenderer → preload → main process\nZustand for all state management',
    createdAt: daysAgo(10),
    updatedAt: daysAgo(3),
  },
]

// --- File tree ---

export const mockFileTree: FileEntry[] = [
  { name: 'src', path: '/Users/dev/repos/CodeCrucible/src', isDirectory: true },
  { name: 'package.json', path: '/Users/dev/repos/CodeCrucible/package.json', isDirectory: false },
  { name: 'tsconfig.json', path: '/Users/dev/repos/CodeCrucible/tsconfig.json', isDirectory: false },
  { name: 'README.md', path: '/Users/dev/repos/CodeCrucible/README.md', isDirectory: false },
  { name: 'electron.vite.config.ts', path: '/Users/dev/repos/CodeCrucible/electron.vite.config.ts', isDirectory: false },
]

export const mockFileTreeSrc: FileEntry[] = [
  { name: 'main', path: '/Users/dev/repos/CodeCrucible/src/main', isDirectory: true },
  { name: 'preload', path: '/Users/dev/repos/CodeCrucible/src/preload', isDirectory: true },
  { name: 'renderer', path: '/Users/dev/repos/CodeCrucible/src/renderer', isDirectory: true },
  { name: 'shared', path: '/Users/dev/repos/CodeCrucible/src/shared', isDirectory: true },
]

export const mockFileTreeRenderer: FileEntry[] = [
  { name: 'App.tsx', path: '/Users/dev/repos/CodeCrucible/src/renderer/App.tsx', isDirectory: false },
  { name: 'index.tsx', path: '/Users/dev/repos/CodeCrucible/src/renderer/index.tsx', isDirectory: false },
  { name: 'components', path: '/Users/dev/repos/CodeCrucible/src/renderer/components', isDirectory: true },
  { name: 'stores', path: '/Users/dev/repos/CodeCrucible/src/renderer/stores', isDirectory: true },
  { name: 'hooks', path: '/Users/dev/repos/CodeCrucible/src/renderer/hooks', isDirectory: true },
  { name: 'styles', path: '/Users/dev/repos/CodeCrucible/src/renderer/styles', isDirectory: true },
  { name: 'types', path: '/Users/dev/repos/CodeCrucible/src/renderer/types', isDirectory: true },
]

// --- Mock file content for editor ---

export const mockFileContent = `import React, { useEffect, useState } from 'react'
import { ProjectTabs } from './components/layout/ProjectTabs'
import { SessionSidebar } from './components/layout/SessionSidebar'
import { SessionWorkspace } from './components/layout/SessionWorkspace'
import { EditorWorkspace } from './components/editor/EditorWorkspace'
import { useEditorStore } from './stores/editorStore'
import { RightActivityBar } from './components/layout/RightActivityBar'
import { useProjectStore } from './stores/projectStore'
import { useSessionStore } from './stores/sessionStore'

export default function App() {
  const { loadProjects, loadAccounts, projects } = useProjectStore()
  const { activeSessionId } = useSessionStore()
  const { editorMode } = useEditorStore()

  useEffect(() => {
    Promise.all([loadProjects(), loadAccounts()])
  }, [loadProjects, loadAccounts])

  return (
    <div className="h-full flex flex-col">
      <ProjectTabs />
      <div className="flex-1 flex min-h-0">
        <SessionSidebar />
        {editorMode ? <EditorWorkspace /> : <SessionWorkspace />}
        <RightActivityBar />
      </div>
    </div>
  )
}
`

// --- Terminal output simulation ---

export const mockTerminalOutput = [
  '\x1b[1;34m╭─\x1b[0m\x1b[1;34m────────────────────────────────────────────────────╮\x1b[0m\r\n',
  '\x1b[1;34m│\x1b[0m \x1b[1;37mClaude Code\x1b[0m \x1b[2mv1.0.23\x1b[0m                                   \x1b[1;34m│\x1b[0m\r\n',
  '\x1b[1;34m╰─\x1b[0m\x1b[1;34m────────────────────────────────────────────────────╯\x1b[0m\r\n',
  '\r\n',
  '\x1b[2mTip: Use /help for available commands\x1b[0m\r\n',
  '\r\n',
  '\x1b[1;36m>\x1b[0m Add a PR review panel with conversation tab, checks, and file tree\r\n',
  '\r\n',
  '\x1b[1;33m⏺\x1b[0m I\'ll implement the PR review panel. Let me start by examining the existing code.\r\n',
  '\r\n',
  '  \x1b[2mReading\x1b[0m src/renderer/components/layout/SessionWorkspace.tsx\r\n',
  '  \x1b[2mReading\x1b[0m src/shared/types.ts\r\n',
  '  \x1b[2mReading\x1b[0m src/renderer/stores/sessionStore.ts\r\n',
  '\r\n',
  '\x1b[1;33m⏺\x1b[0m I\'ll create the PR review panel with the following structure:\r\n',
  '\r\n',
  '  1. \x1b[1mPRReviewPanel\x1b[0m — main container with tab navigation\r\n',
  '  2. \x1b[1mPRConversationTab\x1b[0m — PR description, timeline, comments\r\n',
  '  3. \x1b[1mFileTree\x1b[0m — file list with viewed tracking\r\n',
  '  4. \x1b[1mPRChecksTab\x1b[0m — CI/CD status display\r\n',
  '\r\n',
  '  \x1b[32mCreating\x1b[0m src/renderer/components/pullrequests/PRReviewPanel.tsx\r\n',
  '  \x1b[32mCreating\x1b[0m src/renderer/components/pullrequests/PRConversationTab.tsx\r\n',
  '  \x1b[32mCreating\x1b[0m src/renderer/components/pullrequests/FileTree.tsx\r\n',
  '  \x1b[32mCreating\x1b[0m src/renderer/stores/prReviewStore.ts\r\n',
  '  \x1b[33mEditing\x1b[0m  src/renderer/components/layout/SessionWorkspace.tsx\r\n',
  '  \x1b[33mEditing\x1b[0m  src/shared/types.ts\r\n',
  '\r\n',
  '\x1b[1;33m⏺\x1b[0m The PR review panel is now complete. Here\'s what I built:\r\n',
  '\r\n',
  '  \x1b[1;32m✓\x1b[0m Conversation tab with markdown rendering\r\n',
  '  \x1b[1;32m✓\x1b[0m Checks tab showing CI status (pass/fail/pending)\r\n',
  '  \x1b[1;32m✓\x1b[0m File tree with viewed-file tracking\r\n',
  '  \x1b[1;32m✓\x1b[0m Inline diff viewer with syntax highlighting\r\n',
  '  \x1b[1;32m✓\x1b[0m Keyboard navigation via useRovingIndex\r\n',
  '\r\n',
  '  \x1b[2mFiles: 4 created, 2 modified (+394/-22 lines)\x1b[0m\r\n',
  '\r\n',
  '\x1b[1;36m>\x1b[0m ',
]

// --- Custom Buttons ---

export const mockButtons: CustomButton[] = [
  {
    id: 'btn-1',
    label: 'Run Tests',
    icon: 'Play',
    placement: 'session-toolbar',
    actionType: 'shell',
    executionMode: 'background',
    command: 'npm test',
    scope: { type: 'global' },
    order: 0,
  },
  {
    id: 'btn-2',
    label: 'Lint & Fix',
    icon: 'Wrench',
    placement: 'session-toolbar',
    actionType: 'shell',
    executionMode: 'terminal',
    command: 'npm run lint -- --fix',
    scope: { type: 'global' },
    order: 1,
  },
  {
    id: 'btn-3',
    label: 'Review Code',
    icon: 'Eye',
    placement: 'session-toolbar',
    actionType: 'claude',
    executionMode: 'terminal',
    command: 'Review the changes in this branch and suggest improvements',
    scope: { type: 'all-projects' },
    order: 2,
  },
  {
    id: 'btn-4',
    label: 'Build',
    icon: 'Hammer',
    placement: 'project-tabs',
    actionType: 'shell',
    executionMode: 'background',
    command: 'npm run build',
    scope: { type: 'global' },
    order: 0,
  },
  {
    id: 'btn-5',
    label: 'Deploy',
    icon: 'Rocket',
    placement: 'project-tabs',
    actionType: 'shell',
    executionMode: 'background',
    command: 'npm run deploy',
    scope: { type: 'projects', projectIds: ['proj-1'] },
    order: 1,
    confirmMessage: 'Are you sure you want to deploy to production?',
    groupId: 'grp-1',
  },
  {
    id: 'btn-6',
    label: 'Deploy Staging',
    icon: 'Cloud',
    placement: 'project-tabs',
    actionType: 'shell',
    executionMode: 'background',
    command: 'npm run deploy:staging',
    scope: { type: 'projects', projectIds: ['proj-1'] },
    order: 2,
    groupId: 'grp-1',
  },
  {
    id: 'btn-7',
    label: 'Sync',
    icon: 'RefreshCw',
    placement: 'right-activity-bar',
    actionType: 'shell',
    executionMode: 'background',
    command: 'git fetch --all && git pull',
    scope: { type: 'global' },
    order: 0,
  },
]

export const mockButtonGroups: CustomButtonGroup[] = [
  {
    id: 'grp-1',
    label: 'Deploy',
    icon: 'Rocket',
    placement: 'project-tabs',
    scope: { type: 'projects', projectIds: ['proj-1'] },
    order: 1,
  },
]

// --- Startup Prompts ---

export const mockStartupPrompts: Record<string, StartupPrompt[]> = {
  'proj-1': [
    {
      id: 'sp-1',
      label: 'Notion Ticket',
      command: '/notion-ticket {{input}}',
      inputLabel: 'Ticket URL or ID',
      inputPlaceholder: 'https://notion.so/…',
      order: 0,
    },
    {
      id: 'sp-2',
      label: 'Plan first',
      command: 'Take a moment to plan before you start coding. Read the relevant files and outline the approach.',
      order: 1,
    },
    {
      id: 'sp-3',
      label: 'Run tests',
      command: '/run-tests',
      order: 2,
    },
  ],
  'proj-2': [],
}

// --- Review loop ---

export const mockReviewLoopSettings: ReviewLoopSettings = {
  workspace: {
    enabled: true,
    variant: 'pro',
    maxIterations: 5,
    consecutiveCleanRounds: 2,
    headless: true,
  },
  projectOverrides: {
    'proj-2': { enabled: false },
  },
}

// Relative, so a running loop shows a believable elapsed time (4m).
const baseTime = Date.now() - 250_000

/**
 * A representative "running" review loop snapshot — round 1 has finished
 * (with 2 fixes applied + 1 deferred), round 2 is mid-triage. Designed to
 * exercise every UI element in the panel: status pill, cost, decisions,
 * skipped/deferred summary, log.
 */
export const mockReviewLoopRunning: ReviewLoopState = {
  sessionId: 'sess-1',
  branch: 'session/add-pr-review',
  baseBranch: 'main',
  worktreePath: '/Users/dev/.codecrucible-worktrees/CodeCrucible/add-pr-review',
  variant: 'pro',
  status: 'running',
  currentPhase: 'triage',
  iteration: 2,
  startedAt: new Date(baseTime).toISOString(),
  skippedIssues: [
    {
      id: 'r1-3',
      title: 'Duplicate retry logic in pr.service vs git.service',
      description: 'Both files re-implement exponential backoff. Could be extracted but is pre-existing code.',
      file: 'src/main/services/pr.service.ts',
      line: 88,
      category: 'style',
      introducedInPR: false,
      decision: 'defer',
      justification: 'Pre-existing duplication on main; out of scope for this PR. File a follow-up to extract a shared backoff helper.',
    },
  ],
  rounds: [
    {
      index: 1,
      startedAt: new Date(baseTime + 1_000).toISOString(),
      endedAt: new Date(baseTime + 92_000).toISOString(),
      phase: 'idle',
      phaseSlots: [
        { phase: 'review', status: 'completed' },
        { phase: 'triage', status: 'completed' },
        { phase: 'fix', status: 'completed' },
      ],
      log: [
        '[2026-04-30T13:00:01Z] Reviewing diff between session/add-pr-review and main…',
        '[2026-04-30T13:00:34Z] Review found 3 candidate issues.',
        '[2026-04-30T13:00:34Z] Triaging 3 issues (one sub-agent each)…',
        '[2026-04-30T13:01:18Z] Triage complete: 2 to fix, 1 skipped/deferred.',
        '[2026-04-30T13:01:18Z] Applying fixes, committing, and pushing…',
        '[2026-04-30T13:01:32Z] Fix phase complete.',
      ],
      rawIssues: [
        {
          id: 'r1-1',
          title: 'Race condition between PR list refresh and selection',
          description: 'When refresh fires while the user is mid-click, the previous selection can land on a removed PR.',
          file: 'src/renderer/stores/prStore.ts',
          line: 142,
          category: 'bug',
        },
        {
          id: 'r1-2',
          title: 'Missing await on github.markPRSeen',
          description: 'Promise rejection silently swallowed; seen state never persists if the API errors.',
          file: 'src/renderer/components/pullrequests/PRListItem.tsx',
          line: 56,
          category: 'bug',
        },
        {
          id: 'r1-3',
          title: 'Duplicate retry logic in pr.service vs git.service',
          description: 'Both files re-implement exponential backoff. Could be extracted but is pre-existing code.',
          file: 'src/main/services/pr.service.ts',
          line: 88,
          category: 'style',
        },
      ],
      triaged: [
        {
          id: 'r1-1',
          title: 'Race condition between PR list refresh and selection',
          description: 'When refresh fires while the user is mid-click, the previous selection can land on a removed PR.',
          file: 'src/renderer/stores/prStore.ts',
          line: 142,
          category: 'bug',
          introducedInPR: true,
          decision: 'fix',
          justification: 'Real bug introduced by the new refresh polling. Guard the selection update against the in-flight click.',
        },
        {
          id: 'r1-2',
          title: 'Missing await on github.markPRSeen',
          description: 'Promise rejection silently swallowed; seen state never persists if the API errors.',
          file: 'src/renderer/components/pullrequests/PRListItem.tsx',
          line: 56,
          category: 'bug',
          introducedInPR: true,
          decision: 'fix',
          justification: 'Confirmed missing await — added in this PR. Awaiting and surfacing the error keeps state consistent.',
        },
        {
          id: 'r1-3',
          title: 'Duplicate retry logic in pr.service vs git.service',
          description: 'Both files re-implement exponential backoff. Could be extracted but is pre-existing code.',
          file: 'src/main/services/pr.service.ts',
          line: 88,
          category: 'style',
          introducedInPR: false,
          decision: 'defer',
          justification: 'Pre-existing duplication on main; out of scope for this PR. File a follow-up to extract a shared backoff helper.',
        },
      ],
    },
    {
      index: 2,
      startedAt: new Date(baseTime + 95_000).toISOString(),
      phase: 'triage',
      phaseSlots: [
        { phase: 'review', status: 'completed' },
        { phase: 'triage', status: 'running' },
        { phase: 'fix', status: 'pending' },
      ],
      log: [
        '[2026-04-30T13:01:35Z] Reviewing diff between session/add-pr-review and main…',
        '[2026-04-30T13:02:03Z] Review found 2 candidate issues.',
        '[2026-04-30T13:02:03Z] Triaging 2 issues (one sub-agent each)…',
      ],
      rawIssues: [
        {
          id: 'r2-1',
          title: 'PR review thread loader leaks listener on unmount',
          description: 'effect adds an event listener but the cleanup is keyed off the wrong dependency.',
          file: 'src/renderer/components/pullrequests/PRReviewPanel.tsx',
          line: 211,
          category: 'bug',
        },
        {
          id: 'r2-2',
          title: 'Inline thread CSS class typo',
          description: '`text-sucess` should be `text-success`; falls back to default colour.',
          file: 'src/renderer/components/pullrequests/InlineThread.tsx',
          line: 47,
          category: 'style',
        },
      ],
      triaged: [],
    },
  ],
}

/** A "completed" snapshot — converged after 2 clean rounds following round 1. */
export const mockReviewLoopCompleted: ReviewLoopState = {
  ...mockReviewLoopRunning,
  status: 'completed',
  currentPhase: 'idle',
  iteration: 3,
  endedAt: new Date(baseTime + 240_000).toISOString(),
  stopReason: 'converged',
  rounds: [
    // Reuse round 1 from the running mock (with its 2 fixes + 1 defer)…
    mockReviewLoopRunning.rounds[0],
    // …then two clean rounds that triggered the converged stop.
    {
      index: 2,
      startedAt: new Date(baseTime + 95_000).toISOString(),
      endedAt: new Date(baseTime + 165_000).toISOString(),
      phase: 'idle',
      phaseSlots: [
        { phase: 'review', status: 'completed' },
        { phase: 'triage', status: 'skipped' },
        { phase: 'fix', status: 'skipped' },
      ],
      log: [
        '[2026-04-30T13:01:35Z] Reviewing diff between session/add-pr-review and main…',
        '[2026-04-30T13:02:08Z] Review found 0 candidate issues.',
        '[2026-04-30T13:02:08Z] No issues to triage; skipping.',
        '[2026-04-30T13:02:08Z] No fixable issues in this round (1 clean round so far).',
      ],
      rawIssues: [],
      triaged: [],
    },
    {
      index: 3,
      startedAt: new Date(baseTime + 170_000).toISOString(),
      endedAt: new Date(baseTime + 240_000).toISOString(),
      phase: 'idle',
      phaseSlots: [
        { phase: 'review', status: 'completed' },
        { phase: 'triage', status: 'skipped' },
        { phase: 'fix', status: 'skipped' },
      ],
      log: [
        '[2026-04-30T13:02:50Z] Reviewing diff between session/add-pr-review and main…',
        '[2026-04-30T13:03:24Z] Review found 0 candidate issues.',
        '[2026-04-30T13:03:24Z] No issues to triage; skipping.',
        '[2026-04-30T13:03:24Z] No fixable issues in this round (2 clean rounds so far).',
      ],
      rawIssues: [],
      triaged: [],
    },
  ],
}

/**
 * Headless run (the default `-p` mode): the phases have no PTY/terminalId, so
 * the panel streams each phase's `claude -p` transcript read-only. Review +
 * triage are frozen; the fix phase is mid-stream.
 */
export const mockReviewLoopHeadless: ReviewLoopState = {
  sessionId: 'sess-1',
  branch: 'session/add-pr-review',
  baseBranch: 'main',
  worktreePath: '/Users/dev/.codecrucible-worktrees/CodeCrucible/add-pr-review',
  variant: 'lite',
  status: 'running',
  currentPhase: 'fix',
  iteration: 1,
  startedAt: new Date(baseTime).toISOString(),
  skippedIssues: [],
  rounds: [
    {
      index: 1,
      startedAt: new Date(baseTime + 1_000).toISOString(),
      phase: 'fix',
      phaseSlots: [
        {
          phase: 'review',
          status: 'completed',
          tabId: 'review-loop:r1:review',
          transcript: [
            '[13:00:01] ▶ session 9c2f started (claude-opus-4-8)',
            '[13:00:03] Running /review on the PR diff…',
            '[13:00:21] 🔧 Bash git diff main...session/add-pr-review',
            '[13:00:34] Found 2 candidate issues: a refresh/selection race and a missing await.',
          ],
        },
        {
          phase: 'triage',
          status: 'completed',
          tabId: 'review-loop:r1:triage',
          transcript: [
            '[13:00:36] ▶ session 41ab started (claude-opus-4-8)',
            '[13:00:39] 🔧 Task investigate prStore refresh race',
            '[13:00:58] 🔧 Task investigate markPRSeen await',
            '[13:01:12] Decision: fix both — each was introduced on this branch.',
          ],
        },
        {
          phase: 'fix',
          status: 'running',
          tabId: 'review-loop:r1:fix',
          transcript: [
            '[13:01:15] ▶ session 7d80 started (claude-opus-4-8)',
            '[13:01:19] 🔧 Edit src/renderer/stores/prStore.ts',
            '[13:01:27] 🔧 Edit src/renderer/components/pullrequests/PRListItem.tsx',
            '[13:01:33] 🔧 Bash git commit -m "review-loop: fix 2 issues from round 1"',
          ],
        },
      ],
      log: [
        '[2026-04-30T13:00:01Z] Running /review on the PR diff…',
        '[2026-04-30T13:00:34Z] Review complete.',
        '[2026-04-30T13:00:36Z] Triaging review output…',
        '[2026-04-30T13:01:12Z] Triage complete.',
        '[2026-04-30T13:01:15Z] Applying fixes…',
      ],
      rawIssues: [],
      triaged: [],
    },
  ],
}

/**
 * Efficient variant: fresh headless reviews stacked on the left (one per round,
 * clear context each time), a single persistent interactive worker on the right
 * that triages + implements every round and keeps its context across the loop.
 */
export const mockReviewLoopEfficient: ReviewLoopState = {
  sessionId: 'sess-1',
  branch: 'session/add-pr-review',
  baseBranch: 'main',
  worktreePath: '/Users/dev/.codecrucible-worktrees/CodeCrucible/add-pr-review',
  variant: 'efficient',
  status: 'running',
  currentPhase: 'triage',
  iteration: 2,
  startedAt: new Date(baseTime).toISOString(),
  skippedIssues: [],
  persistentTerminalId: 'term-review-loop-persistent',
  persistentTabId: 'review-loop:persistent',
  rounds: [
    {
      index: 1,
      startedAt: new Date(baseTime + 1_000).toISOString(),
      endedAt: new Date(baseTime + 92_000).toISOString(),
      phase: 'idle',
      phaseSlots: [
        {
          phase: 'review',
          status: 'completed',
          tabId: 'review-loop:r1:review',
          transcript: [
            '[13:00:01] ▶ session 9c2f started (claude-opus-4-8)',
            '[13:00:03] Running /review on the PR diff…',
            '[13:00:21] 🔧 Bash git diff main...session/add-pr-review',
            '[13:00:34] Found 2 issues: a refresh/selection race and a missing await.',
          ],
        },
        { phase: 'triage', status: 'completed', tabId: 'review-loop:persistent' },
        { phase: 'fix', status: 'completed', tabId: 'review-loop:persistent' },
      ],
      log: [
        '[2026-04-30T13:00:01Z] Running /review (round 1)…',
        '[2026-04-30T13:00:34Z] Review complete — handed to the persistent worker.',
        '[2026-04-30T13:01:32Z] Worker committed fixes for round 1.',
      ],
      rawIssues: [],
      triaged: [],
    },
    {
      index: 2,
      startedAt: new Date(baseTime + 95_000).toISOString(),
      phase: 'triage',
      phaseSlots: [
        {
          phase: 'review',
          status: 'completed',
          tabId: 'review-loop:r2:review',
          transcript: [
            '[13:01:35] ▶ session b1e4 started (claude-opus-4-8)',
            '[13:01:38] Running /review on the PR diff…',
            '[13:02:01] 🔧 Bash git diff main...session/add-pr-review',
            '[13:02:03] Found 1 issue: a listener leak on unmount.',
          ],
        },
        { phase: 'triage', status: 'running', tabId: 'review-loop:persistent' },
        { phase: 'fix', status: 'pending', tabId: 'review-loop:persistent' },
      ],
      log: [
        '[2026-04-30T13:01:35Z] Running /review (round 2)…',
        '[2026-04-30T13:02:03Z] Review complete — pasted into the live worker.',
        '[2026-04-30T13:02:05Z] Worker triaging (remembers round 1 decisions)…',
      ],
      rawIssues: [],
      triaged: [],
    },
  ],
}


// ── PR Desk (full-width staged PR bar) ──────────────────────────────────────

const deskReview = (
  approved: DeskPR['review']['approved'] = null,
  extra: Partial<DeskPR['review']> = {}
): DeskPR['review'] => ({
  auto: approved === 'auto' ? 'approve' : null,
  autoCurrent: approved === 'auto',
  humanApprovers: approved === 'human' ? ['bob'] : [],
  humanChangesRequested: approved === 'changes',
  requirement: null,
  approved,
  ...extra,
})

const deskPR = (p: Partial<DeskPR> & Pick<DeskPR, 'number' | 'title' | 'author'>): DeskPR => ({
  url: `https://github.com/example/codecrucible/pull/${p.number}`,
  isDraft: false,
  assignees: [],
  requestedReviewers: [],
  labels: [],
  headRefName: `session/pr-${p.number}`,
  baseRefName: 'main',
  createdAt: daysAgo(2),
  updatedAt: hoursAgo(p.number % 9),
  ciStatus: 'success',
  mergeable: 'mergeable',
  commentsCount: 2,
  review: deskReview(),
  ticket: null,
  ...p,
})

const notionPage = (n: number) => `0f3c9a1e4b2d4c8e9a7b${String(n).padStart(12, '0')}`
const ticketRef = (n: number) => ({
  ticketId: `ENG-${n}`,
  pageId: notionPage(n),
  url: `https://www.notion.so/${notionPage(n)}`,
})

export const mockDeskPRs: DeskPR[] = [
  deskPR({ number: 42, title: 'Add PR review panel with conversation and checks', author: 'alice', assignees: ['alice'], ciStatus: 'pending', ticket: ticketRef(1201), labels: [{ name: 'enhancement', color: 'a2eeef' }] }),
  deskPR({ number: 38, title: 'Fix terminal resize handling on split panes', author: 'bob', requestedReviewers: ['alice'], review: deskReview('auto'), ticket: ticketRef(1188) }),
  deskPR({ number: 47, title: 'Show the usage meter in the status bar', author: 'carol', review: deskReview('human'), ticket: ticketRef(1215) }),
  deskPR({ number: 45, title: 'Cache gh auth status between polls', author: 'alice', review: deskReview('auto') }),
  deskPR({ number: 44, title: 'Draft: rework the session namer prompt', author: 'alice', isDraft: true, ticket: ticketRef(1210) }),
  deskPR({ number: 40, title: 'WIP: split the settings page into tabs', author: 'dave', isDraft: true, ciStatus: 'failure' }),
  deskPR({ number: 39, title: 'Move worktree cleanup off the main thread', author: 'carol', assignees: ['dave'], requestedReviewers: ['dave'], ticket: ticketRef(1190) }),
  deskPR({ number: 36, title: 'Retry Notion writes on 429', author: 'bob', mergeable: 'conflicting', review: deskReview('changes'), ticket: ticketRef(1176) }),
  deskPR({ number: 35, title: 'Add a dark variant of the app icon', author: 'dave', labels: [{ name: 'on-hold', color: 'fbca04' }] }),
  deskPR({ number: 33, title: 'Export transcripts as markdown', author: 'carol', ticket: ticketRef(1150) }),
]

const projectPage = (n: number) => `7a1d2e3f4b5c4d6e8f90${String(n).padStart(12, '0')}`

export const mockDeskProjects: Record<string, DeskProject> = Object.fromEntries(
  [
    [1, 'Review workflow', daysAgo(40)],
    [2, 'Terminal polish', daysAgo(25)],
    [3, 'Insights & usage', daysAgo(10)],
  ].map(([n, title, createdAt]) => [
    projectPage(n as number),
    {
      id: projectPage(n as number),
      title: title as string,
      url: `https://www.notion.so/${projectPage(n as number)}`,
      createdAt: createdAt as string,
    },
  ])
)

export const mockDeskTickets: Record<string, DeskTicket> = Object.fromEntries(
  [
    [1201, 'PR review panel', 'In review', 1],
    [1188, 'Terminal resize on split panes', 'In review', 2],
    [1215, 'Usage meter in the status bar', 'In review', 3],
    [1210, 'Better session names', 'In progress', 1],
    [1190, 'Worktree cleanup blocks the UI', 'In review', 2],
    [1176, 'Notion rate limits', 'In progress', 1],
    [1150, 'Transcript export', 'Deprioritised', 3],
  ].map(([n, title, status, project]) => [
    notionPage(n as number),
    {
      pageId: notionPage(n as number),
      ticketId: `ENG-${n}`,
      title: title as string,
      status: status as string,
      url: `https://www.notion.so/${notionPage(n as number)}`,
      assignees: ['Alice Example'],
      projectId: projectPage(project as number),
    },
  ])
)
