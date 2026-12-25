import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  START_VOICE_SCRIPT,
  STOP_VOICE_SCRIPT,
  VOICE_START_MAX_TRIES,
  VOICE_START_RETRY_MS,
  isVoiceLive,
  setSessionVoice,
  startVoice,
  useCloudVoiceBootstrap,
  voiceLiveScript,
  wantsVoice,
} from '../../../src/renderer/lib/cloudVoice'
import { defaultCloudView } from '../../../src/renderer/lib/cloudView'
import { CLOUD_WEB_IDLE_MS, MAX_CLOUD_WEB_ENTRIES, useCloudWebPoolStore } from '../../../src/renderer/stores/cloudWebPoolStore'
import { useSessionStore } from '../../../src/renderer/stores/sessionStore'
import type { Session } from '../../../src/shared/types'

// eslint-disable-next-line no-eval
const runInPage = (code: string): unknown => (0, eval)(code)

/** A stand-in for Chromium's MediaStreamTrack: `enabled` is a prototype accessor. */
class FakeTrack extends EventTarget {
  #enabled = true
  kind: string
  readyState = 'live'
  constructor(kind = 'audio') {
    super()
    this.kind = kind
  }
  get enabled() {
    return this.#enabled
  }
  set enabled(v: boolean) {
    this.#enabled = v
  }
  /** What the "hardware" sees, under any per-instance override. */
  get real() {
    return Object.getOwnPropertyDescriptor(FakeTrack.prototype, 'enabled')!.get!.call(this) as boolean
  }
  clone() {
    const t = new FakeTrack(this.kind)
    t.enabled = this.real
    return t
  }
}

describe('VOICE_SHIM (run in a stand-in page)', () => {
  let tracks: FakeTrack[]
  beforeEach(() => {
    delete (window as any).__crucibleVoice
    tracks = []
    ;(window as any).MediaStreamTrack = FakeTrack
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: vi.fn(async () => {
          const t = new FakeTrack('audio')
          tracks.push(t)
          return { getAudioTracks: () => [t] }
        }),
      },
    })
  })
  afterEach(() => {
    delete (window as any).MediaStreamTrack
    delete (window as any).__crucibleVoice
  })

  it('hands out a deaf microphone while the page is not live, and a working one once it is', async () => {
    expect(runInPage(voiceLiveScript(false))).toBe(0)
    const stream: any = await navigator.mediaDevices.getUserMedia({ audio: true })
    const [t] = stream.getAudioTracks()
    expect(t.real).toBe(false)
    // The page still thinks its microphone is on (its mute button reads right).
    expect(t.enabled).toBe(true)
    expect(runInPage(voiceLiveScript(true))).toBe(1)
    expect(t.real).toBe(true)
    runInPage(voiceLiveScript(false))
    expect(t.real).toBe(false)
  })

  it("keeps the page's own mute: coming back live never turns on a microphone it muted", async () => {
    runInPage(voiceLiveScript(true))
    const stream: any = await navigator.mediaDevices.getUserMedia({ audio: true })
    const [t] = stream.getAudioTracks()
    t.enabled = false
    expect(t.real).toBe(false)
    runInPage(voiceLiveScript(false))
    // Muted by the page while away: still muted on return.
    t.enabled = false
    runInPage(voiceLiveScript(true))
    expect(t.real).toBe(false)
    t.enabled = true
    expect(t.real).toBe(true)
  })

  it('a page that unmutes itself while not live still gets no sound through', async () => {
    runInPage(voiceLiveScript(false))
    const stream: any = await navigator.mediaDevices.getUserMedia({ audio: true })
    const [t] = stream.getAudioTracks()
    t.enabled = true
    expect(t.real).toBe(false)
    // Clones (for a level meter, say) follow the same rule.
    const c = t.clone()
    expect(c.real).toBe(false)
    runInPage(voiceLiveScript(true))
    expect(c.real).toBe(true)
  })

  it('installs once per document', () => {
    runInPage(voiceLiveScript(true))
    const gum = navigator.mediaDevices.getUserMedia
    runInPage(voiceLiveScript(true))
    expect(navigator.mediaDevices.getUserMedia).toBe(gum)
  })
})

describe('START_VOICE_SCRIPT / STOP_VOICE_SCRIPT (run in a stand-in page)', () => {
  afterEach(() => {
    document.body.innerHTML = ''
  })

  it('presses Talk to Claude, or reports voice mode already on', () => {
    expect(runInPage(START_VOICE_SCRIPT)).toBe('no-button')
    document.body.innerHTML = '<form><button aria-label="Dictate"></button><button aria-label="Talk to Claude"></button></form>'
    const click = vi.fn()
    document.querySelector('[aria-label="Talk to Claude"]')!.addEventListener('click', click)
    expect(runInPage(START_VOICE_SCRIPT)).toBe('started')
    expect(click).toHaveBeenCalledTimes(1)
    document.body.innerHTML = '<form><div role="group" aria-label="Voice mode"><button aria-label="Turn off microphone"></button></div></form>'
    expect(runInPage(START_VOICE_SCRIPT)).toBe('active')
  })

  it('waits for a disabled button', () => {
    document.body.innerHTML = '<button aria-label="Talk to Claude" disabled></button>'
    expect(runInPage(START_VOICE_SCRIPT)).toBe('disabled')
  })

  it("ends voice mode with the end button beside the voice controls, never the microphone's", () => {
    expect(runInPage(STOP_VOICE_SCRIPT)).toBe('off')
    document.body.innerHTML = `
      <button>Cancel</button>
      <form><div class="composer"><div class="row">
        <div role="group" aria-label="Voice mode"><button aria-label="Turn off microphone"></button></div>
        <button id="end">Cancel</button>
      </div></div></form>`
    const end = vi.fn()
    document.getElementById('end')!.addEventListener('click', end)
    expect(runInPage(STOP_VOICE_SCRIPT)).toBe('stopped')
    expect(end).toHaveBeenCalledTimes(1)
  })

  it('in a session: presses End call inside the voice controls, not the microphone', () => {
    document.body.innerHTML = `<form><div role="group" aria-label="Voice mode">
      <button aria-label="Turn off microphone" id="mic"></button><button id="end">End call</button>
    </div></form>`
    const mic = vi.fn()
    const end = vi.fn()
    document.getElementById('mic')!.addEventListener('click', mic)
    document.getElementById('end')!.addEventListener('click', end)
    expect(runInPage(STOP_VOICE_SCRIPT)).toBe('stopped')
    expect(end).toHaveBeenCalledTimes(1)
    expect(mic).not.toHaveBeenCalled()
  })
})

describe('STOP_VOICE_SCRIPT never presses the wrong button', () => {
  afterEach(() => {
    document.body.innerHTML = ''
  })

  it("leaves the composer's Stop (the turn) alone, and says when there's no end button", () => {
    document.body.innerHTML = `<form><div class="composer">
      <button id="stop" aria-label="Stop response"></button>
      <div class="row"><div role="group" aria-label="Voice mode"><button aria-label="Turn off microphone"></button></div></div>
    </div></form>`
    const stop = vi.fn()
    document.getElementById('stop')!.addEventListener('click', stop)
    expect(runInPage(STOP_VOICE_SCRIPT)).toBe('no-button')
    expect(stop).not.toHaveBeenCalled()
  })
})

describe('startVoice', () => {
  it('tries until the page offers the button, then stops', async () => {
    const results = ['no-button', 'disabled', 'started']
    const run = vi.fn(async () => results.shift())
    const sleep = vi.fn(async () => {})
    await expect(startVoice({ run, sleep, cancelled: () => false })).resolves.toBe('on')
    expect(run).toHaveBeenCalledTimes(3)
    expect(sleep).toHaveBeenCalledWith(VOICE_START_RETRY_MS)
  })

  it('gives up after its tries, and stops at once when cancelled', async () => {
    const run = vi.fn(async () => 'no-button')
    await expect(startVoice({ run, sleep: async () => {}, cancelled: () => false })).resolves.toBe('gave-up')
    expect(run).toHaveBeenCalledTimes(VOICE_START_MAX_TRIES)
    await expect(startVoice({ run, sleep: async () => {}, cancelled: () => true })).resolves.toBe('cancelled')
  })

  it('a page that throws counts as not ready', async () => {
    const run = vi.fn().mockRejectedValueOnce(new Error('navigating')).mockResolvedValueOnce('active')
    await expect(startVoice({ run, sleep: async () => {}, cancelled: () => false })).resolves.toBe('on')
  })
})

const session = (extra: Partial<Session> = {}): Session =>
  ({
    id: 'v1',
    name: 'Voice',
    branchName: 'feat/v',
    worktreePath: '/wt/v1',
    projectId: 'p1',
    createdAt: '2026-12-25T00:00:00Z',
    location: 'cloud',
    cloud: { sessionId: 'session_v1', url: 'https://claude.ai/code/session_v1' },
    cloudVoice: true,
    ...extra,
  }) as Session

describe('rules', () => {
  it('only the active session is live', () => {
    expect(isVoiceLive('a', 'a')).toBe(true)
    expect(isVoiceLive('a', 'b')).toBe(false)
    expect(isVoiceLive('a', null)).toBe(false)
  })

  it('wants voice once a voice session is created and kicked off, and not after a teleport', () => {
    expect(wantsVoice(session())).toBe(true)
    expect(wantsVoice(session({ cloudVoice: undefined }))).toBe(false)
    expect(wantsVoice(session({ cloud: undefined }))).toBe(false)
    expect(wantsVoice(session({ cloud: { sessionId: 's', url: 'u', kickoffPending: true } }))).toBe(false)
    expect(wantsVoice(session({ cloud: { sessionId: 's', url: 'u', teleportedAt: '2026-12-25T00:00:00Z' } }))).toBe(false)
    expect(wantsVoice(session({ location: 'local' }))).toBe(false)
    expect(wantsVoice(undefined)).toBe(false)
  })

  it('a voice session opens on the page unless its toggle says otherwise', () => {
    expect(defaultCloudView('native', true)).toBe('web')
    expect(defaultCloudView('native', false)).toBe('native')
    expect(defaultCloudView('web', undefined)).toBe('web')
  })
})

describe('cloudWebPoolStore keepAlive', () => {
  beforeEach(() => useCloudWebPoolStore.setState({ entries: {}, claims: {}, webviews: {}, pinned: {}, keepAlive: {} }))

  it("keeps a voice session's page past the cap and the idle limit until unkept", () => {
    const pool = useCloudWebPoolStore.getState()
    pool.keep('voice', 'https://claude.ai/code/session_voice')
    for (let i = 0; i <= MAX_CLOUD_WEB_ENTRIES; i++) {
      useCloudWebPoolStore.getState().preload(`s${i}`, `https://claude.ai/code/session_${i}`)
      useCloudWebPoolStore.getState().unpin(`s${i}`)
    }
    useCloudWebPoolStore.getState().evict(new Set(), Date.now() + CLOUD_WEB_IDLE_MS + 1_000)
    expect(Object.keys(useCloudWebPoolStore.getState().entries)).toEqual(['voice'])
    useCloudWebPoolStore.getState().unkeep('voice')
    useCloudWebPoolStore.getState().evict(new Set(), Date.now() + CLOUD_WEB_IDLE_MS + 1_000)
    expect(useCloudWebPoolStore.getState().entries.voice).toBeUndefined()
  })

  it('keeping an existing page leaves it loaded; remove forgets the keep', () => {
    const pool = useCloudWebPoolStore.getState()
    pool.preload('a', 'https://claude.ai/code/session_a')
    const first = useCloudWebPoolStore.getState().entries.a
    useCloudWebPoolStore.getState().keep('a', 'https://claude.ai/code/session_a')
    expect(useCloudWebPoolStore.getState().entries.a).toBe(first)
    useCloudWebPoolStore.getState().remove('a')
    expect(useCloudWebPoolStore.getState().keepAlive.a).toBeUndefined()
  })
})

/** A fake <webview>: records what it was told and fires dom-ready on demand. */
const fakeWebview = (result: unknown = 'started') => {
  const el = document.createElement('div') as any
  el.setAudioMuted = vi.fn()
  el.executeJavaScript = vi.fn(async (code: string) => (code.includes('Talk to Claude') ? result : 0))
  return el as HTMLElement & { setAudioMuted: ReturnType<typeof vi.fn>; executeJavaScript: ReturnType<typeof vi.fn> }
}
const ready = (id: string) => ({ sessionId: id, url: `https://claude.ai/code/session_${id}`, lastUsed: 1, attempt: 0, load: { kind: 'ready' as const } })
const liveCalls = (el: ReturnType<typeof fakeWebview>) =>
  el.executeJavaScript.mock.calls.map((c) => c[0] as string).filter((c) => c.includes('setLive'))

describe('useCloudVoiceBootstrap', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 Electron/38.0.0')
    useCloudWebPoolStore.setState({ entries: {}, claims: {}, webviews: {}, pinned: {}, keepAlive: {} })
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('mutes and deafens every page but the active session, and swaps as you move', async () => {
    const a = fakeWebview()
    const b = fakeWebview()
    useSessionStore.setState({
      sessions: [session({ id: 'a', cloudVoice: undefined }), session({ id: 'b', cloudVoice: undefined })],
      activeSessionId: 'a',
    } as any)
    useCloudWebPoolStore.setState({ entries: { a: ready('a'), b: ready('b') }, webviews: { a, b } } as any)
    renderHook(() => useCloudVoiceBootstrap())
    expect(a.setAudioMuted).toHaveBeenLastCalledWith(false)
    expect(b.setAudioMuted).toHaveBeenLastCalledWith(true)
    expect(liveCalls(a).at(-1)).toContain('setLive(true)')
    expect(liveCalls(b).at(-1)).toContain('setLive(false)')

    act(() => useSessionStore.setState({ activeSessionId: 'b' } as any))
    expect(a.setAudioMuted).toHaveBeenLastCalledWith(true)
    expect(b.setAudioMuted).toHaveBeenLastCalledWith(false)
    expect(liveCalls(a).at(-1)).toContain('setLive(false)')
    expect(liveCalls(b).at(-1)).toContain('setLive(true)')
    // Non-voice sessions are never put into voice mode.
    expect(a.executeJavaScript.mock.calls.some((c) => String(c[0]).includes('Talk to Claude'))).toBe(false)
  })

  it('re-applies after the page reloads (dom-ready)', () => {
    const a = fakeWebview()
    useSessionStore.setState({ sessions: [session({ id: 'a', cloudVoice: undefined })], activeSessionId: 'x' } as any)
    useCloudWebPoolStore.setState({ entries: { a: ready('a') }, webviews: { a } } as any)
    renderHook(() => useCloudVoiceBootstrap())
    const before = liveCalls(a).length
    act(() => {
      a.dispatchEvent(new Event('dom-ready'))
    })
    expect(liveCalls(a).length).toBe(before + 1)
    expect(a.setAudioMuted).toHaveBeenLastCalledWith(true)
  })

  it("starts voice mode in a voice session's page once you are in it, once per page load, and keeps it alive", async () => {
    const v = fakeWebview('started')
    const v1 = session({ id: 'v', cloud: { sessionId: 'session_v', url: 'https://claude.ai/code/session_v' } })
    useSessionStore.setState({ sessions: [v1, session({ id: 'o', cloudVoice: undefined })], activeSessionId: 'o' } as any)
    useCloudWebPoolStore.setState({ entries: { v: ready('v') }, webviews: { v } } as any)
    renderHook(() => useCloudVoiceBootstrap())
    const starts = () => v.executeJavaScript.mock.calls.filter((c) => String(c[0]).includes('Talk to Claude'))
    expect(starts()).toHaveLength(0)
    expect(useCloudWebPoolStore.getState().keepAlive.v).toBeUndefined()

    act(() => useSessionStore.setState({ activeSessionId: 'v' } as any))
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10)
    })
    expect(starts()).toHaveLength(1)
    // With a user gesture, so the page may play and open the microphone.
    expect(starts()[0][1]).toBe(true)
    expect(useCloudWebPoolStore.getState().keepAlive.v).toBe(true)

    // Away and back: not pressed again (you may have ended the call yourself).
    act(() => useSessionStore.setState({ activeSessionId: 'o' } as any))
    act(() => useSessionStore.setState({ activeSessionId: 'v' } as any))
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10)
    })
    expect(starts()).toHaveLength(1)
    // Still kept while you were away.
    expect(useCloudWebPoolStore.getState().keepAlive.v).toBe(true)

    // A reload starts it again.
    act(() => {
      v.dispatchEvent(new Event('dom-ready'))
    })
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10)
    })
    expect(starts()).toHaveLength(2)

    // Voice turned off: no longer kept alive.
    act(() => useSessionStore.setState({ sessions: [{ ...v1, cloudVoice: undefined }] } as any))
    expect(useCloudWebPoolStore.getState().keepAlive.v).toBeUndefined()

    // And back on (the toolbar switch): voice mode starts again.
    act(() => useSessionStore.setState({ sessions: [v1] } as any))
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10)
    })
    expect(starts()).toHaveLength(3)
  })

  it('waits for the kickoff before starting voice mode', async () => {
    const v = fakeWebview('started')
    useSessionStore.setState({
      sessions: [session({ id: 'v', cloud: { sessionId: 's', url: 'https://claude.ai/code/s', kickoffPending: true } })],
      activeSessionId: 'v',
    } as any)
    useCloudWebPoolStore.setState({ entries: { v: ready('v') }, webviews: { v } } as any)
    renderHook(() => useCloudVoiceBootstrap())
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10)
    })
    expect(v.executeJavaScript.mock.calls.some((c) => String(c[0]).includes('Talk to Claude'))).toBe(false)
  })
})

describe('useCloudVoiceBootstrap edge cases', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 Electron/38.0.0')
    useCloudWebPoolStore.setState({ entries: {}, claims: {}, webviews: {}, pinned: {}, keepAlive: {} })
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('mutes a page you leave even when its last load failed', () => {
    const a = fakeWebview()
    useSessionStore.setState({ sessions: [session({ id: 'a', cloudVoice: undefined })], activeSessionId: 'a' } as any)
    useCloudWebPoolStore.setState({ entries: { a: ready('a') }, webviews: { a } } as any)
    renderHook(() => useCloudVoiceBootstrap())
    expect(a.setAudioMuted).toHaveBeenLastCalledWith(false)
    act(() =>
      useCloudWebPoolStore.setState((st) => ({ entries: { a: { ...st.entries.a, load: { kind: 'failed', reason: 'x' } } } }) as any),
    )
    act(() => useSessionStore.setState({ activeSessionId: 'b' } as any))
    expect(a.setAudioMuted).toHaveBeenLastCalledWith(true)
    expect(liveCalls(a).at(-1)).toContain('setLive(false)')
  })

  it('a reload during a voice start stops the old start loop, so Talk to Claude is pressed once per load', async () => {
    const url = 'https://claude.ai/code/session_v'
    const v = fakeWebview('no-button')
    useSessionStore.setState({ sessions: [session({ id: 'v', cloud: { sessionId: 'session_v', url } })], activeSessionId: 'v' } as any)
    useCloudWebPoolStore.setState({ entries: { v: ready('v') }, webviews: { v } } as any)
    renderHook(() => useCloudVoiceBootstrap())
    const starts = () => v.executeJavaScript.mock.calls.filter((c) => String(c[0]).includes('Talk to Claude')).length
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10)
    })
    expect(starts()).toBe(1)
    act(() => {
      v.dispatchEvent(new Event('dom-ready'))
    })
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10)
    })
    expect(starts()).toBe(2)
    // One retry tick: only the new loop looks again.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(VOICE_START_RETRY_MS)
    })
    expect(starts()).toBe(3)
  })

  it("keeps another project's voice page alive: a session missing from the list isn't voice off", () => {
    useCloudWebPoolStore.setState({ keepAlive: { other: true } } as any)
    useSessionStore.setState({ sessions: [session({ id: 'a', cloudVoice: undefined })], activeSessionId: 'a' } as any)
    renderHook(() => useCloudVoiceBootstrap())
    expect(useCloudWebPoolStore.getState().keepAlive.other).toBe(true)
  })
})

describe('setSessionVoice', () => {
  it('saves the flag, and ends voice mode in the page when turned off', async () => {
    const patchSession = vi.fn(async () => {})
    const v = fakeWebview()
    useSessionStore.setState({ patchSession } as any)
    useCloudWebPoolStore.setState({ entries: { v1: ready('v1') }, webviews: { v1: v } } as any)
    await setSessionVoice(session({ cloudVoice: undefined }), true)
    expect(patchSession).toHaveBeenLastCalledWith('p1', 'v1', { cloudVoice: true })
    expect(v.executeJavaScript).not.toHaveBeenCalled()
    await setSessionVoice(session(), false)
    expect(patchSession).toHaveBeenLastCalledWith('p1', 'v1', { cloudVoice: undefined })
    expect(String(v.executeJavaScript.mock.calls[0][0])).toContain('Voice mode')
  })
})
