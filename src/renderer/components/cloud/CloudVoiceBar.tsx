// A voice session's call, mirrored above its native view. claude.ai's voice
// mode runs in the session's claude.ai page, kept loaded out of sight
// (lib/cloudVoice), so its state and controls are shown here.

import React from 'react'
import { cn } from '../../lib/cn'
import type { VoiceCallState } from '../../stores/cloudVoiceStore'
import { Button } from '../ui'
import { MicIcon, MicOffIcon, VoiceIcon } from '../ui/icons'

export interface CloudVoiceBarProps {
  /** The call as last read from the page; null until it has been read. */
  call: VoiceCallState | null
  onStart: () => void
  onEnd: () => void
  onToggleMic: () => void
}

export function CloudVoiceBar({ call, onStart, onEnd, onToggleMic }: CloudVoiceBarProps) {
  const inCall = !!call?.inCall
  const muted = call?.micOn === false
  const status = !call ? 'Connecting to voice…' : inCall ? (muted ? 'Microphone off' : call.status ?? 'In call') : 'Not in a call'
  const live = inCall ? (call?.heard ? `You: ${call.heard}` : call?.saying ? `Claude: ${call.saying}` : null) : null
  return (
    <div
      role="status"
      aria-label="Voice call"
      className="flex h-9 shrink-0 items-center gap-2 border-b border-border bg-bg-secondary pl-3 pr-2 text-xs"
      data-testid="cloud-voice-bar"
      data-in-call={inCall ? 'true' : 'false'}
    >
      <VoiceIcon size={14} className={cn(inCall && !muted ? 'animate-pulse text-accent' : 'text-text-muted')} />
      <span className="font-medium text-text">Voice</span>
      <span className={cn('shrink-0', muted ? 'text-warning' : 'text-text-muted')} data-testid="cloud-voice-status">
        {status}
      </span>
      {live ? (
        <span className="min-w-0 truncate text-text" data-testid="cloud-voice-live" title={live}>
          {live}
        </span>
      ) : null}
      {inCall && call?.hint ? (
        <span className="min-w-0 truncate text-warning" title={call.hint}>
          {call.hint}
        </span>
      ) : null}
      <span className="ml-auto flex shrink-0 items-center gap-1">
        {inCall ? (
          <>
            <Button
              variant="ghost"
              size="sm"
              icon={muted ? MicOffIcon : MicIcon}
              aria-pressed={muted}
              onClick={onToggleMic}
              title={muted ? 'Turn the microphone back on' : 'Turn the microphone off (the call stays up)'}
            >
              {muted ? 'Unmute' : 'Mute'}
            </Button>
            <Button variant="secondary" size="sm" onClick={onEnd} title="End the voice call (the session keeps running)">
              End call
            </Button>
          </>
        ) : call ? (
          <Button variant="secondary" size="sm" icon={VoiceIcon} onClick={onStart} title="Start talking to this session">
            Start call
          </Button>
        ) : null}
      </span>
    </div>
  )
}
