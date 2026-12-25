import { create } from 'zustand'

/**
 * The voice call in a cloud session's claude.ai page, as last read from the
 * page (lib/cloudVoice polls the session on screen). Runtime only.
 */
export interface VoiceCallState {
  /** claude.ai's voice mode is on in the page. */
  inCall: boolean
  /** The page's own microphone switch; null when not in a call or unreadable. */
  micOn: boolean | null
  /** The line voice mode shows ("Listening…", "Speaking…"), if any. */
  status: string | null
  /** A notice under the composer (e.g. the page thinks the microphone is muted), if any. */
  hint: string | null
  /** The voice turns the page has heard and said since it loaded, oldest first. */
  turns: VoiceTurn[]
  /** What you are saying right now, as transcribed so far. */
  heard: string | null
  /** The reply being spoken right now, so far. */
  saying: string | null
}

/** One spoken turn, as claude.ai's voice mode transcribed or said it. */
export interface VoiceTurn {
  id: string
  role: 'user' | 'assistant'
  text: string
  at: string
}

interface CloudVoiceState {
  calls: Record<string, VoiceCallState>
  setCall: (sessionId: string, call: VoiceCallState | null) => void
}

const same = (a: VoiceCallState | undefined, b: VoiceCallState): boolean =>
  !!a &&
  a.inCall === b.inCall &&
  a.micOn === b.micOn &&
  a.status === b.status &&
  a.hint === b.hint &&
  a.heard === b.heard &&
  a.saying === b.saying &&
  a.turns.length === b.turns.length &&
  a.turns[a.turns.length - 1]?.id === b.turns[b.turns.length - 1]?.id

/** Every turn of both lists, once each, oldest first. Returns `fresh` itself when it already holds them all. */
export function mergeTurns(held: readonly VoiceTurn[], fresh: VoiceTurn[]): VoiceTurn[] {
  const ids = new Set(fresh.map((t) => t.id))
  const missing = held.filter((t) => !ids.has(t.id))
  if (missing.length === 0) return fresh
  return [...missing, ...fresh].sort((a, b) => Date.parse(a.at) - Date.parse(b.at))
}

export const useCloudVoiceStore = create<CloudVoiceState>((set) => ({
  calls: {},
  setCall: (sessionId, call) =>
    set((s) => {
      if (!call) {
        if (!(sessionId in s.calls)) return s
        const { [sessionId]: _, ...rest } = s.calls
        return { calls: rest }
      }
      const prev = s.calls[sessionId]
      // Turns are kept for the app run: a reload or a new call starts the page's list afresh.
      const merged = prev ? mergeTurns(prev.turns, call.turns) : call.turns
      const next = merged === call.turns ? call : { ...call, turns: merged }
      return same(prev, next) ? s : { calls: { ...s.calls, [sessionId]: next } }
    }),
}))
