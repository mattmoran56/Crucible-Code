/**
 * The real CloudTransport: requests go out on the `persist:claude-web`
 * partition, so they carry the claude.ai page's own sign-in and Cloudflare
 * clearance cookies and its Chrome user agent. Pinned to https://claude.ai.
 * Cookies and headers are never logged.
 */
import { session as electronSession } from 'electron'
import { CLAUDE_WEB_PARTITION } from '../../../shared/cloud-session'
import { configureClaudeWebPartition } from '../claude-web.service'
import { CLAUDE_AI_ORIGIN, requestHeaders, type CloudRequest, type CloudResponse, type CloudTransport } from './cloud-api'

/** Longest a request may take before it counts as a network failure. */
const REQUEST_TIMEOUT_MS = 30_000
/** Cookie changes come in bursts (a sign-in sets several): report once they settle. */
const COOKIE_SETTLE_MS = 1_000

const isClaudeCookie = (domain: string | undefined): boolean => {
  const d = (domain ?? '').replace(/^\./, '').toLowerCase()
  return d === 'claude.ai' || d.endsWith('.claude.ai')
}

export function partitionTransport(): CloudTransport {
  configureClaudeWebPartition()
  const ses = electronSession.fromPartition(CLAUDE_WEB_PARTITION)
  return {
    async request(req: CloudRequest): Promise<CloudResponse> {
      if (!req.path.startsWith('/v1/')) throw new Error('Refusing a request outside the claude.ai API')
      const url = new URL(req.path, CLAUDE_AI_ORIGIN)
      if (url.origin !== CLAUDE_AI_ORIGIN) throw new Error('Refusing a request outside claude.ai')
      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)
      try {
        const res = await ses.fetch(url.toString(), {
          method: req.method,
          headers: requestHeaders(req),
          body: req.method === 'POST' ? JSON.stringify(req.body ?? {}) : undefined,
          credentials: 'include',
          // A redirect from an API endpoint means a sign-in page, not data.
          redirect: 'manual',
          signal: controller.signal,
        })
        const headers: Record<string, string> = {}
        res.headers.forEach((value, key) => {
          headers[key.toLowerCase()] = value
        })
        // A manual redirect comes back opaque (status 0): report it as the redirect it is.
        if (res.status === 0) return { status: 302, headers, text: '' }
        return { status: res.status, headers, text: await res.text() }
      } finally {
        clearTimeout(timer)
      }
    },
    onCredentialsChanged(cb: () => void): () => void {
      let timer: ReturnType<typeof setTimeout> | null = null
      const listener = (_event: unknown, cookie: { domain?: string }): void => {
        if (!isClaudeCookie(cookie?.domain)) return
        if (timer) clearTimeout(timer)
        timer = setTimeout(() => {
          timer = null
          cb()
        }, COOKIE_SETTLE_MS)
      }
      ses.cookies.on('changed', listener as never)
      return () => {
        if (timer) clearTimeout(timer)
        ses.cookies.off('changed', listener as never)
      }
    },
  }
}
