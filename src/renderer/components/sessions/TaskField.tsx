import React, { useRef } from 'react'
import { useDictationStore } from '../../stores/dictationStore'
import { cn } from '../../lib/cn'
import { Field, Pressable, TextArea } from '../ui'
import { MicIcon } from '../ui/icons'

interface Props {
  value: string
  onChange: (task: string) => void
  /** Send the form. `task` is the newest text when it isn't rendered yet. */
  onSend: (task?: string) => void
  scheduled: boolean
  cloud: boolean
  /** Asks whether the clipboard holds a dictation app's paste. */
  isDictatedPaste: () => Promise<boolean>
}

/** What the session should do: typed and sent with Enter, or dictated and sent on landing. */
export function TaskField({ value, onChange, onSend, scheduled, cloud, isDictatedPaste }: Props) {
  const dictation = useDictationStore((s) => s.enabled) && !scheduled
  const smart = useDictationStore((s) => s.smart)
  // A dictated paste sends after it lands, so read the newest handler then.
  const send = useRef(onSend)
  send.current = onSend
  // Set by a plain paste in normal dictation, so the change it causes sends.
  const pasted = useRef(false)

  const onPaste = (event: React.ClipboardEvent<HTMLTextAreaElement>) => {
    if (!dictation || !event.clipboardData?.getData('text').trim()) return
    if (smart) {
      // The paste lands as usual, then sends once the clipboard shows a
      // dictation app made it. Asked now: the app puts your own clipboard back soon after.
      const box = event.currentTarget
      void isDictatedPaste()
        .then((dictated) => {
          if (dictated) send.current(box.value)
        })
        .catch(() => {})
      return
    }
    pasted.current = true
    // The input event follows in the same task; a paste that changed nothing must not linger.
    setTimeout(() => {
      pasted.current = false
    })
  }

  return (
    <div className="relative">
      <Field
        label={scheduled ? 'Task (required)' : 'Task'}
        hint={
          <span data-testid="task-hint">
            {scheduled
              ? 'Sent as the first prompt when the session starts'
              : dictation
                ? 'Enter to start, Shift+Enter for a new line. A dictated task starts on its own.'
                : 'Enter to start, Shift+Enter for a new line'}
          </span>
        }
      >
        {(ids) => (
          <TextArea
            {...ids}
            autoFocus
            data-autofocus
            rows={4}
            value={value}
            placeholder={
              scheduled
                ? 'What should the agent do when it starts?'
                : cloud
                  ? 'What should Claude do in the cloud?'
                  : 'What should Claude do? (optional)'
            }
            onPaste={onPaste}
            onChange={(e) => {
              const text = e.target.value
              onChange(text)
              if (pasted.current) {
                pasted.current = false
                if (text.trim()) send.current(text)
              }
            }}
            onKeyDown={(e) => {
              if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return
              e.preventDefault()
              send.current()
            }}
          />
        )}
      </Field>
      {scheduled ? null : <DictationToggle />}
    </div>
  )
}

function DictationToggle() {
  const { enabled, smart, setEnabled } = useDictationStore()
  const what = smart
    ? 'when your dictation app pastes the task, the session starts straight away'
    : 'pasting the task starts the session straight away'
  return (
    <Pressable
      role="switch"
      aria-checked={enabled}
      aria-label="Dictation mode"
      title={enabled ? `Dictation on: ${what}` : 'Dictation off: a pasted task waits for Enter'}
      onClick={() => setEnabled(!enabled)}
      className={cn(
        'absolute -top-1 right-0 flex h-5 items-center gap-1 px-1.5 text-xs',
        enabled ? 'bg-accent-subtle text-accent' : 'text-text-muted hover:bg-hover hover:text-text'
      )}
    >
      <MicIcon size={12} />
      Dictation {enabled ? 'on' : 'off'}
    </Pressable>
  )
}
