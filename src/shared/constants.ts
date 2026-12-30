// IPC channel names — single source of truth
export const IPC = {
  // Git
  GIT_STATUS: 'git:status',
  GIT_LOG: 'git:log',
  GIT_DIFF: 'git:diff',
  GIT_FILE_DIFF: 'git:file-diff',
  GIT_CHECKOUT: 'git:checkout',
  GIT_RESTORE_WORKTREE: 'git:restore-worktree',
  GIT_WORKING_FILES: 'git:working-files',
  GIT_WORKING_FILE_DIFF: 'git:working-file-diff',
  GIT_COMMIT_STATUSES: 'git:commit-statuses',
  GIT_PUSH: 'git:push',
  GIT_OPEN_PR: 'git:open-pr',
  GIT_LIST_BRANCHES: 'git:list-branches',
  GIT_MERGE_CHECK: 'git:merge-check',
  GIT_MERGE: 'git:merge',
  GIT_DEFAULT_BRANCH: 'git:default-branch',
  GIT_COMPARE_COMMITS: 'git:compare-commits',
  GIT_COMPARE_FILES: 'git:compare-files',
  GIT_COMPARE_DIFF: 'git:compare-diff',
  GIT_COMPARE_FILE_DIFF: 'git:compare-file-diff',
  GIT_COMMIT_FULL_DIFF: 'git:commit-full-diff',
  GIT_WORKING_FILES_PR: 'git:working-files-pr',
  GIT_WORKING_DIFF: 'git:working-diff',
  GIT_SHOW_FILE_BASE64: 'git:show-file-base64',
  GIT_SHOW_FILE: 'git:show-file',
  GIT_FETCH_AND_PULL: 'git:fetch-and-pull',

  // Worktree
  WORKTREE_CREATE: 'worktree:create',
  WORKTREE_LIST: 'worktree:list',
  WORKTREE_REMOVE: 'worktree:remove',
  WORKTREE_RENAME_BRANCH: 'worktree:rename-branch',
  WORKTREE_LIST_PR: 'worktree:list-pr',
  WORKTREE_REMOVE_PR: 'worktree:remove-pr',
  WORKTREE_CURRENT_BRANCH: 'worktree:current-branch',
  WORKTREE_DELETE_LOCAL_BRANCH: 'worktree:delete-local-branch',
  WORKTREE_DELETE_REMOTE_BRANCH: 'worktree:delete-remote-branch',

  // Terminal
  TERMINAL_SPAWN: 'terminal:spawn',
  TERMINAL_WRITE: 'terminal:write',
  TERMINAL_RESIZE: 'terminal:resize',
  TERMINAL_KILL: 'terminal:kill',
  TERMINAL_KILL_SESSION: 'terminal:kill-session',
  TERMINAL_DATA: 'terminal:data',
  TERMINAL_EXIT: 'terminal:exit',
  TERMINAL_RECOVERY_LIST: 'terminal:recovery-list',
  TERMINAL_LIST_FOR_SESSION: 'terminal:list-for-session',
  TERMINAL_GET_BUFFER: 'terminal:get-buffer',

  // Notifications
  NOTIFICATION_SHOW: 'notification:show',
  NOTIFICATION_HOOK_EVENT: 'notification:hook-event',
  NOTIFICATION_SESSION_STATUS: 'notification:session-status',
  NOTIFICATION_CLEAR: 'notification:clear',
  NOTIFICATION_GET_PORT: 'notification:get-port',
  NOTIFICATION_SET_BADGE: 'notification:set-badge',
  NOTIFICATION_FOCUS_REQUEST: 'notification:focus-request',
  /** main → renderer: a cloud session's claude.ai page raised a web notification. */
  NOTIFICATION_CLOUD_WEB: 'notification:cloud-web',
  /** renderer → main: show a relayed claude.ai notification for a session (or none). */
  NOTIFICATION_CLOUD_RELAY: 'notification:cloud-relay',

  // Projects (persisted via electron-store)
  PROJECT_LIST: 'project:list',
  PROJECT_ADD: 'project:add',
  PROJECT_REMOVE: 'project:remove',
  PROJECT_REORDER: 'project:reorder',
  PROJECT_SELECT_FOLDER: 'project:select-folder',

  // Sessions
  SESSION_LIST: 'session:list',
  SESSION_SAVE: 'session:save',
  SESSION_TOUCH: 'session:touch',
  SESSION_CONTEXT_SAVE: 'session:context:save',
  SESSION_CONTEXT_GET: 'session:context:get',
  SESSION_SUGGEST_NAME: 'session:suggest-name',
  /** renderer → main: a session was deleted; drop what the main process holds for it. */
  SESSION_DISPOSE: 'session:dispose',

  // Pull Requests
  PR_LIST: 'pr:list',
  // PR Desk (the full-width staged PR bar)
  PR_DESK_LIST: 'pr:desk-list',
  PR_DESK_TICKETS: 'pr:desk-tickets',
  PR_DESK_PARKED_GET: 'pr:desk-parked:get',
  PR_DESK_PARKED_SET: 'pr:desk-parked:set',
  PR_DESK_OPEN_EXTERNAL: 'pr:desk-open-external',
  PR_CURRENT_USER: 'pr:current-user',
  PR_SEEN_GET: 'pr:seen:get',
  PR_SEEN_SET: 'pr:seen:set',
  PR_DIFF: 'pr:diff',
  PR_FILE_PATCH: 'pr:file-patch',
  PR_FILES: 'pr:files',
  PR_COMMENTS: 'pr:comments',
  PR_COMMENT_CREATE: 'pr:comment:create',
  PR_REVIEW: 'pr:review',
  PR_MERGE: 'pr:merge',
  PR_MERGEABILITY: 'pr:mergeability',
  PR_DETAIL: 'pr:detail',
  PR_CONVERSATION: 'pr:conversation',
  PR_CHECKS: 'pr:checks',
  PR_VIEWED_GET: 'pr:viewed:get',
  PR_VIEWED_SET: 'pr:viewed:set',
  PR_COMMITS: 'pr:commits',
  PR_COMMIT_DIFF: 'pr:commit:diff',
  PR_REVIEW_THREADS: 'pr:review:threads',
  PR_REVIEWER_ADD: 'pr:reviewer:add',
  PR_REVIEWER_REMOVE: 'pr:reviewer:remove',
  PR_COLLABORATORS: 'pr:collaborators',
  PR_FILE_BLOB: 'pr:file-blob',
  PR_THREAD_REPLY: 'pr:thread:reply',
  PR_THREAD_RESOLVE: 'pr:thread:resolve',
  PR_THREAD_UNRESOLVE: 'pr:thread:unresolve',
  PR_APPLY_SUGGESTION: 'pr:apply-suggestion',
  PR_REPO_LABELS: 'pr:repo-labels',

  // Git mutations
  GIT_DISCARD_FILE: 'git:discard-file',
  GIT_STAGE_FILE: 'git:stage-file',
  GIT_UNSTAGE_FILE: 'git:unstage-file',
  GIT_STASH_FILE: 'git:stash-file',
  GIT_REVEAL_FILE: 'git:reveal-file',

  // Worktree (remote branch)
  WORKTREE_CREATE_FROM_BRANCH: 'worktree:create-from-branch',

  // Accounts
  ACCOUNT_LIST: 'account:list',
  ACCOUNT_SAVE: 'account:save',
  ACCOUNT_AUTH_STATUS: 'account:auth-status',
  ACCOUNT_AUTH_SPAWN: 'account:auth-spawn',
  ACCOUNT_AUTH_KILL: 'account:auth-kill',

  // Projects (mutation)
  PROJECT_UPDATE: 'project:update',

  // Self-update
  UPDATE_STATUS: 'update:status',
  UPDATE_APPLY: 'update:apply',
  UPDATE_LOG: 'update:log',
  UPDATE_BUILT_COMMIT: 'update:builtCommit',

  // Notes
  NOTES_LIST: 'notes:list',
  NOTES_SAVE: 'notes:save',
  NOTES_DELETE: 'notes:delete',

  // Usage
  USAGE_GET_SESSION: 'usage:get-session',
  USAGE_GET_STATS: 'usage:get-stats',
  USAGE_GET_PLAN: 'usage:get-plan',
  USAGE_GET_TOKENS: 'usage:get-tokens',
  USAGE_SESSION_UPDATE: 'usage:session-update',

  // File I/O
  FILE_LIST_DIR: 'file:list-dir',
  FILE_READ: 'file:read',
  FILE_WRITE: 'file:write',
  FILE_CREATE: 'file:create',
  FILE_STAT: 'file:stat',
  FILE_MOVE: 'file:move',
  FILE_TRASH: 'file:trash',
  FILE_READ_BASE64: 'file:read-base64',
  FILE_WATCH: 'file:watch',
  FILE_UNWATCH: 'file:unwatch',
  FILE_CHANGED: 'file:changed',

  // Custom Buttons
  BUTTON_LIST: 'button:list',
  BUTTON_SAVE: 'button:save',
  BUTTON_GROUP_LIST: 'button-group:list',
  BUTTON_GROUP_SAVE: 'button-group:save',
  BUTTON_EXECUTE: 'button:execute',

  // Session Startup Prompts (per-project)
  STARTUP_PROMPT_LIST: 'startup-prompt:list',
  STARTUP_PROMPT_SAVE: 'startup-prompt:save',

  // Review Loop
  REVIEW_LOOP_SETTINGS_GET: 'review-loop:settings:get',
  REVIEW_LOOP_SETTINGS_SET: 'review-loop:settings:set',
  REVIEW_LOOP_START: 'review-loop:start',
  REVIEW_LOOP_CANCEL: 'review-loop:cancel',
  REVIEW_LOOP_STATE_GET: 'review-loop:state:get',
  REVIEW_LOOP_STATE_UPDATE: 'review-loop:state:update',

  // Scheduler — queued sessions and queued messages
  SCHEDULER_LIST_QUEUED_SESSIONS: 'scheduler:list-queued-sessions',
  SCHEDULER_ADD_QUEUED_SESSION: 'scheduler:add-queued-session',
  SCHEDULER_CANCEL_QUEUED_SESSION: 'scheduler:cancel-queued-session',
  SCHEDULER_RESCHEDULE_QUEUED_SESSION: 'scheduler:reschedule-queued-session',
  SCHEDULER_FIRE_QUEUED_SESSION_NOW: 'scheduler:fire-queued-session-now',
  SCHEDULER_QUEUED_SESSIONS_UPDATE: 'scheduler:queued-sessions-update',
  SCHEDULER_FIRE_QUEUED_SESSION: 'scheduler:fire-queued-session',

  SCHEDULER_LIST_QUEUED_MESSAGES: 'scheduler:list-queued-messages',
  SCHEDULER_ADD_QUEUED_MESSAGE: 'scheduler:add-queued-message',
  SCHEDULER_CANCEL_QUEUED_MESSAGE: 'scheduler:cancel-queued-message',
  SCHEDULER_QUEUED_MESSAGES_UPDATE: 'scheduler:queued-messages-update',
  SCHEDULER_FIRE_QUEUED_MESSAGE: 'scheduler:fire-queued-message',

  // Usage limit detection (rising-edge of fiveHour usedPercentage)
  USAGE_LIMIT_REACHED: 'usage:limit-reached',

  // Spawn a claude agent terminal with a heredoc-piped initial prompt — used
  // by the queued-session fire path so the prompt lands as claude's stdin
  // rather than relying on `>`-detection-then-write (which is racy in the
  // queued-fire context). Auto-restart kicks in after claude consumes the
  // heredoc and exits, putting the user back into `claude --resume`.
  SCHEDULER_SPAWN_AGENT_WITH_PROMPT: 'scheduler:spawn-agent-with-prompt',

  // Notion task integration (per-project)
  NOTION_CONFIG_LOAD: 'notion:config:load',
  NOTION_CONFIG_SAVE: 'notion:config:save',
  NOTION_TEST_CONNECTION: 'notion:test-connection',
  NOTION_GET_DATABASE_SCHEMA: 'notion:get-database-schema',
  NOTION_LIST_RELATION_OPTIONS: 'notion:list-relation-options',
  NOTION_LIST_USERS: 'notion:list-users',
  NOTION_APPLY_WRITE_BACK: 'notion:apply-write-back',
  NOTION_CLEAR_PICKED_UP: 'notion:clear-picked-up',
  NOTION_GET_CONFIG_PATH: 'notion:get-config-path',
  NOTION_FIRE_TASK: 'notion:fire-task',
  NOTION_OPEN_TICKET: 'notion:open-ticket',

  // Remote connection (embedded relay)
  REMOTE_GET_STATUS: 'remote:get-status',
  REMOTE_SET_ENABLED: 'remote:set-enabled',
  REMOTE_REGENERATE_CODE: 'remote:regenerate-code',
  REMOTE_REVOKE_ALL: 'remote:revoke-all',
  REMOTE_STATUS_CHANGED: 'remote:status-changed',
  REMOTE_SET_CLOUD_ENABLED: 'remote:set-cloud-enabled',
  REMOTE_REGENERATE_HANDLE: 'remote:regenerate-handle',
  REMOTE_SET_REQUIRE_APPROVAL: 'remote:set-require-approval',
  REMOTE_APPROVE_PAIRING: 'remote:approve-pairing',
  REMOTE_DENY_PAIRING: 'remote:deny-pairing',
  REMOTE_PAIRING_REQUESTED: 'remote:pairing-requested',
  REMOTE_SET_PAIRING_MODE: 'remote:set-pairing-mode',

  // Visual Agent — GUI chat over `claude -p --input-format stream-json`
  VISUAL_AGENT_START: 'visual-agent:start',
  VISUAL_AGENT_SEND: 'visual-agent:send',
  VISUAL_AGENT_INTERRUPT: 'visual-agent:interrupt',
  VISUAL_AGENT_STOP: 'visual-agent:stop',
  VISUAL_AGENT_ANSWER: 'visual-agent:answer',
  VISUAL_AGENT_SET_MODEL: 'visual-agent:set-model',
  VISUAL_AGENT_SET_EFFORT: 'visual-agent:set-effort',
  VISUAL_AGENT_FORK: 'visual-agent:fork',
  VISUAL_AGENT_FORK_SEND: 'visual-agent:fork-send',
  VISUAL_AGENT_FORK_STOP: 'visual-agent:fork-stop',
  VISUAL_AGENT_GET_STATE: 'visual-agent:get-state',
  VISUAL_AGENT_FRAME: 'visual-agent:frame',
  /** Re-check a cloud-backed agent's link to claude.ai now (after a sign-in or check). */
  VISUAL_AGENT_CLOUD_RETRY: 'visual-agent:cloud-retry',
  /** Keep a background poller on a cloud session (for its status and notifications), without its history. */
  VISUAL_AGENT_CLOUD_ENSURE: 'visual-agent:cloud-ensure',
  /** Whether a cloud-backed agent is on screen (it is polled faster while it is). */
  VISUAL_AGENT_CLOUD_FOCUS: 'visual-agent:cloud-focus',
  /** Smart dictation: whether the clipboard holds a dictation app's paste. */
  DICTATION_IS_DICTATED_PASTE: 'dictation:is-dictated-paste',

  // Cloud sessions — Claude Code on the web, watched and teleported from here
  /** Push the branch and run the interactive `claude --cloud <task>` PTY in the Agent tab. */
  CLOUD_SESSION_START: 'cloud-session:start',
  /** The current create run for an app session (survives an Agent tab remount). */
  CLOUD_SESSION_CREATE_STATE: 'cloud-session:create-state',
  /** main → renderer: a create run changed (session found, failed, CLI detached). */
  CLOUD_SESSION_CREATE_EVENT: 'cloud-session:create-event',
  CLOUD_SESSION_SEND: 'cloud-session:send',
  CLOUD_SESSION_KICKOFF_LANDED: 'cloud-session:kickoff-landed',
  CLOUD_SESSION_TELEPORT: 'cloud-session:teleport',
  /** The current teleport run for an app session (survives an Agent tab remount). */
  CLOUD_SESSION_TELEPORT_STATE: 'cloud-session:teleport-state',
  /** main → renderer: a teleport run changed (step, needs input, done, failed). */
  CLOUD_SESSION_TELEPORT_EVENT: 'cloud-session:teleport-event',
  /** Close the teleport PTY now and hand the session to the visual agent. */
  CLOUD_SESSION_TELEPORT_FINISH: 'cloud-session:teleport-finish',
  CLOUD_SESSION_DISCOVER_LOCAL: 'cloud-session:discover-local',
  CLOUD_SESSION_OPEN_URL: 'cloud-session:open-url',

  // Sandboxer — one container per worktree (sandboxer-core CLI)
  SANDBOXER_CHECK_CONFIG: 'sandboxer:check-config',
  SANDBOXER_STATUS: 'sandboxer:status',
  SANDBOXER_STOP: 'sandboxer:stop',
  SANDBOXER_START: 'sandboxer:start',
  /** Destroy a worktree's sandboxes and their data (the worktree stays). */
  SANDBOXER_DOWN: 'sandboxer:down',
  SANDBOXER_OPEN_URL: 'sandboxer:open-url',
  /** Copy the config in and run `sandboxer up` as a job the panel shows. */
  SANDBOXER_UP: 'sandboxer:up',
  /** Build one front-end (`sandboxer reload --web <label>`) as a job. */
  SANDBOXER_BUILD: 'sandboxer:build',
  SANDBOXER_JOB_GET: 'sandboxer:job-get',
  SANDBOXER_JOB_CANCEL: 'sandboxer:job-cancel',
  /** main → renderer: a job's output or state changed. */
  SANDBOXER_JOB_EVENT: 'sandboxer:job-event',

  // Agent tab link browser
  /** main → renderer: open a link from a cloud session's claude.ai page in the link browser. */
  AGENT_BROWSER_OPEN_LINK: 'agent-browser:open-link',
  /** Open the link browser's page in the user's default browser. */
  AGENT_BROWSER_OPEN_EXTERNAL: 'agent-browser:open-external',

  // Multiple app windows (each window holds its own set of project tabs)
  /** This window's id, project tabs and active project. */
  WINDOW_GET_LAYOUT: 'window:get-layout',
  /** Save this window's project tabs (order) and active project. */
  WINDOW_SET_LAYOUT: 'window:set-layout',
  /** main → renderer: this window's tabs changed (a tab was moved in or out). */
  WINDOW_LAYOUT_CHANGED: 'window:layout-changed',
  /** Every open window's id, title and tabs (for "Move to window"). */
  WINDOW_LIST: 'window:list',
  /** Move a project tab into an existing window (from the tab context menu). */
  WINDOW_SEND_TAB: 'window:send-tab',
  /** A press on a project tab became a drag; main runs it (reorder, tear off, move between windows). */
  WINDOW_TAB_DRAG_START: 'window:tab-drag-start',
  /** The tab drag started in this window was released (or cancelled with Escape). */
  WINDOW_TAB_DRAG_END: 'window:tab-drag-end',
  /** This window's tab-strip geometry, for hit-testing tab drags. */
  WINDOW_TAB_STRIP: 'window:tab-strip',
  /** Open a project in a brand-new window (moving it, or as a second copy). */
  WINDOW_OPEN_PROJECT: 'window:open-project',
  /** main → renderer: the project list changed in another window. */
  WINDOW_PROJECTS_CHANGED: 'window:projects-changed',
  /** main → renderer: another window saved a project's sessions. */
  WINDOW_SESSIONS_CHANGED: 'window:sessions-changed',
  /** main → renderer: an agent called a `crucible` MCP tool (dispatch a session, list, send). */
  SESSION_DISPATCH_REQUEST: 'session:dispatch-request',
  /** renderer → main: the answer to a SESSION_DISPATCH_REQUEST. */
  SESSION_DISPATCH_RESPOND: 'session:dispatch-respond',
} as const
