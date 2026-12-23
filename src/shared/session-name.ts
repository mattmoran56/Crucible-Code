/** Longest auto-generated session name, in characters. */
export const MAX_AUTO_SESSION_NAME = 40

/**
 * Turn a model's suggested session name into a human-readable one: lowercase
 * words joined by spaces with the first letter capitalised (`Fix login
 * redirect`), at most five words and MAX_AUTO_SESSION_NAME characters. Hyphens
 * and other punctuation become word breaks. Null when nothing usable is left.
 */
export function toSessionName(raw: string): string | null {
  const firstLine = raw.trim().split('\n')[0] ?? ''
  const words = firstLine
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .slice(0, 5)
  let name = ''
  for (const word of words) {
    const next = name ? `${name} ${word}` : word
    if (next.length > MAX_AUTO_SESSION_NAME) break
    name = next
  }
  return name ? name[0].toUpperCase() + name.slice(1) : null
}

/** A message that runs a slash command: the command (with its slash) and what follows it. */
export interface SlashCommandMessage {
  command: string
  args: string
}

/**
 * Split `/babysit-pr 178` into its command and arguments. Null for any other
 * message, including one that starts with a file path (`/etc/hosts is wrong`).
 */
export function parseSlashCommand(message: string): SlashCommandMessage | null {
  const match = /^(\/[\w:.-]+)(?:\s+([\s\S]*))?$/.exec(message.trim())
  return match ? { command: match[1], args: match[2] ?? '' } : null
}

/** Claude Code commands that manage the session: their arguments are settings, not a task. */
const SESSION_COMMANDS = new Set([
  '/add-dir',
  '/btw',
  '/clear',
  '/color',
  '/compact',
  '/config',
  '/continue',
  '/effort',
  '/export',
  '/fast',
  '/login',
  '/mcp',
  '/model',
  '/output-style',
  '/permissions',
  '/plugin',
  '/rename',
  '/resume',
  '/theme',
])

/**
 * Whether a message says what the session is about, so it can be named from
 * it: any plain message, or a slash command with a task in its arguments
 * (`/human-workflow add dark mode`). A bare command (`/init`) or one that only
 * changes the session (`/model haiku`) says nothing about the task.
 */
export function namesTask(message: string): boolean {
  const text = message.trim()
  if (!text || text === '/') return false
  const slash = parseSlashCommand(text)
  return !slash || (!!slash.args && !SESSION_COMMANDS.has(slash.command.toLowerCase()))
}

/** `name`, or `name 2`, `name 3`… — the first one no other session uses. */
export function uniqueSessionName(name: string, taken: Iterable<string>): string {
  const used = new Set(taken)
  if (!used.has(name)) return name
  let n = 2
  while (used.has(`${name} ${n}`)) n++
  return `${name} ${n}`
}
