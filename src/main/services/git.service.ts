import { readFile, unlink } from 'node:fs/promises'
import { execFile } from 'node:child_process'
import { join } from 'node:path'
import { promisify } from 'node:util'
import simpleGit, { SimpleGit } from 'simple-git'
import type { Commit, FileDiff, PRFile } from '../../shared/types'

const execFileAsync = promisify(execFile)

/** Git's well-known empty tree: what a commit without a parent is compared with. */
const EMPTY_TREE = '4b825dc642cb6eb9a060e54bf8d69288fbee4904'

function git(repoPath: string): SimpleGit {
  // Non-ASCII paths as they are, not "\\321\\204.ts": the UI matches files by path.
  return simpleGit({ baseDir: repoPath, config: ['core.quotepath=false'] })
}

const FILE_STATUS: Record<string, FileDiff['status']> = {
  A: 'added',
  C: 'added',
  D: 'deleted',
  R: 'renamed',
}

/**
 * The files a `git diff <args>` touches, with status and line counts. A rename
 * is listed once, under its new path. Uses `-z` so no path is quoted or cut.
 */
async function diffFiles(g: SimpleGit, args: string[]): Promise<FileDiff[]> {
  const fields = (await g.raw(['diff', '--raw', '--numstat', '-z', '--find-renames', ...args])).split('\0')
  const files = new Map<string, FileDiff>()
  for (let i = 0; i < fields.length; i++) {
    const field = fields[i]
    if (field.startsWith(':')) {
      const code = field.slice(field.lastIndexOf(' ') + 1).charAt(0)
      const moved = code === 'R' || code === 'C'
      const filePath = fields[i + (moved ? 2 : 1)]
      i += moved ? 2 : 1
      if (!files.has(filePath)) {
        files.set(filePath, { filePath, status: FILE_STATUS[code] ?? 'modified', insertions: 0, deletions: 0 })
      }
      continue
    }
    const stat = field.match(/^(\d+|-)\t(\d+|-)\t([\s\S]*)$/)
    if (!stat) continue
    // A rename leaves the path empty here and puts old and new after it.
    const filePath = stat[3] || fields[i + 2]
    if (!stat[3]) i += 2
    const file = files.get(filePath)
    if (!file) continue
    file.insertions = Number(stat[1]) || 0
    file.deletions = Number(stat[2]) || 0
  }
  return [...files.values()]
}

const toPRFile = (f: FileDiff): PRFile => ({
  path: f.filePath,
  status: f.status,
  additions: f.insertions,
  deletions: f.deletions,
})

/** Git instance with LFS hooks suppressed — use for checkout operations */
function gitNoLFS(repoPath: string): SimpleGit {
  return simpleGit({
    baseDir: repoPath,
    unsafe: { allowUnsafeHooksPath: true },
  }).env('GIT_LFS_SKIP_SMUDGE', '1')
}

export async function getStatus(repoPath: string) {
  const status = await git(repoPath).status()
  return status
}

export async function getLog(repoPath: string, maxCount = 50): Promise<Commit[]> {
  const log = await git(repoPath).log({ maxCount })
  return log.all.map((entry) => ({
    hash: entry.hash,
    message: entry.message,
    author: entry.author_name,
    date: entry.date,
  }))
}

export async function getDiff(repoPath: string, commitHash: string): Promise<FileDiff[]> {
  const g = git(repoPath)
  // Check if commit has a parent; root commits need special handling
  let parentRef = `${commitHash}~1`
  try {
    await g.raw(['rev-parse', '--verify', parentRef])
  } catch {
    // Root commit: diff against the git empty tree
    parentRef = EMPTY_TREE
  }
  return diffFiles(g, [parentRef, commitHash])
}

export async function getFileDiff(
  repoPath: string,
  commitHash: string,
  filePath: string
): Promise<string> {
  const g = git(repoPath)
  // Check if commit has a parent; root commits need special handling
  let hasParent = true
  try {
    await g.raw(['rev-parse', '--verify', `${commitHash}~1`])
  } catch {
    hasParent = false
  }
  if (hasParent) {
    return g.diff([`${commitHash}~1`, commitHash, '--', filePath])
  }
  // Root commit: diff against empty tree
  return g.diff([EMPTY_TREE, commitHash, '--', filePath])
}

export interface CheckoutResult {
  stashed: boolean
  detachedWorktree?: string // worktree path that was detached to free the branch
  error?: string
}

export type CheckoutMode = 'stash' | 'carry'

export async function checkoutBranch(
  repoPath: string,
  branch: string,
  mode: CheckoutMode = 'stash'
): Promise<CheckoutResult> {
  const g = git(repoPath)
  const gc = gitNoLFS(repoPath)

  // Stash any uncommitted changes (unless caller asked to carry them)
  const status = await g.status()
  const dirty =
    status.modified.length > 0 ||
    status.not_added.length > 0 ||
    status.created.length > 0 ||
    status.deleted.length > 0 ||
    status.staged.length > 0
  let stashed = false

  if (dirty && mode === 'stash') {
    await g.raw([
      'stash',
      'push',
      '-m',
      `codecrucible: auto-stash before switching to ${branch}`,
    ])
    stashed = true
  }

  // Try local checkout first — fastest path for worktree branches
  try {
    await gc.raw(['-c', 'core.hooksPath=/dev/null', 'checkout', branch])
    return { stashed }
  } catch {
    // May not exist locally, or is in a worktree
  }

  // Fetch from remote, then try creating a local tracking branch
  try {
    await g.raw(['fetch', 'origin', branch])
  } catch {
    // Branch may only exist locally (e.g. in a worktree) — continue
  }

  try {
    await gc.raw(['-c', 'core.hooksPath=/dev/null', 'checkout', '-b', branch, `origin/${branch}`])
    return { stashed }
  } catch {
    // Branch exists locally — likely in a worktree
  }

  // Find which worktree has this branch and detach it
  let detachedWorktree: string | undefined
  try {
    const wtOutput = await g.raw(['worktree', 'list', '--porcelain'])
    let wtPath = ''
    for (const line of wtOutput.split('\n')) {
      if (line.startsWith('worktree ')) {
        wtPath = line.slice('worktree '.length)
      } else if (line.startsWith('branch refs/heads/') && line.slice('branch refs/heads/'.length) === branch) {
        // This worktree has our branch — detach it
        const wtGit = gitNoLFS(wtPath)
        await wtGit.raw(['-c', 'core.hooksPath=/dev/null', 'checkout', '--detach'])
        detachedWorktree = wtPath
        break
      }
    }
  } catch (err) {
    return { stashed, error: err instanceof Error ? err.message : String(err) }
  }

  // Now the branch should be free — checkout
  try {
    await gc.raw(['-c', 'core.hooksPath=/dev/null', 'checkout', branch])
    return { stashed, detachedWorktree }
  } catch (err) {
    return { stashed, detachedWorktree, error: err instanceof Error ? err.message : String(err) }
  }
}

export async function restoreWorktreeBranch(worktreePath: string, branch: string): Promise<void> {
  const g = gitNoLFS(worktreePath)
  await g.raw(['-c', 'core.hooksPath=/dev/null', 'checkout', branch])
}

/** Fetch a branch from origin and fast-forward the local ref if possible. */
/** Path of the worktree (main repo included) that has `branch` checked out, if any. */
async function worktreeWithBranch(repoPath: string, branch: string): Promise<string | null> {
  let output: string
  try {
    output = await git(repoPath).raw(['worktree', 'list', '--porcelain'])
  } catch {
    return null
  }
  let curPath = ''
  for (const line of output.split('\n')) {
    if (line.startsWith('worktree ')) curPath = line.slice('worktree '.length)
    else if (line === `branch refs/heads/${branch}`) return curPath
  }
  return null
}

/**
 * Fast-forward local `branch` to `origin/<branch>` (which must already be
 * fetched). Never moves a ref behind a checked-out working tree:
 *
 * - Checked out in a worktree (or the main repo) → `git merge --ff-only` there,
 *   so the index and files move with the ref. Git refuses if local edits would
 *   be overwritten, which leaves everything untouched.
 * - Not checked out → move the ref directly, but only when it's a true
 *   fast-forward, so unpushed local commits are never dropped.
 *
 * A bare `update-ref` on a checked-out branch is what used to make a merged
 * PR's changes reappear, reversed, as uncommitted edits.
 * Best-effort: any failure leaves the branch where it was.
 */
export async function fastForwardLocalBranch(repoPath: string, branch: string): Promise<void> {
  const remoteRef = `refs/remotes/origin/${branch}`
  const localRef = `refs/heads/${branch}`
  // Plain execFile (not simple-git) for probes: we need the exit code, and
  // simple-git doesn't reject on a silent non-zero exit.
  const run = (cwd: string, args: string[]) =>
    execFileAsync('git', args, { cwd, env: { ...process.env, GIT_LFS_SKIP_SMUDGE: '1' } })
  const ok = (cwd: string, args: string[]) => run(cwd, args).then(() => true, () => false)

  if (!(await ok(repoPath, ['rev-parse', '--verify', '--quiet', remoteRef]))) return

  const checkedOutAt = await worktreeWithBranch(repoPath, branch)
  if (checkedOutAt) {
    // Diverged or dirty → git refuses and nothing changes.
    await ok(checkedOutAt, ['merge', '--ff-only', '--quiet', remoteRef])
    return
  }

  let localSha: string
  try {
    localSha = (await run(repoPath, ['rev-parse', '--verify', '--quiet', localRef])).stdout.trim()
  } catch {
    return // No local branch — nothing to update.
  }
  if (!localSha) return
  // Not a fast-forward (local has commits origin lacks) → leave it alone.
  if (!(await ok(repoPath, ['merge-base', '--is-ancestor', localRef, remoteRef]))) return
  // Pass the old value so a concurrent change makes this a no-op.
  await ok(repoPath, ['update-ref', localRef, remoteRef, localSha])
}

export async function fetchAndPull(repoPath: string, branch: string): Promise<void> {
  const g = git(repoPath)
  await g.raw(['fetch', 'origin', branch])
  await fastForwardLocalBranch(repoPath, branch)
}

export async function pushBranch(repoPath: string): Promise<void> {
  const g = git(repoPath)
  const status = await g.status()
  const branch = status.current ?? 'HEAD'
  await g.raw(['push', 'origin', branch, '--set-upstream'])
}

export async function getRemoteUrl(repoPath: string): Promise<string | null> {
  try {
    const g = git(repoPath)
    const url = await g.remote(['get-url', 'origin'])
    return url?.trim() ?? null
  } catch {
    return null
  }
}

export function remoteUrlToGitHub(remoteUrl: string): string | null {
  // https://github.com/owner/repo.git  or  git@github.com:owner/repo.git
  const httpsMatch = remoteUrl.match(/https:\/\/github\.com\/(.+?)(?:\.git)?$/)
  if (httpsMatch) return `https://github.com/${httpsMatch[1]}`
  const sshMatch = remoteUrl.match(/git@github\.com:(.+?)(?:\.git)?$/)
  if (sshMatch) return `https://github.com/${sshMatch[1]}`
  return null
}

export async function getDefaultBranch(repoPath: string): Promise<string> {
  const g = git(repoPath)
  try {
    const ref = (await g.raw(['symbolic-ref', 'refs/remotes/origin/HEAD'])).trim()
    return ref.replace(/^refs\/remotes\/origin\//, '')
  } catch {
    try {
      return (await g.raw(['symbolic-ref', '--short', 'HEAD'])).trim()
    } catch {
      return 'main'
    }
  }
}

export async function listBranches(repoPath: string): Promise<string[]> {
  const g = git(repoPath)
  const result = await g.branch(['-a'])
  return result.all
    .map((b) => b.replace(/^remotes\/origin\//, '').trim())
    .filter((b) => !b.startsWith('HEAD'))
    .filter((v, i, arr) => arr.indexOf(v) === i) // dedupe
    .sort()
}

export interface MergeCheckResult {
  hasConflicts: boolean
}

export async function checkMerge(repoPath: string, branch: string): Promise<MergeCheckResult> {
  const g = git(repoPath)
  try {
    const mergeBase = await g.raw(['merge-base', 'HEAD', branch])
    const mergeTree = await g.raw(['merge-tree', mergeBase.trim(), 'HEAD', branch])
    const hasConflicts = mergeTree.includes('<<<<<<<')
    return { hasConflicts }
  } catch {
    return { hasConflicts: true }
  }
}

export async function mergeBranch(repoPath: string, branch: string): Promise<void> {
  const g = git(repoPath)
  await g.merge([branch])
}

export async function getWorkingFileDiff(repoPath: string, filePath: string): Promise<string> {
  const g = git(repoPath)
  const staged = await g.diff(['--cached', '--', filePath])
  const unstaged = await g.diff(['--', filePath])
  const patch = [staged, unstaged].filter(Boolean).join('\n')
  if (patch) return patch

  // Untracked file: git diff won't show anything, so build a synthetic diff
  try {
    const content = await readFile(join(repoPath, filePath), 'utf-8')
    const lines = content.split('\n')
    // Remove trailing empty line from final newline
    if (lines.length > 0 && lines[lines.length - 1] === '') lines.pop()
    const lineCount = lines.length
    const body = lines.map((l) => `+${l}`).join('\n')
    return `--- /dev/null\n+++ b/${filePath}\n@@ -0,0 +1,${lineCount} @@\n${body}\n`
  } catch {
    return ''
  }
}

export interface CommitStatuses {
  unpushedHashes: string[]
  newBranchHashes: string[]
}

export async function getCommitStatuses(repoPath: string): Promise<CommitStatuses> {
  const g = git(repoPath)
  const status = await g.status()
  const branch = status.current ?? 'HEAD'

  let unpushedHashes: string[] = []
  try {
    const result = await g.raw(['log', `origin/${branch}..HEAD`, '--format=%H'])
    unpushedHashes = result.trim().split('\n').filter(Boolean)
  } catch {
    // The branch isn't on the remote yet: count only what no remote branch has,
    // not the whole history it was cut from.
    try {
      const result = await g.raw(['log', 'HEAD', '--not', '--remotes', '--format=%H'])
      unpushedHashes = result.trim().split('\n').filter(Boolean)
    } catch {}
  }

  let newBranchHashes: string[] = []
  for (const base of ['main', 'master']) {
    try {
      const result = await g.raw(['log', `${base}..HEAD`, '--format=%H'])
      newBranchHashes = result.trim().split('\n').filter(Boolean)
      break
    } catch {}
  }

  return { unpushedHashes, newBranchHashes }
}

export async function getWorkingDiff(repoPath: string): Promise<string> {
  const g = git(repoPath)
  // Show both staged and unstaged changes
  const unstaged = await g.diff()
  const staged = await g.diff(['--cached'])
  // Untracked files are not picked up by `git diff`; synthesize an addition
  // diff for each so they render in the branch-compare view.
  const status = await g.status()
  const untrackedDiffs: string[] = []
  for (const filePath of status.not_added) {
    const synth = await synthesizeAddedFileDiff(repoPath, filePath)
    if (synth) untrackedDiffs.push(synth)
  }
  return [staged, unstaged, ...untrackedDiffs].filter(Boolean).join('\n')
}

async function synthesizeAddedFileDiff(repoPath: string, filePath: string): Promise<string | null> {
  let buf: Buffer
  try {
    buf = await readFile(join(repoPath, filePath))
  } catch {
    return null
  }
  // Skip binary files — produce a stub note instead of garbled text.
  const isBinary = buf.includes(0)
  const header =
    `diff --git a/${filePath} b/${filePath}\n` +
    `new file mode 100644\n` +
    `index 0000000..0000000\n` +
    `--- /dev/null\n` +
    `+++ b/${filePath}\n`
  if (isBinary) {
    return header + `Binary files /dev/null and b/${filePath} differ\n`
  }
  const text = buf.toString('utf8')
  if (text.length === 0) return header + `@@ -0,0 +0,0 @@\n`
  const hadTrailingNewline = text.endsWith('\n')
  const body = hadTrailingNewline ? text.slice(0, -1) : text
  const lines = body.split('\n')
  const hunk = `@@ -0,0 +1,${lines.length} @@\n`
  const added = lines.map((l) => `+${l}`).join('\n')
  const tail = hadTrailingNewline ? '\n' : '\n\\ No newline at end of file\n'
  return header + hunk + added + tail
}

// ── Branch comparison (PR preview) ─────────────────────────────────────────

export async function getCompareFiles(repoPath: string, baseBranch: string): Promise<PRFile[]> {
  return (await diffFiles(git(repoPath), [`${baseBranch}...HEAD`])).map(toPRFile)
}

export async function getCompareDiff(repoPath: string, baseBranch: string): Promise<string> {
  return git(repoPath).diff([`${baseBranch}...HEAD`])
}

export async function getCompareFileDiff(
  repoPath: string,
  baseBranch: string,
  filePath: string
): Promise<string> {
  return git(repoPath).diff([`${baseBranch}...HEAD`, '--', filePath])
}

export async function getCompareCommits(repoPath: string, baseBranch: string): Promise<Commit[]> {
  const g = git(repoPath)
  const log = await g.log({ from: baseBranch, to: 'HEAD' })
  return log.all.map((entry) => ({
    hash: entry.hash,
    message: entry.message,
    author: entry.author_name,
    date: entry.date,
  }))
}

export async function getCommitFullDiff(repoPath: string, commitHash: string): Promise<string> {
  const g = git(repoPath)
  let parentRef = `${commitHash}~1`
  try {
    await g.raw(['rev-parse', '--verify', parentRef])
  } catch {
    parentRef = EMPTY_TREE
  }
  return g.diff([parentRef, commitHash])
}

export async function getWorkingFilesPR(repoPath: string): Promise<PRFile[]> {
  return (await getWorkingChangedFiles(repoPath)).map(toPRFile)
}

/** Everything that differs from the last commit: staged, unstaged and untracked. */
export async function getWorkingChangedFiles(repoPath: string): Promise<FileDiff[]> {
  const g = git(repoPath)
  const [tracked, untracked] = await Promise.all([
    // No HEAD before the first commit.
    diffFiles(g, ['HEAD']).catch(() => diffFiles(g, [EMPTY_TREE])),
    g.raw(['ls-files', '--others', '--exclude-standard', '-z']),
  ])
  const seen = new Set(tracked.map((f) => f.filePath))
  const added = untracked
    .split('\0')
    .filter((filePath) => filePath && !seen.has(filePath))
    .map((filePath): FileDiff => ({ filePath, status: 'added', insertions: 0, deletions: 0 }))
  return [...tracked, ...added].sort((a, b) => a.filePath.localeCompare(b.filePath))
}

// ── Per-file mutations (for context-menu actions) ─────────────────────────

export async function discardFile(repoPath: string, filePath: string): Promise<void> {
  const g = git(repoPath)
  const status = await g.status()
  const isUntracked = status.not_added.includes(filePath)
  if (isUntracked) {
    try {
      await unlink(join(repoPath, filePath))
    } catch {
      // File may not exist anymore — ignore
    }
    return
  }
  // For tracked files, restore both staged and worktree copies
  await g.raw(['restore', '--staged', '--worktree', '--', filePath])
}

export async function stageFile(repoPath: string, filePath: string): Promise<void> {
  await git(repoPath).raw(['add', '--', filePath])
}

export async function unstageFile(repoPath: string, filePath: string): Promise<void> {
  await git(repoPath).raw(['restore', '--staged', '--', filePath])
}

export async function stashFile(repoPath: string, filePath: string): Promise<void> {
  await git(repoPath).raw([
    'stash', 'push',
    '-m', `codecrucible: ad-hoc stash of ${filePath}`,
    '--', filePath,
  ])
}

/** Read a file from a git ref as base64. Returns null if the file doesn't exist at that ref. */
export async function showFileBase64(
  repoPath: string,
  ref: string,
  filePath: string
): Promise<string | null> {
  return new Promise((resolve) => {
    execFile(
      'git',
      ['show', `${ref}:${filePath}`],
      { cwd: repoPath, maxBuffer: 10 * 1024 * 1024, encoding: 'buffer' },
      (err, stdout) => {
        if (err) {
          resolve(null)
          return
        }
        const base64 = (stdout as unknown as Buffer).toString('base64')
        resolve(base64)
      }
    )
  })
}

/** Read a file from a git ref as UTF-8 text. Returns null if the file doesn't exist at that ref. */
export async function showFile(
  repoPath: string,
  ref: string,
  filePath: string
): Promise<string | null> {
  return new Promise((resolve) => {
    execFile(
      'git',
      ['show', `${ref}:${filePath}`],
      { cwd: repoPath, maxBuffer: 10 * 1024 * 1024, encoding: 'utf8' },
      (err, stdout) => {
        if (err) {
          resolve(null)
          return
        }
        resolve(stdout)
      }
    )
  })
}
