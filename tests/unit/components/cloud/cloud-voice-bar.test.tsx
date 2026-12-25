import React from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { CloudVoiceBar as VoiceBar } from '../../../../src/renderer/components/cloud/CloudVoiceBar'
import type { VoiceCallState } from '../../../../src/renderer/stores/cloudVoiceStore'

const call = (extra: Partial<VoiceCallState> = {}): VoiceCallState => ({
  inCall: true,
  micOn: true,
  status: 'Listening...',
  hint: null,
  turns: [],
  heard: null,
  saying: null,
  ...extra,
})
const handlers = () => ({ onStart: vi.fn(), onEnd: vi.fn(), onToggleMic: vi.fn() })

describe('<CloudVoiceBar>', () => {
  it('in a call: shows the status line and offers Mute and End call', () => {
    const h = handlers()
    render(<VoiceBar call={call()} {...h} />)
    expect(screen.getByTestId('cloud-voice-status').textContent).toBe('Listening...')
    fireEvent.click(screen.getByRole('button', { name: /Mute/ }))
    expect(h.onToggleMic).toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'End call' }))
    expect(h.onEnd).toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: /Start call/ })).toBeNull()
  })

  it('shows what you are saying, then what Claude is saying, as it happens', () => {
    const { rerender } = render(<VoiceBar call={call({ heard: 'Hi Claude, this' })} {...handlers()} />)
    expect(screen.getByTestId('cloud-voice-live').textContent).toContain('You: Hi Claude, this')
    rerender(<VoiceBar call={call({ saying: 'Bana' })} {...handlers()} />)
    expect(screen.getByTestId('cloud-voice-live').textContent).toContain('Claude: Bana')
  })

  it('muted: says so and offers Unmute', () => {
    render(<VoiceBar call={call({ micOn: false })} {...handlers()} />)
    expect(screen.getByTestId('cloud-voice-status').textContent).toBe('Microphone off')
    expect(screen.getByRole('button', { name: /Unmute/ }).getAttribute('aria-pressed')).toBe('true')
  })

  it('not in a call: offers Start call; not read yet: just connecting', () => {
    const h = handlers()
    const { rerender } = render(<VoiceBar call={call({ inCall: false, micOn: null, status: null })} {...h} />)
    fireEvent.click(screen.getByRole('button', { name: /Start call/ }))
    expect(h.onStart).toHaveBeenCalled()
    rerender(<VoiceBar call={null} {...h} />)
    expect(screen.getByTestId('cloud-voice-status').textContent).toBe('Connecting to voice…')
    expect(screen.queryAllByRole('button')).toHaveLength(0)
  })
})
