import React, { forwardRef, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, type RefObject } from 'react'
import { cn } from '../../lib/cn'
import { Button, TextArea } from '../ui'
import { SendIcon } from '../ui/icons'

/**
 * Grows a textarea with its text, up to `max` pixels. A hidden field measures
 * as 0, so it is left at its natural height (`rows`) and measured again when
 * it is shown; a new width wraps the text differently, so that counts too.
 */
export function useAutoGrow(ref: RefObject<HTMLTextAreaElement | null>, value: string, max: number): void {
  /** The width the height was last measured at: 0 while hidden. */
  const measuredAt = useRef(0)

  const fit = useCallback(() => {
    const el = ref.current
    if (!el) return
    el.style.height = 'auto'
    measuredAt.current = el.clientWidth
    if (el.scrollHeight > 0) el.style.height = `${Math.min(el.scrollHeight, max)}px`
  }, [ref, max])

  useLayoutEffect(fit, [fit, value])

  useEffect(() => {
    const el = ref.current
    if (!el || typeof ResizeObserver === 'undefined') return
    // Setting the height lands back here: only a new width needs measuring.
    const observer = new ResizeObserver(() => {
      if (el.clientWidth !== measuredAt.current) fit()
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [ref, fit])
}

/** The outline around a message field and its buttons. */
export const messageCard = 'rounded-lg border border-border-strong transition-colors focus-within:border-accent'

/** TextArea with its own outline and padding taken off, to sit inside `messageCard`. */
export const messageField = 'min-w-0 flex-1 resize-none rounded-none border-0 bg-transparent px-0 py-0.5'

interface MessageBoxProps {
  label: string
  sendLabel: string
  placeholder: string
  value: string
  onChange: (value: string) => void
  onSend: () => void
  /** The field itself takes no typing. */
  disabled?: boolean
  /** Typing is fine, sending is not yet. */
  blocked?: boolean
  /** Shown as the field's tooltip. */
  title?: string
}

/** A small message field with a send button: Enter sends, Shift+Enter is a new line. */
export const MessageBox = forwardRef<HTMLTextAreaElement, MessageBoxProps>(function MessageBox(
  { label, sendLabel, placeholder, value, onChange, onSend, disabled = false, blocked = false, title },
  ref
) {
  const box = useRef<HTMLTextAreaElement>(null)
  useImperativeHandle(ref, () => box.current as HTMLTextAreaElement)
  useAutoGrow(box, value, 160)
  return (
    <div className="shrink-0 border-t border-border p-2">
      <div className={cn(messageCard, 'flex items-end gap-2 bg-bg py-1.5 pl-3 pr-1.5')}>
        <TextArea
          ref={box}
          rows={1}
          value={value}
          disabled={disabled}
          aria-label={label}
          placeholder={placeholder}
          title={title}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return
            e.preventDefault()
            onSend()
          }}
          className={messageField}
        />
        <Button
          size="sm"
          className="w-6 px-0"
          icon={SendIcon}
          disabled={disabled || blocked || !value.trim()}
          onClick={onSend}
          aria-label={sendLabel}
          title="Send (Enter)"
        />
      </div>
    </div>
  )
})
