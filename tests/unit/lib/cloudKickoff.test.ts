import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CLOUD_KICKOFF_MARKER, CLOUD_KICKOFF_MESSAGE } from '../../../src/shared/cloud-session'
import {
  KICKOFF_MAX_SENDS,
  KICKOFF_PAGE_TIMEOUT_MS,
  KICKOFF_RETRY_MS,
  pageSendScript,
  runKickoff,
  sendFromPage,
  type KickoffDeps,
  type KickoffWebview,
  type PageSendResult,
  _resetKickoffs,
  useCloudKickoffBootstrap,
} from '../../../src/renderer/lib/cloudKickoff'
import { useSessionStore } from '../../../src/renderer/stores/sessionStore'
import { useToastStore } from '../../../src/renderer/stores/toastStore'
import { CLOUD_WEB_IDLE_MS, MAX_CLOUD_WEB_ENTRIES, useCloudWebPoolStore } from '../../../src/renderer/stores/cloudWebPoolStore'

/** A webview whose page is this jsdom document. */
const jsdomWebview = (): KickoffWebview => ({
  // eslint-disable-next-line no-eval
  executeJavaScript: async (code: string) => (0, eval)(code),
})

describe('pageSendScript (run in a stand-in page)', () => {
  let rect: ReturnType<typeof vi.spyOn>
  beforeEach(() => {
    // jsdom lays nothing out; every element counts as visible.
    rect = vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({ width: 100, height: 20 } as DOMRect)
  })
  afterEach(() => {
    rect.mockRestore()
    document.body.innerHTML = ''
  })

  it('types into the composer and clicks Send; reports sent once the box empties', async () => {
    document.body.innerHTML = '<form><textarea></textarea><button type="button" aria-label="Send message"></button></form>'
    const box = document.querySelector('textarea')!
    const sent: string[] = []
    document.querySelector('button')!.addEventListener('click', () => {
      sent.push(box.value)
      box.value = ''
    })
    await expect(sendFromPage(jsdomWebview(), CLOUD_KICKOFF_MESSAGE)).resolves.toBe('sent')
    expect(sent).toEqual([CLOUD_KICKOFF_MESSAGE])
  })

  it('no composer on the page (signed out, still loading)', async () => {
    document.body.innerHTML = '<p>Sign in</p>'
    await expect(sendFromPage(jsdomWebview(), 'hi')).resolves.toBe('no-composer')
  })

  it('typed but never sent: not-sent', async () => {
    vi.useFakeTimers()
    try {
      document.body.innerHTML = '<form><textarea></textarea><button type="button" aria-label="Send"></button></form>'
      const run = sendFromPage(jsdomWebview(), 'hello there')
      await vi.runAllTimersAsync()
      await expect(run).resolves.toBe('not-sent')
    } finally {
      vi.useRealTimers()
    }
  })

  it('embeds the text as a JSON literal, so quotes and backticks cannot break out', () => {
    const text = "it's `x` ${y} \")(alert(1)"
    expect(pageSendScript(text).endsWith(`})(${JSON.stringify(text)})`)).toBe(true)
  })

  it('a page that throws counts as an error', async () => {
    await expect(sendFromPage({ executeJavaScript: async () => Promise.reject(new Error('gone')) }, 'x')).resolves.toBe('error')
  })
})

describe('runKickoff', () => {
  const deps = (over: Partial<KickoffDeps>): KickoffDeps & { clock: { t: number } } => {
    const clock = { t: 0 }
    return {
      clock,
      webview: () => null,
      sendViaCli: vi.fn(async () => ({})),
      landed: vi.fn(async () => false),
      sleep: async (ms) => {
        clock.t += ms
      },
      now: () => clock.t,
      cancelled: () => false,
      ...over,
    }
  }
  const page = (...results: unknown[]): KickoffWebview => ({
    executeJavaScript: vi.fn(async () => results.shift() ?? 'no-composer'),
  })

  it('sends from the page once its composer appears; never touches the CLI', async () => {
    const wv = page('no-composer', 'no-composer', 'sent')
    const d = deps({ webview: () => wv })
    await expect(runKickoff(d)).resolves.toBe('page')
    expect(wv.executeJavaScript).toHaveBeenCalledTimes(3)
    expect(d.sendViaCli).not.toHaveBeenCalled()
  })

  it('waits for the page to load', async () => {
    let loaded = false
    const wv = page('sent')
    const d = deps({ webview: () => (loaded ? wv : null) })
    const sleep = d.sleep
    d.sleep = async (ms) => {
      await sleep(ms)
      loaded = true
    }
    await expect(runKickoff(d)).resolves.toBe('page')
  })

  it('falls back to the CLI after the timeout, with the same message', async () => {
    const d = deps({ webview: () => page() })
    await expect(runKickoff(d)).resolves.toBe('cli')
    expect(d.sendViaCli).toHaveBeenCalledWith(CLOUD_KICKOFF_MESSAGE)
    expect(d.clock.t).toBeGreaterThanOrEqual(KICKOFF_PAGE_TIMEOUT_MS)
    expect(d.clock.t).toBeLessThan(KICKOFF_PAGE_TIMEOUT_MS + KICKOFF_RETRY_MS + 1)
  })

  /** A session that shows a sent kickoff only after `lag` more looks, if it arrived at all. */
  const inbox = (lag = 0) => {
    const box = { arrived: 0, looks: 0, landed: async () => box.arrived > 0 && ++box.looks > lag }
    return box
  }
  /** A page whose send reports `result`, and whether the message really went. */
  const sender = (box: { arrived: number }, ...sends: Array<[PageSendResult, boolean]>): KickoffWebview => ({
    executeJavaScript: vi.fn(async () => {
      const [result, goes] = sends.shift() ?? ['no-composer', false]
      if (goes) box.arrived++
      if (result === 'error') throw new Error('page went away')
      return result
    }),
  })

  it.each(['not-sent', 'error'] as const)('delivered although the page said %s: done, never sent again', async (said) => {
    const box = inbox(3)
    const wv = sender(box, [said, true], ['sent', true])
    const d = deps({ webview: () => wv, landed: box.landed })
    await expect(runKickoff(d)).resolves.toBe('page')
    expect(wv.executeJavaScript).toHaveBeenCalledTimes(1)
    expect(d.sendViaCli).not.toHaveBeenCalled()
    expect(box.arrived).toBe(1)
  })

  it('never arrived: sent again after a pause, and the second send works', async () => {
    const box = inbox()
    const wv = sender(box, ['not-sent', false], ['sent', true])
    const d = deps({ webview: () => wv, landed: box.landed })
    await expect(runKickoff(d)).resolves.toBe('page')
    expect(wv.executeJavaScript).toHaveBeenCalledTimes(2)
    expect(d.clock.t).toBeGreaterThan(0)
    expect(box.arrived).toBe(1)
  })

  it('two page sends never arrived: the third goes through the CLI', async () => {
    const box = inbox()
    const wv = sender(box, ['not-sent', false], ['error', false], ['sent', true])
    const d = deps({ webview: () => wv, landed: box.landed, sendViaCli: vi.fn(async () => void box.arrived++) })
    await expect(runKickoff(d)).resolves.toBe('cli')
    expect(wv.executeJavaScript).toHaveBeenCalledTimes(2)
    expect(box.arrived).toBe(1)
  })

  it('fails once three sends never arrived', async () => {
    const wv = sender({ arrived: 0 }, ['not-sent', false], ['not-sent', false], ['not-sent', false])
    const d = deps({ webview: () => wv, sendViaCli: vi.fn(async () => Promise.reject(new Error('no claude'))) })
    await expect(runKickoff(d)).resolves.toBe('failed')
    expect(wv.executeJavaScript).toHaveBeenCalledTimes(2)
    expect(d.sendViaCli).toHaveBeenCalledTimes(1)
  })

  it('turns up during the pause before a resend: not sent again', async () => {
    const box = inbox(6)
    const wv = sender(box, ['not-sent', true], ['sent', true])
    const d = deps({ webview: () => wv, landed: box.landed })
    await expect(runKickoff(d)).resolves.toBe('page')
    expect(box.arrived).toBe(1)
  })

  it('the session cannot be read: never sent again, reported as unconfirmed', async () => {
    const wv = sender({ arrived: 0 }, ['not-sent', false], ['sent', true])
    const landed = vi.fn(async (): Promise<boolean | null> => null)
    landed.mockRejectedValueOnce(new Error('no handler'))
    const d = deps({ webview: () => wv, landed })
    await expect(runKickoff(d)).resolves.toBe('unconfirmed')
    expect(wv.executeJavaScript).toHaveBeenCalledTimes(1)
    expect(d.sendViaCli).not.toHaveBeenCalled()
  })

  it('unreadable at first, then there: done', async () => {
    const reads: Array<boolean | null> = [null, null, false, null, true]
    const wv = sender({ arrived: 0 }, ['not-sent', true])
    const d = deps({ webview: () => wv, landed: async () => reads.shift() ?? null })
    await expect(runKickoff(d)).resolves.toBe('page')
  })

  it('already there from an earlier app run: nothing is sent', async () => {
    const wv = page('sent')
    const d = deps({ webview: () => wv, landed: async () => true })
    await expect(runKickoff(d)).resolves.toBe('page')
    expect(wv.executeJavaScript).not.toHaveBeenCalled()
  })

  it('CLI fallback that failed but delivered: done, sent once', async () => {
    const box = inbox(2)
    const d = deps({
      landed: box.landed,
      sendViaCli: vi.fn(async () => {
        box.arrived++
        throw new Error('Timed out')
      }),
    })
    await expect(runKickoff(d)).resolves.toBe('cli')
    expect(d.sendViaCli).toHaveBeenCalledTimes(1)
  })

  it('CLI fallback failing every time is tried three times, then reported', async () => {
    const d = deps({ sendViaCli: vi.fn(async () => Promise.reject(new Error('no claude'))) })
    await expect(runKickoff(d)).resolves.toBe('failed')
    expect(d.sendViaCli).toHaveBeenCalledTimes(KICKOFF_MAX_SENDS)
  })

  it('cancelled while confirming: nothing more is sent', async () => {
    let gone = false
    const wv = sender({ arrived: 0 }, ['not-sent', false], ['sent', true])
    const d = deps({ webview: () => wv, cancelled: () => gone })
    const sleep = d.sleep
    d.sleep = async (ms) => {
      await sleep(ms)
      gone = true
    }
    await expect(runKickoff(d)).resolves.toBe('cancelled')
    expect(wv.executeJavaScript).toHaveBeenCalledTimes(1)
  })

  it('the marker the session is searched for opens the message', () => {
    expect(CLOUD_KICKOFF_MESSAGE.startsWith(CLOUD_KICKOFF_MARKER)).toBe(true)
  })

  it('stops when cancelled (session gone or teleported)', async () => {
    const d = deps({ cancelled: () => true })
    await expect(runKickoff(d)).resolves.toBe('cancelled')
    expect(d.sendViaCli).not.toHaveBeenCalled()
  })
})

describe('cloudWebPoolStore preload / pin', () => {
  beforeEach(() => useCloudWebPoolStore.setState({ entries: {}, claims: {}, webviews: {}, pinned: {} }))

  it('creates a hidden page that eviction keeps until unpinned', () => {
    const { preload, evict, unpin } = useCloudWebPoolStore.getState()
    preload('kick', 'https://claude.ai/code/session_kick')
    for (let i = 0; i <= MAX_CLOUD_WEB_ENTRIES; i++) useCloudWebPoolStore.getState().preload(`s${i}`, `https://claude.ai/code/session_${i}`)
    for (let i = 0; i <= MAX_CLOUD_WEB_ENTRIES; i++) useCloudWebPoolStore.getState().unpin(`s${i}`)
    expect(useCloudWebPoolStore.getState().entries.kick.load).toEqual({ kind: 'loading' })
    // cap + 2 pages: the two oldest unpinned go, the older pinned one stays.
    evict(new Set())
    const left = useCloudWebPoolStore.getState().entries
    expect(Object.keys(left)).toHaveLength(MAX_CLOUD_WEB_ENTRIES)
    expect(left.kick).toBeDefined()
    expect(left.s0).toBeUndefined()
    unpin('kick')
    useCloudWebPoolStore.getState().preload('s9', 'https://claude.ai/code/session_9')
    evict(new Set(['s9']))
    expect(useCloudWebPoolStore.getState().entries.kick).toBeUndefined()
  })

  it('preloading the same url again keeps the live page', () => {
    const { preload } = useCloudWebPoolStore.getState()
    preload('a', 'https://claude.ai/code/session_a')
    const first = useCloudWebPoolStore.getState().entries.a
    preload('a', 'https://claude.ai/code/session_a')
    expect(useCloudWebPoolStore.getState().entries.a).toBe(first)
  })

  it('unloads pages hidden for longer than the idle limit, but not pinned or shown ones', () => {
    const { preload, unpin } = useCloudWebPoolStore.getState()
    preload('old', 'https://claude.ai/code/session_old')
    preload('pinned', 'https://claude.ai/code/session_pinned')
    preload('shown', 'https://claude.ai/code/session_shown')
    unpin('old')
    unpin('shown')
    useCloudWebPoolStore.getState().evict(new Set(['shown']), Date.now() + CLOUD_WEB_IDLE_MS + 1_000)
    const left = useCloudWebPoolStore.getState().entries
    expect(left.old).toBeUndefined()
    expect(left.pinned).toBeDefined()
    expect(left.shown).toBeDefined()
  })

  it('keeps a page hidden for less than the idle limit (under the cap)', () => {
    useCloudWebPoolStore.getState().preload('recent', 'https://claude.ai/code/session_recent')
    useCloudWebPoolStore.getState().unpin('recent')
    useCloudWebPoolStore.getState().evict(new Set(), Date.now() + CLOUD_WEB_IDLE_MS - 60_000)
    expect(useCloudWebPoolStore.getState().entries.recent).toBeDefined()
  })

  it('never evicts a page whose placeholder claims it as visible', () => {
    const { preload, unpin, claim } = useCloudWebPoolStore.getState()
    for (let i = 0; i <= MAX_CLOUD_WEB_ENTRIES; i++) {
      preload(`s${i}`, `https://claude.ai/code/session_${i}`)
      unpin(`s${i}`)
    }
    // The oldest page's tab is active, though its placeholder is not rendered right now.
    claim('s0', 'https://claude.ai/code/session_0', document.createElement('div'), true)
    useCloudWebPoolStore.getState().evict(new Set(), Date.now() + CLOUD_WEB_IDLE_MS * 2)
    expect(Object.keys(useCloudWebPoolStore.getState().entries)).toEqual(['s0'])
  })
})

describe('useCloudKickoffBootstrap', () => {
  const pending = {
    id: 'k1',
    name: 'k1',
    branchName: 'session/k1',
    worktreePath: '/wt/k1',
    projectId: 'p1',
    createdAt: '2026-10-21T00:00:00Z',
    location: 'cloud' as const,
    cloud: { sessionId: 'session_k1', url: 'https://claude.ai/code/session_k1', kickoffPending: true },
  }

  beforeEach(() => {
    vi.useFakeTimers()
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 Electron/38.0.0')
    _resetKickoffs()
    useCloudWebPoolStore.setState({ entries: {}, claims: {}, webviews: {}, pinned: {} })
    useSessionStore.setState({ sessions: [pending], currentProjectId: 'p1' } as any)
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('pins the page while the kickoff runs and unpins it when it stops, so it can be evicted', async () => {
    renderHook(() => useCloudKickoffBootstrap())
    expect(useCloudWebPoolStore.getState().pinned.k1).toBe(true)
    // The session is deleted: the kickoff is cancelled on its next attempt.
    act(() => useSessionStore.setState({ sessions: [] } as any))
    await vi.advanceTimersByTimeAsync(KICKOFF_RETRY_MS + 10)
    expect(useCloudWebPoolStore.getState().pinned.k1).toBeUndefined()
  })

  describe('what the user is told', () => {
    const run = async (kickoffLanded: () => Promise<boolean | null>) => {
      const send = vi.fn(async () => Promise.reject(new Error('no claude')))
      const patchSession = vi.fn(async () => {})
      ;(window as any).api = { ...(window as any).api, cloudSession: { kickoffLanded, send } }
      const addToast = vi.fn()
      useToastStore.setState({ addToast } as any)
      useSessionStore.setState({ patchSession } as any)
      renderHook(() => useCloudKickoffBootstrap())
      const executeJavaScript = vi.fn(async () => 'not-sent')
      act(() =>
        useCloudWebPoolStore.setState((st) => ({
          entries: { ...st.entries, k1: { ...st.entries.k1, load: { kind: 'ready' } } },
          webviews: { k1: { executeJavaScript } },
        }) as any)
      )
      await vi.advanceTimersByTimeAsync(180_000)
      expect(patchSession).toHaveBeenCalledTimes(1)
      return { executeJavaScript, send, toasts: addToast.mock.calls }
    }

    it('nothing, when the message arrived despite the page', async () => {
      let looks = 0
      const { executeJavaScript, send, toasts } = await run(async () => ++looks > 3)
      expect(executeJavaScript).toHaveBeenCalledTimes(1)
      expect(send).not.toHaveBeenCalled()
      expect(toasts).toEqual([])
    })

    it('one error, once every attempt is used up', async () => {
      const { executeJavaScript, send, toasts } = await run(async () => false)
      expect(executeJavaScript.mock.calls.length + send.mock.calls.length).toBe(KICKOFF_MAX_SENDS)
      expect(toasts).toHaveLength(1)
      expect(toasts[0]).toEqual(['error', expect.stringContaining("Couldn't start cloud session")])
    })
  })
})
