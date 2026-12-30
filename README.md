<p align="center">
  <img src="resources/icon.png" width="128" alt="CodeCrucible icon" />
</p>

<h1 align="center">CodeCrucible</h1>

<p align="center">
  IDE for agentic development — manage multiple Claude Code sessions in parallel, each in its own git worktree, with built-in diff viewer, PR reviews, and terminal.
</p>

<p align="center">
  <a href="LICENSE">MIT License</a> · <a href="CONTRIBUTING.md">Contributing</a>
</p>

<!-- TODO: Replace with actual screenshot -->
![CodeCrucible](docs/screenshots/hero.png)

## Features

- **Multi-project management** — Open multiple git repos, switch with draggable tabs, per-project notifications
- **Multiple windows** — Split your projects across windows: drag a tab out of the strip to tear it off into a new window that follows the cursor, or onto another window's tabs to move it there (like Chrome). Open the same project in two windows to work on two worktrees side by side
- **Session isolation** — Each session gets its own git worktree and branch — no conflicts between parallel agents
- **Agents without a worktree** — **New agent (no worktree)**, the house button beside **+** in Sessions, starts a short-lived agent in one click, straight in the main checkout (no worktree, no branch) for PR reviews and other non-code work, listed alongside your other sessions and named by Haiku from your first message
- **Cloud sessions & Teleport** — New sessions start in Claude Code on the web by default, so heavy builds and CI-style test runs happen off your machine. Watch and chat with it in the same Agent view as a local session (or the real claude.ai page, embedded), then hit **Teleport** to pull it down into the local worktree and carry on there
- **Agents that dispatch sessions** — Ask any agent to "start another session to do X" and it does: every agent gets Crucible's built-in `crucible` MCP server, whose `dispatch_session` tool starts a new session (its own worktree and branch by default, locally or in the cloud) that shows up in the sidebar for you to open and talk to
- **Embedded terminals** — Full xterm.js shell terminals per session, opened from the workspace tab bar
- **Git integration** — Commit log, changed files, and a GitHub-style syntax-highlighted diff viewer (Shiki) with full-file syntax context, click-anywhere context expansion, per-hunk collapse, and side-by-side or unified modes
- **PR review panel** — Review pull requests without leaving the IDE: merge readiness, checks, file tree, inline comments, merge
- **Intervention alerts** — Desktop notifications and dock badge when Claude Code needs your input
- **Usage tracking** — Your plan's limits (session, week, and each model with its own, such as Fable) with reset times and extra usage, plus tokens and estimated API cost for each session, agent, sub-agent and model
- **Code editor** — CodeMirror editor with file explorer for editing files in any worktree
- **Themes** — Dark (Tokyo Night), Light, Soft Light, and Ultra Dark, plus a WCAG AAA **High Contrast** version of each — terminal theme syncs automatically
- **Remote access** — Pair a second device's browser to your desktop instance over the LAN, or over a hosted end-to-end encrypted Cloudflare Worker relay that works through VPNs and hotel Wi-Fi. View projects, sessions, settings, and live agent terminals from anywhere (full mobile layout, PWA-installable on iOS)
- **Custom buttons** — Configurable action buttons that run shell commands or Claude prompts with placement, scope, and shortcut options
- **Sandboxer sandboxes** — Per-project opt-in: run a session's worktree as a [Sandboxer](https://github.com/mattmoran56/sandboxer-core) sandbox (one container with its own database and storage) from the Sandbox panel. Deleting the session destroys the sandbox and its data
- **Session startup prompts** — Pre-configure per-project prompts (e.g. `/notion-ticket {{input}}`) that become the first message of a new session's agent
- **Review loop** — One-click review → triage → fix cycle on a branch. Runs headless in the background by default (`claude -p`, no terminal — the panel streams each transcript), or flip a per-project toggle to run it as three live Claude Code terminals you can watch and steer. Pick a variant per project: **Lite**/**Pro** (three fresh sessions per round) or **Efficient** (fresh stacked reviews + one persistent worker that keeps context across rounds — cheaper). Stop conditions (clean rounds, iteration cap) and a sticky PR comment for skipped findings
- **Visual agents** — Every agent tab is a chat interface to Claude Code rather than a terminal — rich tool cards with diffs, inline permission and question cards, a sub-agent tray, `/btw` asides — side conversations in a fork, in their own slide-out panel — a model picker, and conversations that resume across app restarts
- **Keyboard navigable** — Full keyboard support: arrow keys, focus trapping, roving tabindex, accessible by default

## Visual Tour

<!-- TODO: Replace with actual screenshots -->

<table>
<tr>
<td width="50%">

**Git diff viewer**

Browse commits and view syntax-highlighted diffs inline.

![Git diff viewer](docs/screenshots/git-diff.png)

</td>
<td width="50%">

**PR review**

Review pull requests with conversation, checks, file tree, and inline comments.

![PR review](docs/screenshots/pr-review.png)

</td>
</tr>
<tr>
<td width="50%">

**Session management**

Each row shows its status (working, needs you, finished), when it was last active, and its pull request with checks and review.

![Sessions](docs/screenshots/sessions.png)

</td>
<td width="50%">

**Code editor**

Built-in CodeMirror editor with file explorer — edit files directly in any worktree.

![Editor](docs/screenshots/editor.png)

</td>
</tr>
<tr>
<td width="50%">

**Custom buttons**

Add your own buttons to the session tab row, the top bar, or the right bar.

![Custom buttons](docs/screenshots/custom-buttons.png)

</td>
<td width="50%">

**Button settings**

Create, edit, and group custom buttons.

![Button settings](docs/screenshots/button-settings.png)

</td>
</tr>
<tr>
<td width="50%">

**Settings & themes**

One page with a filter; everything set per project sits under a single project picker.

![Settings](docs/screenshots/settings.png)

</td>
<td width="50%">

**Themes**

Dark (Tokyo Night), Light, Soft Light, and Ultra Dark — each with a WCAG AAA high-contrast variant.

![Light theme](docs/screenshots/theme-light.png)

</td>
</tr>
</table>

<details>
<summary><strong>Getting Started</strong></summary>

### Prerequisites

- Node.js 18+, npm
- A git repository to open as a project

### Dev mode

```bash
npm install
npm run dev
```

1. Click **+** in the top bar and select a folder containing a git repository.
2. Create a session from the sidebar — this creates a new branch and worktree.
3. Tell the session's agent what to work on in its Agent tab, or open a terminal from the **+** menu to run commands in the isolated worktree.
4. View commits and diffs in the **Worktree** tab as your agent works.
5. **Push** and **Create PR** from its toolbar.

### Native install (macOS arm64)

The native install runs from its own bundled assets, so switching branches in the source repo won't break the running app.

```bash
npm run dist
```

This builds and copies `Crucible Code.app` to `/Applications/`.

### Auto-update

The installed app polls `origin/main` every 5 minutes. When new commits land, an **Update available** button appears in the title bar (and under **Settings → About**). Click it to pull, rebuild, and relaunch automatically.

</details>

<details>
<summary><strong>Remote access (web receiver)</strong></summary>

Pair a second device's browser to your desktop in one of two modes. Both serve the same React receiver — same projects, sessions, settings, live agent terminals. Architecture details live in [docs/REMOTE.md](docs/REMOTE.md); the cloud relay deep-dive is in [docs/cloud-relay.md](docs/cloud-relay.md).

| | LAN mode | Cloud mode |
|---|---|---|
| Transport | Embedded WebSocket server on the desktop | Outbound WSS to a hosted Cloudflare Worker relay |
| Requires same network | Yes | No — works through VPN, cellular, hotel Wi-Fi |
| Third party in path | None | Relay (forwards opaque ciphertext only) |
| Encryption | TLS to the LAN listener | TLS + libsodium end-to-end (X25519 + XChaCha20-Poly1305) |
| URL on the phone | `https://<desktop-ip>:<port>` | `https://codecrucible-relay.mattmoran56.workers.dev` |

### LAN mode

Open **Remote connection** in the desktop's top bar and switch on **On this network**. The phone loads the receiver from the desktop and pairs with a QR code or a 6-char code (single-use, 5-minute TTL); the browser swaps it for a long-lived token stored in `localStorage`.

![Pairing](docs/screenshots/remote-pair.png)
![Project list on desktop browser](docs/screenshots/remote-projects-desktop.png)
![Live session terminal](docs/screenshots/remote-session-desktop.png)
![Mobile drawer](docs/screenshots/remote-drawer-mobile.png)
![Mobile settings](docs/screenshots/remote-settings-mobile.png)

### Cloud mode

Switch on **Through the relay** in the same popover. The desktop opens an outbound WSS to the hosted relay and registers a handle (e.g. `tiger-violet-cobalt`). On the phone, open `https://codecrucible-relay.mattmoran56.workers.dev`, type the handle and 6-char pairing code shown in the popover, and you're paired. On iOS you can install the page via Safari → Share → **Add to Home Screen** to get a standalone PWA with manifest, service worker, notch padding, and sticky tabs.

![Cloud relay popover with handle + code](docs/screenshots/cloud-relay-popover.png)
![Receiver pairing page](docs/screenshots/cloud-receiver-handlepage.png)
![Desktop approval prompt](docs/screenshots/pairing-approval-prompt.png)

### Security model

End-to-end encrypted in both modes. Cloud mode adds a libsodium handshake on top of TLS: ephemeral X25519 key exchange, HKDF salted with the pairing code (first pair) or bearer token (reconnect), then XChaCha20-Poly1305 on every frame. A 6-digit **safety number** derived from the shared key is displayed on both ends so the user can visually confirm there's no MITM. The relay forwards opaque ciphertext only — it never sees the pairing code, IPC payloads, or terminal output. An optional **approval gate** on the desktop (**Ask before pairing**) requires the user to Approve or Deny each incoming pairing attempt, closing brute-force of the derived ticket as an attack class. The relay layer adds KV-gated handles (no enumeration), per-IP rate limits on `/register` and `/phone`, and 30-day TTL cleanup of idle handles. Full threat model in [docs/cloud-relay.md](docs/cloud-relay.md).

### Implementation notes

- **Same code paths as the desktop renderer** — `req` frames hit the shared `handlerMap` that `ipcMain.handle` registers, so the relay can never drift from the local UI for the channels it forwards.
- **Live terminal attach with backfill** — Receiver attaches to the *existing* PTY for `(sessionId, tabId)`; the desktop's `terminal.service` keeps a 64 KiB tail per terminal so a remote join shows recent context, then streams new output live. Typing on either device drives the same shell.
- **Mobile layout** — Below 768 px the project tabs collapse into a slide-in drawer, tabs and rows grow to thumb size on touch screens, and the receiver has its own theme under its Settings, independent of the desktop.
- **Out of v1 scope** — Pull requests, env-var sync, and repo cloning to the remote machine.

### Self-hosting the relay

The Worker source is in [`relay-worker/`](relay-worker/README.md) — `npx wrangler deploy` puts it on your own Cloudflare account. Point the desktop at it by setting `RELAY_BACKEND_URL=https://your-relay.example.workers.dev` before launching the app.

</details>

<details>
<summary><strong>Multi-project management</strong></summary>

Open multiple git repositories as projects. Each project gets its own tab in the top bar.

- **Draggable tabs** — Reorder projects by dragging
- **Per-project state** — Active session, PR selection, and workspace layout persist when switching between projects
- **Per-project accounts** — Assign different Claude accounts to different projects for isolated billing and auth (**Settings → New session defaults**)
- **Notification badges** — Tab badges show how many sessions need attention across all projects
- **Confirm close** — Closing a project's last tab prompts for confirmation to prevent accidental removal, and offers **Hide project** as a gentler alternative
- **Hide projects** — Right-click a tab and choose **Hide project** to stop showing it as a tab (in every window) without removing it: its sessions and settings are kept. Each project has a switch under **Settings → Projects** that hides it or brings the tab back

  ![Settings → Projects, with a switch per project to show it as a tab](docs/screenshots/settings-hidden-projects.png)

### Multiple windows

Projects can be split across as many windows as you like, each with its own tab strip, and the same project can be open in more than one window — e.g. one worktree (session) in each, side by side.

- **Reorder** — Drag a tab along the strip; the other tabs make room as you go
- **Tear off** — Drag a tab up or down out of the strip and it pops out into its own window straight away, which follows the cursor until you let go. The tab leaves the old window. Dragging a window's only tab just moves that window
- **Move between windows** — While dragging, move over another window's tab strip and the tab joins it at that spot (you can keep reordering there); let go to leave it. It's a move: the tab leaves the old window, and a window left with no tabs closes. Drag back out to tear it off again. Hold **Option** as you let go to copy instead, keeping it in both windows
- **Cancel** — Press **Escape** mid-drag to put everything back where it was
- **Tab menu** — Right-click a tab for **Move to new window** (moves it), **Duplicate in new window** (a second copy, kept here too), **Move to window: …**, **Close tab** (when another window still shows the project), **Hide project** and **Remove project...**
- **Never loses a project** — Closing a window moves any project only it showed into the window you used last. Removing a project closes its tab in every window
- **Remembered** — Each window's tabs, active project, size and position are restored on the next launch
- **Kept in sync** — Adding or editing a project, or creating a session, in one window updates the others. Each window is titled after its active project, so windows are easy to tell apart in the Window menu and Mission Control. Notification clicks bring forward the window showing that project
- **Same worktree in two windows** — Both windows share the worktree's terminal, so both show the same live output. Each window resizes it to fit, though, so the shell's size follows whichever window last resized it

</details>

<details>
<summary><strong>Sessions & worktrees</strong></summary>

Each session creates a git worktree at `<repo-parent>/.codecrucible-worktrees/<repo>/<session>/` with its own branch.

- **The list** — Each row shows the session's status, name and when it was last active. The second line has its pull request with CI and review (or its branch, before there is one) and small icons for what kind of session it is; hover the row for the rest (model, effort, cost). The sort button orders by last active, created or name, and can group by PR status, where the merged group's **Clean up** lists the sessions it would delete and asks first. Scheduled sessions are a group at the end
- **Ways to start one** — **+** opens the New Session dialog. The house button beside it (**New agent (no worktree)**) starts an agent in the main checkout in one click. The **⋯** menu has **Open existing branch…** and **Import existing worktree…**
- **Create from scratch** — New branch from any base branch. Type a branch in the dialog's **Branch** field (under **Advanced**), or leave it blank to have it named for you (below)
- **Named from the first prompt** — Leave the **Session name** and/or **Branch** blank and they're picked from the session's first prompt by one quick, tool-less Claude Haiku turn on the project's Claude account (the same one that names agents without a worktree): a short name like `Fix login redirect` and a branch in our `type/short-description` style — `feat/…` for new features, `fix/…` for bug fixes, `chore/…` for everything else (e.g. `fix/login-redirect`). When the session starts with a prompt — the startup prompt you picked or the dialog's **Task** — it is named before its worktree is created (a few seconds, shown on its loading card), so the agent starts on its final branch and never has it renamed under it; this is the same for local, **cloud** and **orchestrator** sessions. A local session with no prompt is created straight away on a placeholder (`new-session-3f9a2c` on `session/new-session-3f9a2c`, or `session/<name>-3f9a2c` when you typed a name) and named from the first message you send (a slash command counts when its arguments say what to do: `/human-workflow add dark mode` gives `Add dark mode`; a bare one like `/init`, or one that only changes the session like `/model haiku`, is skipped and the next message names it): the branch is renamed in place with `git branch -m`, so the worktree stays where it is. A suggested branch that already exists gets `-2`, `-3`… A placeholder branch that has already been pushed, or that was renamed meanwhile, is left alone, and renaming the session yourself from the `⋯` menu before the suggestion lands keeps your name (and moves the placeholder branch to `session/<your-name>`). An orchestrator with no startup prompt keeps its placeholder branch. If the agent switches its worktree to another branch anyway (e.g. `git checkout -b`), the session follows the branch the worktree is really on, checked on every PR refresh, so its pull request is still linked. The worktree folder keeps its placeholder name. Scheduled sessions still need a name
- **Cmd+N shortcut** — Opens the New Session dialog from anywhere in the app
- **Task first** — The New Session dialog opens on its **Task** box, under a **Run in** choice (Cloud / Local): type what the session should do and press **Enter** (Shift+Enter for a new line). Everything else is folded under **Advanced**, whose header sums up what you'll get (e.g. `Single branch · from main`): **Session type** (Single branch / Orchestrator), **Session name**, **Branch**, **Base branch**, **Schedule for later**, **Model effort** for a local session (starts on the project's default; Default leaves it to your account) and, for a cloud session, a further **Cloud options** fold (auto mode and model effort; see **Cloud sessions & Teleport** below). Name and branch are normally left blank there and picked from the task (see **Named from the first prompt** above)
- **New session defaults** — Where new sessions run, their type and local model effort come from **Settings → New session defaults** (**Run in**: Cloud, or Local; **Session type**: Single branch, or Orchestrator; **Model effort**: Account default, Low, Medium, High, Extra high or Max — passed to local agents as `--effort <level>`), per project. The dialog starts on those each time it opens, and you can change them there for one session
- **Dictation in the dialog** — A **Dictation on/off** switch sits above the Task box (the same app-wide switch as the agent composer's). With it on, dictating the task sends it: when your dictation app pastes what you said, the session starts straight away, no Enter needed. With **Smart dictation** on (**Settings → Dictation**, the default) only a paste your dictation app made sends, so a paste of your own still waits for Enter; with it off, any pasted text sends
- **Starts in the background** — Sending closes the dialog at once. The new session shows as a loading row at the top of Sessions (**Naming from the task…**, **Creating branch…**, **Starting session…**) while its name, branch and worktree are made, then becomes a normal row with its agent already working on the task. Your view doesn't switch to it, so you can keep working in other sessions; click the loading row to open the session as soon as it's ready (with no session open, it opens on its own). Several can be started back to back. If setting one up fails (say the branch already exists), the row says why until you dismiss it
- **Cloud or local** — **Run in**, at the top of the dialog: Cloud (the default, configurable per project) runs the agent in Claude Code on the web; Local runs it in the worktree (see **Cloud sessions & Teleport** below)
- **Task box** — The **Task** box takes the session's opening prompt when no startup prompt is picked. A cloud session needs one; for a **Local** session it is optional: whatever you type becomes the Agent tab's first message once Claude is ready, and a blank **Session name** and/or **Branch** are picked from it (see **Named from the first prompt** above). Leave it blank to start the local agent with an empty prompt. For a scheduled session it is the prompt it starts with
- **Human-readable names** — Name a session however you like (`Fix Auth Bug`); its default branch and worktree folder use the name lowercased with spaces turned into hyphens (`session/fix-auth-bug`)
- **Agent tab** — Every session opens on its Agent tab: a visual agent (see **Visual agents** below) running in the worktree, or for a cloud session, the same view fed from claude.ai (or the claude.ai session page embedded in the app) with a **Teleport** button that brings it down into a local visual agent
- **Links open beside the conversation** — Clicking a web link in the Agent tab (in a visual agent's reply, or on a cloud session's claude.ai page) slides a browser in from the right, and the conversation and message bar move over to make room. It starts half and half; drag the divider to resize (double-click it, or press Enter on it, to go back to half and half). The toolbar has back, forward and reload, an address field you can type in, **Open in browser** to send the page to your default browser, and **×** to close the panel. Cmd-click a link to skip the panel and open it in your default browser. The panel shares the embedded claude.ai page's browser profile, so you stay signed in wherever you signed in there. It runs sandboxed with no access to the app, loads only web pages (no `file:` or app links), and links that would open a new window load in the panel instead. Each session keeps its own panel, and it survives switching sessions or moving the Agent tab to another column. Each open page is a full browser process, so only 3 stay loaded, and a page hidden for 30 minutes is unloaded: its panel stays open and the page reloads at its last address when you come back to it. A deleted session's panel is closed
- **Cloud sessions** — Marked with a cloud icon on their row
- **Cloud notifications** — When Claude Code on the web notifies (needs input, finished), the notification is replayed by Crucible on that session, and its text stays on the row and the Agent tab until dismissed (see **Notifications & intervention detection** below)
- **Agents without a worktree** — **New agent (no worktree)**, the house button beside **+**, opens a new agent in the project's main checkout straight away: no dialog, no worktree, no branch — the same thing as an agent tab in the Code workspace, but listed in Sessions so every agent is in one place. Handy for reviewing PRs, asking questions or other non-code work. It starts as `agent-1`, `agent-2`, …; the first message you send names it — one quick, tool-less Claude Haiku turn on the project's Claude account (`claude -p --model haiku`, a fraction of a cent, not saved to your resume list) turns it into a short, human-readable name like `Review pr 143 uploads`. A slash command counts when it has a task in its arguments (`/babysit-pr 178` gives a name like `Babysit pr 178`); a bare one like `/init` is skipped and the next message names it. A name you pick from the `⋯` menu (even before the suggestion lands) is never overwritten. Its row says **No worktree**. It opens on just its Agent tab; add more agents or terminals (also in the main checkout) from the column's **+** menu. Deleting it stops its agents and terminals and never touches the repo
- **Assign a PR to an agent without a worktree** — Such an agent has no branch for the app to match a pull request on, so when you end up opening a PR from one, link it yourself: **Assign pull request…** in the row's `⋯` menu picks from the repo's open (and recently merged) PRs, searchable by number, title or branch, or takes any number you type. The PR then shows on the row with its CI and draft state, groups the session under **Draft/Open/Merged PR**, and opens in a **PR** tab beside the Agent tab. **Change pull request…** and **Unassign pull request** in the same menu replace or clear it. The session is never deleted by the cleanup after merge: it isn't tied to the PR's branch. Agents can do this themselves with the `crucible` MCP server's `assign_pr` tool (see **Dispatching sessions from an agent**)
- **Import existing worktree…** — Bring in worktrees created outside CodeCrucible
- **Open existing branch…** — Create a session from a local or remote branch that has none yet, with autocomplete
- **Open as main branch** — Temporarily check out a session's branch on the main repo (useful for builds that need the real repo path)
- **Rename a session** — Give a session a more identifiable name from the row's `⋯` menu. The underlying git branch is renamed to match (lowercased, spaces as hyphens) when it is still the default `session/<name>`; a custom branch, or a cloud (or teleported) session's branch, stays as it is
- **Delete a session** — Removes the worktree and the local branch the app created. For a cloud (or teleported) session the confirm dialog also offers, unticked by default, to delete the branch on origin. Any Sandboxer sandbox built from the worktree is destroyed first (see **Sandboxer sandboxes** below)

![The New Session dialog: where it runs and the task, with dictation](docs/screenshots/new-session-dialog.png)

![The dialog's Advanced section](docs/screenshots/new-session-dialog-advanced.png)

![A session starting in the background](docs/screenshots/creating-session-card.png)

![Settings → New session defaults](docs/screenshots/settings-project-defaults.png)

![A local session's Model effort, starting on the project's default](docs/screenshots/new-session-dialog-local-effort.png)

![A local session started from a typed task](docs/screenshots/new-session-dialog-local-task.png)

![Rename session dialog](docs/screenshots/rename-session-dialog.png)

![An agent without a worktree, open on its Agent tab in the main checkout](docs/screenshots/repo-agent-session.png)

![Assigning a pull request to an agent without a worktree](docs/screenshots/assign-pr-dialog.png)

![A link from the conversation open in the Agent tab's link browser](docs/screenshots/agent-browser-link-open.png)

</details>

<details>
<summary><strong>Dispatching sessions from an agent</strong></summary>

Talk a plan through with one agent, then have it hand the pieces off: "start a session to fix the login redirect", "spin up two sessions for these, one in the cloud". The agent starts them and you open them from the sidebar like any other session.

- **How the agent can** — The app runs a small MCP server called `crucible` on `127.0.0.1` (on the same local port as the notification hooks, behind a token minted each time the app starts). Every interactive agent the app starts gets it with `--mcp-config`: the Agent tab and other visual agents, in sessions and in the Code workspace, and `claude` terminals. `--mcp-config` adds to your MCP servers rather than replacing them, so agents keep everything they would have anyway. The server's instructions tell the agent it can dispatch sessions and when to, so asking in plain words is enough. Cloud sessions, the review loop and other one-off `claude -p` runs don't get it
- **`dispatch_session`** — Starts a session from a task. The task becomes the new agent's first message, so the agent writes it to stand on its own. Options: `name` (otherwise taken from the task), `location` (`local`, the default, or `cloud`), `worktree` (`true` by default; `false` makes an agent in the main checkout with no branch, local only), `base_branch`, `branch_name` and `mode` (`single-branch`, the default, or `orchestrator`)
- **One task, one worktree, one PR** — By default a dispatched session is an ordinary worktree session: its own worktree and `session/<name>` branch, so its own pull request, cleaned up after the PR merges by the same **Settings → Cleanup after merge** rule as every other session. The agent is told to dispatch one session per task instead of bundling tasks together. The session that did the dispatching is left alone: a no-worktree "talking it through" session has no branch, so it stays until you delete it
- **Same as starting it yourself** — A dispatched session is created the same way as one from the New Session dialog: the same Claude account, settings, hooks and MCP servers (including `crucible`, so it can dispatch sessions of its own). It is created quietly: it appears in its project's sidebar with its agent already working, and your view doesn't switch to it. A toast says which session started it, and an icon on its row names that session
- **In the cloud** — With `location: "cloud"` the worktree and branch are created and pushed, and the `claude --cloud` create starts straight away (see **Cloud sessions & Teleport**) instead of waiting for you to open the session. If the CLI asks anything while creating it, the session's Agent tab shows the question for you to answer
- **`list_sessions` and `send_to_session`** — The agent can list the project's sessions (name, id, branch, local or cloud, who dispatched it) and send any of them a follow-up message: a local session gets it as its agent's next turn (starting the agent if it isn't running), a cloud session through `claude -p --cloud <id>`
- **`assign_pr`** — Links a pull request to a session with no worktree (the calling session by default, or `session_id`), the same as **Assign pull request…** in its row's menu. The server's instructions tell an agent in such a session to call it after it opens a PR. It checks the number against the repo's open and recently merged PRs; `pr_number: null` clears it. Worktree sessions are refused: they are matched to their branch's PR automatically. `list_sessions` shows each session's `assignedPR`
- **Permissions** — No permission flag is added: the `crucible` tools go through your default (auto) mode like any other MCP tool, so you may be asked to approve the first call

![A dispatched session's row in the sidebar](docs/screenshots/dispatched-session-card.png)

</details>

<details>
<summary><strong>Cloud sessions & Teleport</strong></summary>

Run a session's agent in [Claude Code on the web](https://claude.ai/code) instead of on your machine, watch it from the app, and bring it down locally when you want to test.

- **Cloud by default** — New sessions start in the cloud unless **Settings → New session defaults → Run in** is set to **Local** for the project. The New Session dialog's **Run in** starts from that default
- **Starting one** — The app owns the branch: the dialog closes as soon as you send, and in the background the worktree is created on the branch from the dialog's **Branch** field (from `origin/<base>`) and the session is saved (see **Starts in the background** above). Its Agent tab then, even while you're in another session, pushes the branch to GitHub (`git push -u origin <branch>`) and runs `claude --cloud "<task>" --on-branch <branch> --permission-mode auto` in a terminal right in the tab. Starting a cloud session is interactive in Claude Code, so if it asks anything (send this machine's settings, use its MCP servers, sign in) you answer it there. As soon as the CLI prints the new session's claude.ai/code link, the app saves it and the tab switches to the session. If the CLI stays attached to the session, a banner lets you look at its terminal or **Close** it (the cloud session keeps running). `--on-branch` makes the cloud agent check out and push to exactly the app's branch instead of a generated `claude/...` one (a CLI without the flag is retried without it), and the task is prefixed with a short instruction to commit and push only to that branch. Claude Code on the web does not restrict which branches it pushes to, so the default stays `session/<name>`; the repository's default branch can't be used. A cloud session needs a task: the chosen startup prompt, or what you type in the dialog's **Task** box. If the CLI exits without creating a session, its output and the error stay in the tab with **Retry**, **Open claude.ai/code** and **Delete session…**; the worktree is kept. A session whose creation was cut short by quitting the app offers the same on its next launch, rather than starting a second cloud session on its own
- **Connectors from the first turn** — claude.ai only attaches your connectors (Notion, Slack, Gmail and the rest) to a cloud session when a message from the claude.ai page arrives; the CLI's create message carries none, so a session that started work straight away ran its first turn without them. So the task is also prefixed with an instruction to hold (reply that it is ready, run no tools), and as soon as the session exists the app sends a short **Start the task now** message from the session's embedded claude.ai page (loaded in the background if the tab isn't on screen), which brings the connectors in with it. If the page can't send it within 90 seconds (for example you aren't signed in to claude.ai in the tab), the app sends the same message with `claude -p --cloud <id>` instead so the task still starts, and tells you to send any message from the claude.ai page to attach the connectors. If a send can't be confirmed, the app looks for the message in the session itself: when it is there the task has started and nothing is shown, and only when it is not does the app send it again (up to 3 sends in total, the last one with the CLI), so the agent never gets it twice. You are only told when all of that fails, or when the session can't be read to check. A kickoff cut short by quitting the app runs again on the next launch, unless the session already has the message
- **Auto mode and effort** — Cloud sessions start in auto permission mode (`--permission-mode auto`): the cloud agent works hands-off, still asking before anything riskier than an edit. Both this and the model effort sit one level deeper under **Advanced → Cloud options**: untick **Start in auto mode** to start in your Claude Code on the web default instead (no permission flag), and pick a **Model effort** (Low, Medium, High, Extra high, Max; `--effort <level>`) or leave it on **Default** for your account's. The header shows what you picked. Bypass and `acceptEdits` are never used
- **Single branch or orchestrator** — A cloud session in the New Session dialog (**Advanced → Session type**, starting on the project's default) is either **Single branch** (the default: pinned with `--on-branch` and told to commit and push only to its branch, as above) or **Orchestrator**. An orchestrator starts on the session branch but is not pinned to it (no `--on-branch`), and its task is prefixed instead with an instruction that it may create, check out, merge and push whichever branches the task needs, and list every branch it touched when it finishes. The same **Session type** choice is offered for **Local** sessions too (see below)
- **Local orchestrators** — Pick **Local** and **Orchestrator** in the New Session dialog and the session's worktree is still created on its own branch, but its agents start with an extra system prompt (`--append-system-prompt`) saying they start on that branch and may create, check out, merge and push whichever branches the task needs, and list every branch they touched when they finish. Because it is a system prompt rather than part of the task, it applies with or without a startup prompt, to every agent tab in the session, and after restarts and resumes. **Single branch**, the default, is the local session as before
- **Watching it** — The Agent tab shows the cloud session natively, in the same view as a local session: messages, tool calls, diffs, sub-agents and permission or question cards, read from claude.ai with your claude.ai sign-in (the one the embedded page uses). Send messages and follow-ups, answer cards and **Stop** a turn as usual; a turn in flight shows **Working** until its reply lands (the cloud streams no partial text). What only a local process can do is left out: the model and effort pickers, `/btw` asides, **Restart**, **End session** and `/clear`, and attachments other than images
- **Voice chat** — Turn on **Voice chat** at the top of the New Session dialog, next to **Run in** (cloud sessions only), to talk to the session the way claude.ai's **Talk to Claude** works. Once the session exists and its start message has gone, voice mode starts by itself. It works in the native view like any other cloud session. The call runs in the session's claude.ai page, kept loaded out of sight, and a **Voice** bar above the transcript mirrors it: the status line (**Listening…**), what you're saying and what Claude is saying as it happens, **Mute** / **Unmute**, and **End call** / **Start call**. Each spoken turn appears in the transcript, marked with a sound icon, in time order with typed messages and the agent's work. The audio is claude.ai's own call, so it plays and records natively both ways: the page uses your microphone (allowed for claude.ai only, audio only; macOS asks once) and plays the reply itself. Only the session you're in is live. When you switch to another session, the call keeps running but its page is muted and its microphone is switched off. Switch back and both come on again, so you can hop between voice sessions and talk to whichever is on screen. Anything said while you were away is in the transcript to read. A **Voice** switch in the cloud toolbar turns voice chat on or off for any cloud session (off ends the call). A voice session's page stays loaded while you're elsewhere, so the call isn't dropped by the 3-page limit. Spoken turns are read from the page as they happen, so turns from before the app started aren't in the native transcript (the **Page** view still has them)
- **Native or the claude.ai page** — **Settings → Cloud sessions → Cloud session view** picks **Native** (the default) or **claude.ai page**, the embedded page as before; the page is the fallback if the native view ever breaks. A **Native | Page** toggle in each cloud session's toolbar switches that one session until the app restarts. Either way the session is read natively in the background, so its notifications come from the session itself (every cloud session of the open project is followed, opened or not). While the page is shown, the native message box is hidden so only one of them sends
- **Automatic fallback** — When the app can't read a session natively (claude.ai's API changed), the tab shows the claude.ai page under a line saying why, with **Try native again**. Signed out of claude.ai, it shows the page so you can sign in, and goes back to native once you have. A network blip keeps the native view with a **Reconnecting to claude.ai…** line
- **Browser check** — When claude.ai's front door asks for a browser check, the transcript stays on screen with a banner while the app loads the session's claude.ai page once in the background, which usually clears the check with no input. If it hasn't cleared about 10 seconds after the page loaded, the banner reads **claude.ai wants a quick browser check** with **Open the check**, which shows the page in the tab (a toast says so once); the native view comes back by itself once the check is passed. The app never clicks or solves the check for you
- **The embedded page** — The claude.ai/code page is the real session page embedded in the app, so you watch and chat exactly as on the web. Each cloud session's page stays loaded like a browser tab: switching to another session (or moving the Agent tab to another column) and back is instant, with scroll position and anything you were typing intact. Up to 3 pages stay live; the least recently used is closed beyond that, a page hidden for 30 minutes is closed too (it reloads when you open the session again), and a session's page is closed when it is deleted or teleported. Sign in to claude.ai inside the tab once; it remembers you (a dedicated, persistent browser profile separate from the rest of the app). The toolbar shows a **Cloud** badge, the session's branch and **Teleport**; its menu has **Open in browser** and **Copy cloud session ID**. If the page fails to load you get **Retry** and **Open in browser**
- **Embedded page safety** — The page runs sandboxed with no access to the app, can only navigate within claude.ai / anthropic.com and the Google, Apple and GitHub sign-in pages (any other link opens in the Agent tab's link browser, see **Sessions & worktrees**), and is denied every permission except copying to the clipboard and, for voice chat, the microphone (claude.ai only, never the camera or screen). Enterprise SSO sign-in, which goes to your identity provider, opens in the browser, so use **Open in browser** in that case
- **Its pull request** — A cloud session's PR is the one on its branch, or, when the cloud agent opened it from a branch of its own (e.g. `claude/…`), the one whose description links to the session's claude.ai/code page. Either way the row shows it and, once it merges, **Settings → Cleanup after merge** removes the session like any other. The cloud session itself is left on claude.ai; it just leaves the sidebar, even if its local worktree can't be deleted (a toast says what is left on disk)
- **Queued messages** — A queued follow-up for a cloud session is sent to the cloud session (`claude -p "<message>" --cloud <id>`), not to a local agent
- **Teleport** — The **Teleport** button asks to confirm, checks the worktree has no uncommitted changes (if it does it lists them and stops; nothing is stashed for you), then runs `claude --teleport <id>` in the worktree. The tab shows a **Teleporting…** checklist of the CLI's steps (validating the session, fetching the conversation, getting branch info, checking out the branch, loading the conversation), with **Show terminal** to see the CLI itself. If Claude stops to ask something (stash, sign in, trust the folder, pick a checkout) the terminal opens on its own so you can answer. Once the conversation is saved locally, the app closes the CLI and the tab becomes a visual agent resuming that conversation, with its full history from the cloud session, and its cloud icon goes away. Current Claude Code only writes a teleported conversation to disk after its first new message, so once the CLI has loaded it and is idle at its prompt (no dialog showing) the app types one fixed, harmless message for you ("Teleport to this machine succeeded. This is an automated message from Crucible Code: take no action and reply only with 'Ready.'"), shown as a **Saving the conversation locally** step; once Claude has replied and the conversation is saved, the tab switches to the visual agent on its own, where that exchange appears as a single collapsed **Teleported from the cloud** note. It is sent at most once per teleport. If that saves nothing within a minute, the terminal opens (with the cursor in it) under a **Send any message below to finish bringing this session down** banner; once Claude has saved it, the header reads **Saved locally** and **Open in Agent view** appears (the app never closes the CLI on you once it is yours). If Claude Code reports that transcript saving is off, the teleport stops at once and says why instead of waiting forever. Until something is saved the only way out is **Cancel teleport**, which closes the CLI and leaves the session in the cloud. If nothing moves for two minutes the tab says so and shows the terminal. A teleport that ends with nothing saved locally (cancelled, the CLI killed, the app quit) is not treated as local: the session goes back to the cloud view with a notice that the teleport didn't finish and nothing was saved locally and **Teleport again**, so the cloud conversation is never swapped for a fresh agent. If the CLI exits early, its output and **Close teleport** stay in the tab. The app also reads the worktree's current branch: if the teleport checked out a different branch than the one the app created, the session follows the real branch and a notice says so, with an optional **Delete unused branch…** (local and origin, behind a confirm). Nothing is renamed or deleted on its own
- **After a restart** — A session teleported in an earlier run (or whose teleport was interrupted) opens the same way: the app finds the teleported conversation's transcript under your Claude config's `projects/` directory and resumes it as a visual agent with its whole history. If it can't find one, the teleport never finished: on load the session goes back to the cloud page with the same notice and **Teleport again** (sessions already stuck that way from older versions are moved back too)
- **Requirements** — Signed in to claude.ai in the Claude Code CLI (for the project's Claude account), and the repo on GitHub with the Claude GitHub App installed
- **Scheduled sessions** — Scheduled and Notion-started sessions still run locally, on the default `session/<name>` branch
- **Named from the task** — Leave the name and/or branch blank and they're picked from the task by Haiku before the worktree is created (see **Named from the first prompt** above), so the branch the cloud agent is pinned to is already the final `feat/…`, `fix/…` or `chore/…` one
- **Permissions** — No `--permission-mode` or bypass flag is passed to any of these commands; they run in your default (auto) mode

![Starting an orchestrator cloud session](docs/screenshots/new-session-dialog-orchestrator.png)
![Cloud options: auto mode and model effort](docs/screenshots/new-session-cloud-options.png)
![Voice chat with a cloud session in the native view](docs/screenshots/voice-chat-native.png)

![Starting an orchestrator local session](docs/screenshots/new-session-dialog-local-orchestrator.png)

</details>

<details>
<summary><strong>Session startup prompts</strong></summary>

Configure per-project prompts that can optionally auto-run in a new session's agent. Pick one when creating a session — it becomes the Agent tab's first message.

- **Per-project list** — Each project gets its own set of prompts, configured in **Settings → Startup prompts**
- **Slash commands or freeform** — Use Claude slash commands (`/notion-ticket`, `/run-tests`) or any freeform prompt
- **Optional input** — Use `{{input}}` in the command to ask the user for a value (e.g. a ticket URL) when creating the session
- **None by default** — Picking nothing keeps the existing behavior; the dialog only shows the picker (under the Task box) when prompts are configured for the project. Picking one replaces the Task box (with its input, if it takes one); picking **None** brings it back

![New Session dialog with startup prompts](docs/screenshots/new-session-dialog.png)
![Picking a prompt that takes input](docs/screenshots/new-session-dialog-with-input.png)
![Per-project startup prompt settings](docs/screenshots/startup-prompt-settings.png)
![Adding a startup prompt](docs/screenshots/startup-prompt-editor.png)

</details>

<details>
<summary><strong>Terminal management</strong></summary>

Sessions can open embedded terminals (xterm.js + node-pty) in the worktree directory. The Agent tab itself is a visual agent (see **Visual agents** below), not a terminal — except while a cloud session is being created, when the Agent tab shows the `claude --cloud` terminal (afterwards it shows the cloud session natively, or the embedded claude.ai page).

- **New terminal** — Add shell terminals from the workspace tab bar's **+** menu
- **Claude terminals elsewhere** — Foreground Claude custom buttons and the interactive review loop still run Claude Code in a terminal you can watch and type into
- **Review tab** — Runs `/review` on the session's pull request in a Claude terminal. It starts when you open the tab, never before
- **Theme sync** — Terminal colors update when you change the app theme
- **Claude Code theme** — Separately configurable light/dark theme for the Claude Code CLI
- **Intervention detection** — Terminal output is scanned for permission prompts and questions, triggering notifications

</details>

<details>
<summary><strong>Visual agents</strong></summary>

![Visual agent](docs/screenshots/visual-agent.png)

The agent interface: a chat UI for Claude Code, driven over `claude -p --input-format stream-json` instead of a terminal. There is no setting — every local session's **Agent** tab is a visual agent, and no Claude terminal is spawned for it. (A cloud session's Agent tab is the same view, read from claude.ai; see **Cloud sessions & Teleport**.)

- **Opening one** — Each session's Agent tab starts one (a startup prompt becomes its first message). **New agent** in the workspace tab bar's **+** menu opens another, labelled **Agent N**; **New terminal** opens a plain shell. Agent tabs from layouts saved before this change open as visual agents too
- **Code workspace** — **New agent** in the Code (editor) view opens a visual agent in the repo root too. These aren't tied to a session, so they start a fresh conversation after an app restart
- **What it's doing** — The bar at the top shows the session's state, model, context in use and cost so far. While a turn runs, a line above the composer says what Claude is doing right now (e.g. *Editing README.md*) and for how long
- **Background sessions** — Notion task pickups and scheduled sessions start the new session's visual agent with their prompt, and queued messages are sent to it, without opening the session
- **Images and files** — Drop images or any other files anywhere on the agent, paste them (a screenshot from the clipboard), or pick them with the **+** button in the composer. They wait as chips (images with a thumbnail) above the message and can be removed before sending; a message can be just attachments. Each file is saved to a per-agent folder in your temp directory (never the worktree) that the session can read (`--add-dir`), and the message names its path so Claude can open it; PNG, JPEG, GIF and WebP images up to 5 MB also go in as image blocks so Claude sees them directly. Up to 10 files of 20 MB each per message. Sent messages show their attachments as chips

  ![Attachments in the composer](docs/screenshots/visual-agent-attachments.png)
- **Model picker** — Choose a model at the foot of the composer (or with `/model`); switching mid-conversation keeps the conversation. The list comes from the session's own Claude Code, so it shows every model your account can use — including newly released ones such as Fable 5.2 — without an app update, with older ones under **Earlier models**. A built-in list (Opus, Fable, Sonnet, Haiku) covers the moment before Claude Code has answered
- **Effort picker** — The button beside the model picks the model effort (Default, Low, Medium, High, Extra high, Max; also `/effort`). An agent starts on the effort chosen in the New Session dialog (the project's default unless changed); switching it between turns restarts the agent's Claude Code on `--effort <level>` and resumes the same conversation. Each agent tab remembers its own choice across app restarts

  ![Model picker listing the models Claude Code reports](docs/screenshots/visual-agent-model-picker.png)

  ![Effort picker beside the model picker](docs/screenshots/visual-agent-effort-picker.png)

- **Dictation mode** — The microphone beside the model picker (on by default) sends text pasted into the composer straight away, as if you had pressed Enter, so a dictation app that pastes what you said sends it hands-free. It sends the whole draft, including anything typed before the paste; pasted images are still just attached. Turn it off to have pasted text wait for Enter or **Send**. The setting applies to every agent and is remembered across restarts

  ![The dictation microphone beside the model picker](docs/screenshots/visual-agent-dictation.png)
- **Smart dictation** — **Settings → Dictation → Smart dictation** decides what dictation mode sends. On (the default), it only sends a paste your dictation app made, so text you copy and paste yourself waits for Enter. It tells them apart by the clipboard: dictation apps such as Wispr Flow mark the text they paste as transient (the nspasteboard.org convention) and put your own clipboard back straight after, while a copy of your own carries no mark. Off, it sends every text paste, for a dictation app that doesn't mark its pastes. Password managers mark copied passwords the same way, so pasting one with smart dictation on sends it too

  ![Dictation settings](docs/screenshots/dictation-settings.png)
- **Tool cards** — Each tool call is a card: edits render as syntax-highlighted diffs, Bash shows the command and its output, reads and searches collapse into a one-line summary you can expand
- **Permission and question cards** — When Claude needs approval (or asks a question with options) the card appears inline with **Allow once** / **Always allow** / **Deny**, and the bar at the top switches to **Needs you**
- **Sub-agents** — Tasks Claude spawns appear in a tray above the composer, newest first so the latest ones are always in view without scrolling; click one to open its full thread in a sheet that slides in from the right. Each pill shows whether its agent is working, finished, failed or stopped. A background agent stays *working* until it actually ends, not just until it launches. A sub-agent also stays *working* while any sub-agent it started — at any depth — is still running. The sheet has its own message box: what you type there goes to that sub-agent (Claude passes it on with `SendMessage`, which resumes the agent if it has already finished), and it shows in the sub-agent's thread
- **Sub-agent details** — Every sub-agent shows what it runs on. Its pill in the tray (and its marker in the conversation) carries the model and effort it runs with, e.g. `Haiku 5.5 · Low`, once the call sets them or Claude Code reports them; hover a pill for a one-line summary. The top of its sheet always shows the key facts: **Model** (the model it actually runs on, as Claude Code reports it; until then the model the call asked for), **Effort** (what the call asked for, or *Inherited* with the session's effort), **Type** (`Explore`, `general-purpose`, a custom agent), **Runs** (foreground or background), **Depth** (shown from 2: a sub-agent of a sub-agent, and so on), and live **Tokens**, **Tool uses** and **Time**. **Details** opens the rest: a tree of every sub-agent beneath it at any depth, each with its own status, model, tokens and time (click one to open it), then the full model id and the alias it was asked for, isolation (e.g. `worktree`), agent and tool-call ids, start and end times, the token split (input, output, cache read, cache write), the last tool it called, its step and sub-agent counts, its output file, its full prompt and Claude Code's summary of how it ended. All of it comes from Claude Code's own stream (`task_started`, `task_progress`, `task_notification`, the Agent tool's result and the sub-agent's own messages), so it works for sub-agents, sub-sub-agents and deeper

  ![Sub-agent pills tagged with model and effort](docs/screenshots/visual-agent-subagent-tray.png)
  ![A sub-agent's sheet with its facts, agent tree and details open](docs/screenshots/visual-agent-subagent-details.png)
  ![A sub-agent three levels down, with an inherited effort](docs/screenshots/visual-agent-subagent-deep.png)
- **`/btw` asides** — Ask something without derailing the run: `/btw <question>` (or **Ask aside**) forks the conversation into a no-tools side session that opens in its own full-height panel, sliding out from the right edge of the tab with an accent border. The aside has its own chat bar, so it is a secondary conversation you can carry on — each follow-up resumes the fork, never the main conversation — then close (✕ or Esc) to go back to the main chat; its marker in the main conversation reopens it. If the link browser is open, it stays between the main chat and the aside. The aside's divider drags to resize (double-click resets it). Nothing said in an aside goes back into the main conversation
- **Slash menu** — Type `/` for every command the session's Claude Code offers, fuzzy-matched as you type: the panel's own `/btw`, `/model`, `/effort` and `/clear` (fresh conversation), then the repo's and your own commands and skills (`.claude/commands`, `.claude/skills`, plugins) with their descriptions and argument hints, then Claude Code's built-ins (`/compact`, `/init`, `/review` and more). The list comes from Claude Code itself when the session starts and updates when it discovers new skills mid-session. Enter runs the highlighted command straight away; Tab just inserts it so you can add arguments (commands that need one, like `/btw <question>`, are always inserted)
- **Stop / interrupt** — `Esc` or **Stop turn** interrupts the current turn. The bar's `⋯` menu has **Restart Claude** (same conversation), **End session…** (asks first, and the conversation is kept for **Restart**) and **Copy session ID**
- **Resume** — Each visual agent's Claude session id and model are saved on the session, so after an app restart the tab picks up the same conversation (its transcript is replayed from disk). To keep memory bounded the app holds the newest 5,000 events of a conversation and the first 32 KB of each tool result (the rest is noted as not shown); the full transcript stays on disk. Deleting a session frees everything the app held for it
- **Permissions** — Runs in your default (auto) permission mode: no `--permission-mode` or bypass flag is ever passed, and the worktree's hooks are written exactly as for terminal agents
- **Claude in Chrome** — Every Agent tab (and every `claude` terminal) starts with `--chrome`, so the Chrome connector works in a session just as it does in a plain `claude`. Without the flag Claude Code never connects Chrome for a `claude -p` process like the visual agent, even with Chrome's **Enabled by default** setting on. `/btw` asides and one-off runs such as the review loop don't get it

![Adding a visual agent tab](docs/screenshots/visual-agent-add-tab.png)

![A /btw aside open beside the main conversation](docs/screenshots/visual-agent-aside.png)

![The link browser between the main chat and an aside](docs/screenshots/agent-browser-with-aside.png)

![The slash menu listing the repo's commands and skills](docs/screenshots/visual-agent-slash-menu.png)

</details>

<details>
<summary><strong>Git integration</strong></summary>

The **Worktree** tab: commit history, changed files, and a GitHub-style diff viewer.

- **Commit log** — Opens on your uncommitted changes, with the commits below. Commits not pushed yet have an arrow, and ones already on the base branch are muted
- **Changed files** — Right-click a file to reveal it in Finder or copy its path; uncommitted ones can also be selected together and staged, unstaged, stashed or discarded (asks first)
- **GitHub-style diff viewer** — Three-zone rows (gutter / indicator / body) with tabular line numbers and progressive tinting so changes pop without overwhelming the surrounding context
- **Unified or split** — Switch in the diff's header; the choice is remembered for every diff in the app
- **Full-file syntax context** — Syntax highlighting (Shiki) splices the visible hunk back into the whole-file blob before tokenising, so hunks that start mid-class or mid-string still highlight correctly
- **Click-anywhere context expansion** — The "Show N unchanged lines" strip is one big click target; the arrow buttons beside it go 20 lines at a time. Works in both the worktree diff and PR diff.
- **Per-hunk collapse** — Click any `@@` row to fold a hunk; **Collapse hunks** in the diff header folds every hunk in the file
- **Image diffs** — **Side by side**, or flick between **Before** and **After** in the same place
- **Push & PR** — **Push** counts the commits waiting to go; **Create PR** becomes **PR #N** with its CI once there is one, and opens it. **Merge in** brings another branch into this one after checking for conflicts
- **Compare** — See the branch, uncommitted changes included, against any other: what its pull request would show. Step through all of it or one commit at a time, oldest first

<table>
<tr>
<td><img src="docs/screenshots/diff-viewer/storybook-diff-unified.png" alt="Unified diff with the GitHub-style gutter, indicator, and body zones" /></td>
<td><img src="docs/screenshots/diff-viewer/storybook-diff-split.png" alt="Side-by-side diff in split mode" /></td>
</tr>
<tr>
<td><img src="docs/screenshots/diff-viewer/storybook-diff-unified-expanded.png" alt="Unified diff after expanding context between two hunks" /></td>
<td><img src="docs/screenshots/diff-viewer/storybook-diff-split-expanded.png" alt="Split diff after expanding context between two hunks" /></td>
</tr>
</table>

</details>

<details>
<summary><strong>PR review</strong></summary>

Full pull request review without leaving the IDE — comparable to GitHub's web UI for the day-to-day review loop.

- **View-only, no checkout** — Clicking a PR just opens it: everything is read from GitHub, so no worktree is created and the main repo's branch and files are left alone. (Older versions opened each PR in a `pr-<n>` worktree; any left over are removed automatically once their PR is merged or closed.)
- **Header** — On every tab: state, title, branches, checks, review state, conflicts and unresolved comments, with **Request changes**, **Approve** and **Merge**
- **Conversation tab** — A merge readiness card, then the description, comments and review threads by file
- **Merge readiness** — Says whether the PR can merge and what it is waiting for: each reviewer and what they said (with a **Request review** picker), and the checks, failures first, each linking to its page
- **Safe comments** — Comments render as GitHub Markdown with their HTML limited to a short list of harmless tags; links open in your browser
- **Commits tab** — One commit at a time, each with its own files and diff. `<` and `>` step between commits, `[` and `]` between files
- **File tree** — Changed files with viewed-file tracking and unresolved-comment badges
- **File or Scroll** — One file at a time, or every file in one scroll, lazy-loaded for very large PRs
- **Same diff viewer** — Context expansion, hunk folding and unified/split work as in **Git integration**; surrounding lines come from the head SHA
- **Inline threads** — Reply to and resolve / unresolve review threads inline; resolved threads collapse to one line
- **Suggestion blocks** — `` ```suggestion `` blocks render as the proposed lines, with **Copy** and, in the Files tab, **Apply suggestion**, which writes the change to the project's checkout and commits it
- **Submit reviews** — Approve, request changes, or leave a comment
- **Merge** — Creates a merge commit and deletes the source branch, once GitHub says it can merge. Afterwards the base branch is fetched and fast-forwarded locally. Where it's checked out (usually the main repo) the files move with it via `git merge --ff-only`, so the merged changes never show up as reversed uncommitted edits. If you have local edits that would clash, or local commits on the base branch, it's left as it was
- **Sidebar sort & filter** — Per-repo sort (number, updated, created) and filters (ready or draft, unseen only, CI, assignee, author, review requested). "Me" pinned at the top of every person picker so the common case is one click
- **Sidebar display options** — **Settings → Pull request list** picks what each PR shows. By default: state, CI, number, author, updated time, review state, comments, a bold title until you open it, a badge when an agent needs you, and the base branch when it isn't the default one. Labels (all, or only the ones you pick), requested reviewers and assignees can be added. The default applies to every project without its own list; **Reset to default** drops a project's own

<table>
<tr>
<td><img src="docs/screenshots/pr-review-reviewers-mixed.png" alt="Reviewers with what each of them said" /></td>
<td><img src="docs/screenshots/pr-review-inlinethread-open.png" alt="Inline review thread" /></td>
</tr>
<tr>
<td><img src="docs/screenshots/pr-review-suggestion-multiline.png" alt="Suggestion block" /></td>
<td><img src="docs/screenshots/pr-review-contextmenu-changedfiles.png" alt="Right-click context menu on changed files" /></td>
</tr>
<tr>
<td><img src="docs/screenshots/pr-sort-filter-menu.png" alt="Sidebar PR sort and filter menu" /></td>
<td><img src="docs/screenshots/pr-sort-filter-menu-people.png" alt="Sidebar PR person filter picker" /></td>
</tr>
<tr>
<td><img src="docs/screenshots/pr-card-all-fields.png" alt="PR card with all display fields enabled" /></td>
<td><img src="docs/screenshots/pr-display-settings-full.png" alt="Per-project PR list display settings" /></td>
</tr>
</table>

#### PR Desk (full-width PR bar)

**Show as bottom bar**, in the menu of the sidebar's **Pull requests** header, moves the PR list into a full-width bar along the bottom of the window. The sidebar gives Sessions the whole height while the bar is open; the bar's own sidebar button puts the list back. Drag the bar's top edge to make it taller or shorter, or fold it to its header with the chevron. It's off until you open it, and it only polls GitHub (once a minute) while it's showing.

- **Stages** — Every open PR sits in one column: **Draft**, **Pending**, **Ready for me**, **Assigned** or **Parked**. The first rule that fits wins: parked by you; a draft; a parking label (hold, blocked, parked, delayed, deprioritised, later, wip) or a ticket in *Deprioritised*; assigned to or awaiting review from someone other than you; ready when CI is green, there are no merge conflicts and it's approved (by a person, or by the auto-review on the current commit); otherwise pending. These are the same rules the standalone PR Desk board uses
- **Notion tickets** — Each PR's ticket comes from the ticket bot's comment, the body's `## Notion Ticket` section, any Notion link in the body, or a ticket ID in the title. Its ID, status, title and project are read with the project's Notion integration token (**Settings → Notion**), so nothing extra to set up
- **Compact and Expanded** — Compact shows one line per PR: state, title, number, CI and author. Expanded has a row per Notion project (oldest project first, PRs without one under **No project** last), each split across the stage columns, with a link out to the project. Its cards add the ticket, review state (approved, auto-approved, changes requested, stale approval, conflicts) and labels. Hover or focus a card for buttons that open the ticket in Notion or the PR on GitHub, and to **Park** / **Unpark** it
- **Mine / All** — Mine keeps PRs you wrote, are assigned to, or are asked to review
- **Click a card** to open the PR exactly as from the sidebar

<table>
<tr>
<td><img src="docs/screenshots/pr-desk-compact.png" alt="PR Desk bar in compact view" /></td>
<td><img src="docs/screenshots/pr-desk-expanded.png" alt="PR Desk bar in expanded view" /></td>
</tr>
</table>

</details>

<details>
<summary><strong>Notion task integration</strong></summary>

Poll a Notion database for new tasks and auto-spawn a session per task. Sessions created this way carry a link back to the originating Notion page so you can jump straight to the ticket from the sidebar.

- **Auto-create sessions** — A poller watches your configured database every ~5 s; new rows matching your filters fire a session with the branch name, session name, and startup prompt resolved from page placeholders
- **OR filter groups** — Define multiple filter groups in the settings UI; a task is picked up if it matches *any* group (groups ORed; conditions within a group ANDed). Useful for "assigned to me in Project A *or* on the urgent list in Project B"
- **Ticket link** — The session's row shows a ticket icon with the page title in its tooltip, and **Open Notion ticket** in its `⋯` menu. It opens in the Notion desktop app (if installed) or your default browser — never inside Electron

![Session row with its Notion ticket icon](docs/screenshots/session-card-notion-ticket.png)

![Notion settings with multiple OR filter groups](docs/screenshots/notion-settings-multiple-groups.png)

</details>

<details>
<summary><strong>Sandboxer sandboxes</strong></summary>

[Sandboxer](https://github.com/mattmoran56/sandboxer-core) turns a git worktree into a running copy of the whole project: one container per branch with its own database, file storage and services, reachable at `https://<slug>--<app>--<project>.sbx.localhost`. The `sandboxer` CLI must be installed (`sandboxer doctor` checks the machine).

- **Off by default, per project** — Turn it on in **Settings → Sandboxer** and point it at the project's `sandboxer.yaml`. The path defaults to `sandboxer.yaml` at the repo root and can be any path relative to the root, or absolute. The page shows whether the file exists, how git sees it, and whether the CLI is installed
- **Config kept out of git** — A config that is not committed (e.g. listed in `.git/info/exclude`) never reaches a worktree on its own, so the app copies it to `<worktree>/sandboxer.yaml` before every start and makes sure it is excluded there too. A worktree that commits its own `sandboxer.yaml` is left alone. Because of the copy, `sandboxer up` also works by hand from a session's terminal
- **Sandbox panel** — An icon in the right activity bar (only for enabled projects) shows the active session's sandbox: its state, a link per app, and **Stop** / **Start**, **Logs**, **Shell** and **Destroy**
- **Progress in the panel** — **Start sandbox** runs `sandboxer up` in the background and the panel shows it: the current step, elapsed time, the full output on demand, and **Cancel**. A failed run opens its output so you can see why
- **Is it up yet?** — Every link has a dot: green when the app answers, pulsing while it is still starting, grey when it is a front-end sandboxer has not built in this sandbox (with a **Build** button that runs `sandboxer reload --web <app>` as a job). A count shows how many are ready, and the panel checks every few seconds until they all are
- **Destroyed with the session** — Deleting a session, whether by hand or by cleanup (including leftover PR review worktrees), runs `sandboxer down` for every sandbox built from the worktree, before the worktree is removed. That removes the container, database, uploads and its generated files. Anything that survives is reaped with `sandboxer gc` once the worktree is gone, and the app warns you if a sandbox still could not be destroyed
- **Startup sweep** — On launch, sandboxes whose session worktree no longer exists (e.g. deleted while Docker was down) are reaped with `sandboxer gc`

![Sandbox panel with link readiness](docs/screenshots/sandbox-panel-links.png)

![Sandbox panel while sandboxer up runs](docs/screenshots/sandbox-panel-building.png)

![Settings → Sandboxer](docs/screenshots/sandboxer-settings.png)

</details>

<details>
<summary><strong>Notifications & intervention detection</strong></summary>

Detects when Claude Code needs user input: visual agents report it from their run state (a permission or question card is waiting), and Claude terminals by scanning their output for permission prompts and questions.

- **Desktop notifications** — OS-level notifications when Claude needs attention
- **Dock badge** — macOS dock badge shows count of sessions needing input
- **Session status indicators** — Sidebar icons show working (spinner), needs you (amber dot), finished (green check)
- **Auto-clear** — Attention state clears when you navigate to the session
- **Cross-project** — Notification badges appear on project tabs for non-active projects too
- **Cloud session notifications** — A cloud session read natively (see **Cloud sessions & Teleport**) notifies from its own state, like a local visual agent. Otherwise, Claude Code on the web notifies when a session needs your input or finishes: Crucible intercepts those notifications in each cloud session's embedded claude.ai page and replays them as Crucible notifications on the session they are about: the OS notification carries claude.ai's own text, the session's row gets the attention dot (or the green check for a finished session) plus a line with what it said, and clicking the notification opens the session. The message also stays in a banner at the top of the session's Agent tab (with the time it arrived) until you **Dismiss** it or the next one replaces it, so you can still see what it asked for after clicking through. The claude.ai page is told notifications are allowed, so turn them on in Claude Code on the web's settings as usual; nothing is shown by the page itself (its real permission stays denied), only through Crucible, which also forwards it to a paired phone. A notification that names another cloud session goes to that session, looked up across all projects; one about a cloud session the app doesn't track is still shown, just not tied to a session. The same notification seen by several open pages is shown once. Notifications only arrive from claude.ai pages that are loaded in the app (a cloud session's page loads when you first open it; up to 3 stay live, and one hidden for 30 minutes is unloaded until you open it again); a session nobody has opened since launch can't notify until its page is loaded

![A relayed claude.ai notification on the cloud Agent tab](docs/screenshots/cloud-notification-agent-tab.png)
![The notice on the session's row](docs/screenshots/cloud-notification-session-card.png)

</details>

<details>
<summary><strong>Usage tracking</strong></summary>

What your Claude plan has left and where it went, from the right activity bar.

- **Limits** — The account's 5-hour session and weekly limits, then a row for each model with a weekly limit of its own (Fable, Opus, Sonnet), with the share used and when it resets; extra usage shows what you have spent. The figures come from Claude Code itself (its `get_usage` request, which runs no model turn and uses no tokens), topped up by what your running sessions report. Accounts on an API key have none
- **Warning dot** — The Usage icon gets an amber dot once any limit reaches 60% and a red one at 85%; its tooltip says which limit and how much
- **This session** — Estimated cost, tokens and time for the open session (Claude terminals also report lines changed)
- **Tokens and cost** — Every token the project's sessions have used, for today, 7 days, 30 days or all time. Start from the project and click down: a session, one of its agents, a sub-agent, and its own sub-agents. Each level shows its estimated cost, what is inside it (dearest first), the split by model, and the split into input, output, cache reads, cache writes and web searches. Agents you ran in the main checkout, and your own `claude` runs there, are listed together as **Main checkout**
- **How cost is estimated** — Tokens are priced one request at a time at Anthropic's API list prices, which ship with the app (`src/shared/model-pricing.ts`): each model's own rates, 5-minute and 1-hour cache writes, fast mode, US-only inference, Haiku 5.5's long-prompt rate and web searches. On a Pro or Max plan it isn't your bill. A model with no known price still shows its tokens, marked **No price**
- **Where the tokens come from** — Local agents, terminals and review loops: Claude Code's own transcripts, which it deletes after 30 days unless you raise `cleanupPeriodDays` in its settings. Cloud sessions: the events the app reads from claude.ai, kept as counts only (never message text), so a cloud session appears once the app has read a finished turn from it. Claude Code on the web doesn't report how much each sub-agent wrote, so that output is one line of its own
- **Last 7 days** — Messages a day, with totals for messages, sessions and tool calls
- **Auto-continue on limit** — When a session or agent actually hits its usage limit, a popup offers to queue a follow-up prompt that fires automatically once the window resets. The trigger watches terminal output for Claude's real "usage limit reached" banner (so for now it covers Claude terminals, not visual agents) — the message that genuinely blocks a conversation — not a usage percentage, so accounts with no hard limit (overage/extra usage) never mis-fire. Turn on **Settings → Usage & limits → Continue automatically** to skip the popup and queue `continue` for you

| Project | Session | Agent |
| --- | --- | --- |
| ![Tokens and cost for the project, by session and model](docs/screenshots/usage-tokens-overview.png) | ![One session, by agent and model](docs/screenshots/usage-tokens-session.png) | ![One agent, by sub-agent and model](docs/screenshots/usage-tokens-agent.png) |

</details>

<details>
<summary><strong>Code editor</strong></summary>

Built-in code editor for when you need to make quick edits without switching apps.

- **CodeMirror 6** — Language support for JavaScript, TypeScript, Python, CSS, HTML, JSON, and Markdown
- **Code folding** — Fold-gutter chevrons let you collapse functions, classes, and any other foldable region; `Cmd-Alt-[` / `Cmd-Alt-]` keymap supported
- **File explorer** — Directory tree for any worktree, with file watching for external changes
- **Right-click context menu** — Open, copy relative/absolute path, reveal in Finder, or delete a file (asks first, and it goes to the system trash)
- **Create and move** — Create files in any folder, and drag files or folders to move them
- **Opening it** — **Code**, at the top of the sidebar, opens the main checkout; picking a session or PR goes back to it
- **Branch picker** — Click the branch label next to **Code** in the sidebar to search and switch branches. Branches with a PR show its number and state (open / draft / merged). Switching with uncommitted changes prompts to either stash them or carry them onto the new branch.
- **Worktree tab** — The same commit log + working changes + diff viewer the session worktrees get, but pointed at the main repo so you can dig through history and uncommitted changes for whichever branch you have checked out.

<table>
<tr>
<td><img src="docs/screenshots/editor-branch-picker.png" alt="Branch picker dropdown showing branches with PR badges" /></td>
<td><img src="docs/screenshots/editor-worktree.png" alt="Worktree tab in Code mode showing commits, changed files, and diff viewer" /></td>
</tr>
</table>

</details>

<details>
<summary><strong>Notes</strong></summary>

Per-project notes panel accessible from the right activity bar.

- Create and edit notes; they save as you type, and the first line is the title. Deleting one asks first
- Useful for tracking session goals, review checklists, or project context

</details>

<details>
<summary><strong>Custom buttons</strong></summary>

Add your own buttons under **Settings → Custom buttons**.

- **Three placements** — Session (its tab row), top bar, or right bar. When a row gets tight they lose their labels, then fold into one menu
- **Three action types** — An app action (such as starting a session), or a shell command or Claude prompt with template variable substitution (`{{branch}}`, `{{worktreePath}}`, `{{sessionName}}`, `{{repoPath}}`, `{{projectName}}`)
- **Two execution modes** — Background (silent with toast notification on completion) or terminal (interactive with live output)
- **Button groups** — Organize related buttons into dropdown menus
- **Scope control** — Global, all projects, or specific projects only
- **Keyboard shortcuts** — Assign Electron accelerator shortcuts (e.g. `Cmd+Shift+T`)
- **Confirmation dialogs** — Optional confirmation prompt before executing destructive actions
- **Icon picker** — 30 built-in icons, or any emoji

</details>

<details>
<summary><strong>Review loop</strong></summary>

Automate the review → triage → fix cycle on a branch. There are three variants, chosen in **Settings → Review loop** — **Lite**, **Pro**, and **Efficient**.

**Lite and Pro** run each round as three phases — Review, Triage, Implementation — in one of two run modes:

- **Headless (`-p`, the default)** — each phase runs as a background `claude -p` process with **no pseudo-terminal**, and the panel streams its transcript read-only. Because it uses no PTY, you can run many loops at once without hitting the macOS pseudo-terminal limit. It runs in your normal auto permission mode — never `--dangerously-skip-permissions` and never `--permission-mode acceptEdits`.
- **Interactive** — each phase opens a live Claude Code terminal side by side that you can watch and type into in real time, so you can step in and steer it whenever you want.

1. **Review** — A Claude terminal reviews the diff vs. base. In the Pro variant it writes structured findings to `.crucible/review-loop/round-N-issues.json`; in Lite it runs `/review` on the PR.
2. **Triage** — A second Claude terminal reads those findings and fans out a sub-agent per issue. Each sub-agent decides `fix` / `skip` / `defer` / `noop` and writes a short justification.
3. **Implementation** — A third Claude terminal applies the fixes, commits, and pushes.

In interactive mode each phase advances when its turn finishes (detected via Claude's `Stop` hook), then its terminal becomes read-only and keeps its output; in headless mode the phase ends when the `claude -p` process exits. Either way the next phase starts in a fresh column. Each round is its own block, newest first; finished ones fold to a line with their outcome that you can open again.

**Efficient** is a token-frugal variant with a fixed two-panel topology. A *fresh* review genuinely benefits from clear, unbiased context every round, but triage and implementation don't — so it spends fresh context only where it matters:

- **Left** — a fresh, headless `claude -p` **review** per round, stacked newest-first. Clear context every round keeps each review honest.
- **Right** — **one long-lived, interactive worker** terminal that triages then implements for *every* round, keeping its conversation across the whole loop. Because it remembers earlier rounds, it won't re-litigate issues it already deliberately skipped or deferred. Round 1's review is handed to it at spawn; later rounds' reviews are pasted into the live session, and each turn advances on the worker's `Stop` hook.

This trades three fresh sessions per round (Lite/Pro) for one fresh review plus a persistent worker — much cheaper over a multi-round loop, with better continuity. The run-mode toggle doesn't apply (the topology is fixed); convergence is the same as Lite (a round with no new commit is "clean").

The loop stops on the first of: N consecutive clean rounds (default 2), iteration cap (default 5), or manual cancel. Phase terminals are swept when a loop finishes, when a new loop starts for the session, and when the session is closed, so PTYs never accumulate toward the macOS limit. Workspace defaults and per-project overrides live in **Settings → Review loop**, including the headless/interactive run-mode toggle and a per-project toggle that hides the toolbar button and prevents the loop from running for that scope.

Skipped or deferred items get summarised in a single sticky comment on the open PR (using a hidden marker so subsequent rounds update the same comment instead of re-posting). That gives reviewers a record of what was knowingly left undone and why.

The **Review loop** tab opens with a one-line summary: the current phase (or how it ended), the round, the time taken and what was found. Below it, Lite/Pro rounds have their three columns (each a live terminal or a streamed headless transcript), the triage decision on each finding, and a log. Efficient has its two panels instead.

<table>
<tr>
<td><img src="docs/screenshots/review-loop-running.png" alt="Review loop tab while a loop is mid-triage" /></td>
<td><img src="docs/screenshots/review-loop-completed.png" alt="Review loop tab after the loop converged" /></td>
</tr>
<tr>
<td><img src="docs/screenshots/review-loop-headless.png" alt="Headless run: each phase streams its claude -p transcript read-only, no terminal" /></td>
<td><img src="docs/screenshots/review-loop-settings.png" alt="Workspace defaults and per-project overrides, including the variant and headless/interactive run-mode toggles" /></td>
</tr>
<tr>
<td colspan="2"><img src="docs/screenshots/review-loop-efficient.png" alt="Efficient variant: stacked fresh reviews on the left, one persistent interactive worker on the right" /></td>
</tr>
</table>

</details>

<details>
<summary><strong>Architecture</strong></summary>

Three-layer Electron architecture with strict process isolation:

```
src/
├── main/            # Electron main process (Node.js)
│   ├── ipc/         # IPC handlers (one file per domain)
│   └── services/    # Business logic (git, worktree, terminal, notification)
├── preload/         # contextBridge — typed API on window.api
├── renderer/        # React UI (no Node.js access)
│   ├── components/
│   │   ├── ui/            # The design system (Button, Dialog, Tabs, Meter, icons, ...)
│   │   ├── layout/        # App shell (ProjectTabs, SessionSidebar, SessionWorkspace)
│   │   ├── sessions/      # Session list and dialogs (SessionList, CreateSessionDialog)
│   │   ├── visual-agent/  # The Agent tab's chat (VisualAgentPanel, Composer, SubagentTray)
│   │   ├── cloud/         # Cloud sessions and teleport
│   │   ├── agent-browser/ # The Agent tab's link browser
│   │   ├── git/           # Worktree tab (CommitList, ChangedFiles, DiffViewer)
│   │   ├── files/         # File trees and lists shared by git and PR views
│   │   ├── pullrequests/  # PR review (PRHeader, MergeReadinessCard, PRFilesTab)
│   │   ├── prdesk/        # PR Desk bar
│   │   ├── review-loop/   # Review loop tab
│   │   ├── terminal/      # Terminals (TerminalView, ReviewTerminalPanel)
│   │   ├── editor/        # Code editor (CodeEditorPanel, FileExplorer)
│   │   ├── settings/      # Settings pages (SettingsPage, sections.ts)
│   │   ├── buttons/       # Custom buttons (CustomButtonBar, IconPicker)
│   │   └── notes/ usage/ sandboxer/  # Right-hand panels
│   ├── stores/      # Zustand state, one store per domain
│   ├── hooks/       # Shared hooks (useResizable, useFocusTrap, useRovingIndex)
│   └── styles/      # Tailwind + CSS custom property themes
└── shared/          # Types, constants, patterns shared across processes
```

### Tech stack

- **Runtime**: Electron 33 (main + renderer)
- **UI**: React 19, TypeScript, Tailwind CSS 4
- **Build**: electron-vite 5, Vite 8
- **State**: Zustand
- **Terminal**: xterm.js + node-pty
- **Git**: simple-git
- **Syntax highlighting**: Shiki
- **Code editor**: CodeMirror 6
- **Markdown**: marked

### IPC

All communication between renderer and main process goes through typed IPC channels defined in `src/shared/constants.ts`. The renderer has no Node.js access — it communicates exclusively via `window.api`, exposed by the preload script with `contextIsolation: true`.

### Windows

`src/main/services/window-manager.service.ts` owns every app window and which project tabs each shows (saved to `window-layout.json`). IPC handlers and services send events through `appWindows`, a stand-in window that broadcasts to every open window, and each renderer filters for the terminals, agents and sessions it shows. Events that trigger one-time work in the renderer (a scheduled session firing, a Notion task being picked up) go to one window only.

### Stays awake while running

So long-running work — terminals, Claude sessions, review loops and the remote relay — keeps running when you lock the screen and walk away, the app prevents the Mac from sleeping for its entire lifetime. It holds an Electron `powerSaveBlocker` of type `prevent-app-suspension` (started on launch, released on quit, re-armed after a forced sleep/resume), so the *system* stays awake while the *display* is still free to turn off when the screen locks. See `src/main/services/keep-awake.service.ts`. No setting — it's always on while the app is open.

</details>

<details>
<summary><strong>Theming</strong></summary>

Eight built-in themes: **Tokyo Night** (default), **Light**, **Soft Light**, and **Ultra Dark**, plus a high-contrast version of each. Pick one in **Settings → Appearance**, or turn on **Match system** to follow your computer with one light and one dark theme.

In every theme, text is at least 4.5:1 (WCAG 2.2 AA) on every background layer. The high-contrast themes keep the hues of their base theme but meet AAA: every colour that carries text (including the terminal ANSI colours) is at least 7:1 against every background layer, borders are at least 3:1, and selected terminal text stays at 7:1. Syntax highlighting in diffs and code blocks uses Shiki's GitHub high-contrast syntax themes. The ratios are enforced by `tests/unit/shared/themes.test.ts`.

| Tokyo Night High Contrast | Ultra Dark High Contrast |
|---|---|
| ![Tokyo Night High Contrast](docs/screenshots/theme-dark-hc.png) | ![Ultra Dark High Contrast](docs/screenshots/theme-ultra-dark-hc.png) |
| **Light High Contrast** | **Soft Light High Contrast** |
| ![Light High Contrast](docs/screenshots/theme-light-hc.png) | ![Soft Light High Contrast](docs/screenshots/theme-soft-light-hc.png) |

A theme is twelve colours, defined as CSS custom properties in `src/renderer/styles/globals.css` with a matching entry (plus the terminal palette) in `src/shared/themes.ts`. Tailwind utilities reference these properties, so switching themes is instant. [DESIGN.md](DESIGN.md) says what each colour means and when to use it.

Terminal colors sync with the app theme. The Claude Code CLI theme (light/dark) can be set separately on the same page.

To add a theme, add its `[data-theme="your-theme"]` block and its `themes.ts` entry with the same colours; the unit tests check that the two agree and that text stays readable.

</details>

<details>
<summary><strong>Keyboard shortcuts</strong></summary>

| Key | Action |
|-----|--------|
| Cmd+N | New session |
| Cmd+, | Open or close settings |
| Arrow Up/Down | Navigate lists (sessions, commits, files) |
| Arrow Left/Right | Navigate tabs |
| Enter / Space | Activate selection |
| `[` / `]` | Previous / next file in a pull request or comparison |
| `<` / `>` | Previous / next commit in a pull request or comparison |
| Escape | Close the topmost dialog, menu or panel, or settings |
| Tab | Standard focus navigation |

All interactive elements use `focus-visible` rings — visible on keyboard navigation, hidden on mouse clicks.

</details>

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). The short version: PR descriptions should explain the **intent and prompt** behind the change, not just the code. Features are accepted based on whether the aim fits the project. UI work follows [DESIGN.md](DESIGN.md), the design system.

## License

[MIT](LICENSE) — do whatever you want with it.
