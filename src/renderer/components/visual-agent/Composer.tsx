// The composer: an autogrowing textarea with the slash menu sliding up above
// it, the model pill and hints below it, and the panel's only filled button.
// Files ride along as chips above the textarea: picked with the + button,
// pasted, or dropped anywhere on the panel. In dictation mode, text pasted
// into the box (how dictation apps hand over what you said) sends at once;
// smart dictation only sends a paste the clipboard shows a dictation app made.

import React, { forwardRef, useLayoutEffect, useRef, useState } from 'react'
import { isInlineImage, type VisualAgentAttachment, type VisualAgentModel } from '../../../shared/visual-agent'
import { cn } from '../../lib/cn'
import { BUILTIN_COMMANDS, intentOf, type SlashCommand } from './commands'
import { CommandMenu, useCommandMenu } from './CommandMenu'
import { composerKeyAction } from './composerKeys'
import { Close, FileIcon, Mic, Plus, SendArrow, StopSquare } from './icons'
import { ModelPicker, type ModelPickerHandle } from './ModelPicker'
import { EffortPicker } from './EffortPicker'
import type { ClaudeEffort } from '../../../shared/types'

const MAX_HEIGHT = 220

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent)
const MOD = isMac ? '⌘' : 'Ctrl+'

export interface ComposerProps {
  draft: string
  onDraft: (draft: string) => void
  /** A turn is in flight (Esc interrupts; model is locked). */
  running: boolean
  /** The session can't take input at all (starting, ended). */
  disabled?: boolean
  placeholder?: string
  model: string
  models?: readonly VisualAgentModel[]
  /** The model pill shows only with `onModel` (a cloud session's model is set on claude.ai). */
  onModel?: (model: string) => void
  /** Model effort (null: the account default). The effort pill shows only with `onEffort`. */
  effort?: ClaudeEffort | null
  onEffort?: (effort: ClaudeEffort | null) => void
  onSend: (text: string, attachments: VisualAgentAttachment[]) => void
  /** Asking aside (/btw, the Ask aside button) is offered only with `onFork`. */
  onFork?: (question: string) => void
  onInterrupt: () => void
  /** /clear works only with `onClear`. */
  onClear?: () => void
  commands?: readonly SlashCommand[]
  /** Files waiting to go with the next message. */
  attachments?: readonly VisualAgentAttachment[]
  /** Files picked or pasted: the owner reads them and adds them to `attachments`. */
  onAddFiles?: (files: File[]) => void
  /** The file picker offers images only (a cloud session takes no other files). */
  imagesOnly?: boolean
  onRemoveAttachment?: (index: number) => void
  /** A notice from outside (a dropped file turned away); the composer's own wins. */
  notice?: string | null
  /** Dictation mode: pasted text is sent straight away, as if Enter were pressed. */
  dictation?: boolean
  /** Shows the dictation toggle beside the model pill. */
  onDictation?: (enabled: boolean) => void
  /** Smart dictation: only a paste made by a dictation app sends; your own waits for Enter. */
  smartDictation?: boolean
  /** Asks whether the clipboard holds a dictation app's paste; the main process unless a test passes one. */
  isDictatedPaste?: () => Promise<boolean>
}

export const Composer = forwardRef<HTMLTextAreaElement, ComposerProps>(function Composer(
  {
    draft,
    onDraft,
    running,
    disabled = false,
    placeholder,
    model,
    models,
    onModel,
    effort = null,
    onEffort,
    onSend,
    onFork,
    onInterrupt,
    onClear,
    commands = BUILTIN_COMMANDS,
    attachments = NO_ATTACHMENTS,
    onAddFiles,
    imagesOnly = false,
    onRemoveAttachment,
    notice: outsideNotice = null,
    dictation = false,
    onDictation,
    smartDictation = false,
    isDictatedPaste = askClipboard,
  },
  ref,
) {
  const box = useRef<HTMLTextAreaElement | null>(null)
  const filePicker = useRef<HTMLInputElement>(null)
  const picker = useRef<ModelPickerHandle>(null)
  const effortPicker = useRef<ModelPickerHandle>(null)
  const [ownNotice, setNotice] = useState<string | null>(null)
  // Set by a text paste so the change it causes can send in dictation mode.
  const pasted = useRef(false)
  const notice = ownNotice ?? outsideNotice
  const attaching = attachments.length > 0

  const setRefs = (element: HTMLTextAreaElement | null): void => {
    box.current = element
    if (typeof ref === 'function') ref(element)
    else if (ref) ref.current = element
  }

  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, MAX_HEIGHT)}px`
  }, [draft])

  const menu = useCommandMenu({
    commands,
    draft,
    onAccept: (command, how) => {
      box.current?.focus()
      // A command with a required `<arg>` can't run bare, so Enter only inserts it.
      if (how === 'send' && !command.args?.startsWith('<')) {
        submit(command.name)
        return
      }
      onDraft(`${command.name} `)
    },
  })

  function submit(text: string = draft): void {
    const intent = intentOf(text)
    setNotice(null)
    switch (intent.kind) {
      case 'empty':
        if (attaching) onSend('', [...attachments])
        else return
        break
      case 'invalid':
        setNotice(intent.message)
        return
      case 'fork':
        if (!onFork) return setNotice(UNAVAILABLE)
        onFork(intent.question)
        break
      case 'clear':
        if (!onClear) return setNotice(UNAVAILABLE)
        onClear()
        break
      case 'model':
        if (!picker.current) return setNotice(UNAVAILABLE)
        picker.current.open()
        break
      case 'effort':
        if (effortPicker.current) effortPicker.current.open()
        else onSend(intent.text, [...attachments])
        break
      case 'send':
        onSend(intent.text, [...attachments])
        break
    }
    onDraft('')
  }

  // For the smart dictation answer, which arrives after the paste has rendered.
  const latest = useRef({ draft, submit })
  latest.current = { draft, submit }

  const askAside = (): void => {
    if (!onFork) {
      setNotice(UNAVAILABLE)
      return
    }
    const intent = intentOf(draft)
    const question = intent.kind === 'fork' ? intent.question : draft.trim()
    if (!question) {
      setNotice('Type a question to ask aside')
      return
    }
    setNotice(null)
    onFork(question)
    onDraft('')
  }

  const onKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>): void => {
    if (menu.onKeyDown(event)) return
    const action = composerKeyAction(
      {
        key: event.key,
        shiftKey: event.shiftKey,
        metaKey: event.metaKey,
        ctrlKey: event.ctrlKey,
        altKey: event.altKey,
        isComposing: event.nativeEvent.isComposing,
        keyCode: event.keyCode,
      },
      { running },
    )
    if (!action) return
    event.preventDefault()
    if (action === 'send') submit()
    else if (action === 'fork') askAside()
    else if (action === 'interrupt') onInterrupt()
  }

  const onPaste = (event: React.ClipboardEvent<HTMLTextAreaElement>): void => {
    const files = Array.from(event.clipboardData?.files ?? [])
    if (files.length === 0 || !onAddFiles) {
      const text = dictation && event.clipboardData?.getData('text').trim()
      if (text && smartDictation) {
        // The paste lands as usual, then sends once the clipboard shows a dictation
        // app made it. Asked now: the app puts your own clipboard back soon after.
        void isDictatedPaste()
          .then((dictated) => {
            if (dictated) latest.current.submit(latest.current.draft)
          })
          .catch(() => {})
      } else if (text) {
        pasted.current = true
        // The input event follows in the same task; a paste that changed nothing must not linger.
        setTimeout(() => {
          pasted.current = false
        })
      }
      return
    }
    event.preventDefault()
    onAddFiles(files)
  }

  const canSend = !disabled && (draft.trim() !== '' || attaching)

  return (
    <div className="shrink-0 px-3! pb-2.5! pt-2!">
      <div className="relative">
        <CommandMenu menu={menu} />
        <div
          className={cn(
            'flex items-end gap-2 rounded-xl border bg-bg-secondary px-3! py-2! transition-colors',
            'focus-within:border-accent/70',
            disabled ? 'border-border opacity-70' : 'border-border',
            attaching && 'flex-wrap',
          )}
        >
          {attaching ? (
            <ul aria-label="Attachments" className="flex w-full flex-wrap gap-1.5 pb-1!">
              {attachments.map((attachment, i) => (
                <AttachmentChip
                  key={`${i}-${attachment.name}`}
                  attachment={attachment}
                  onRemove={onRemoveAttachment ? () => onRemoveAttachment(i) : undefined}
                />
              ))}
            </ul>
          ) : null}
          {onAddFiles ? (
            <>
              <button
                type="button"
                onClick={() => filePicker.current?.click()}
                disabled={disabled}
                aria-label="Attach files"
                title={imagesOnly ? 'Attach images (or drop them here)' : 'Attach images or files (or drop them here)'}
                className="mb-[1px]! grid size-7 shrink-0 place-items-center rounded-lg border border-border text-text-muted transition-colors hover:border-accent/60 hover:text-text focus:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-40 disabled:hover:border-border disabled:hover:text-text-muted"
              >
                <Plus size={13} />
              </button>
              <input
                ref={filePicker}
                type="file"
                multiple
                accept={imagesOnly ? 'image/*' : undefined}
                hidden
                data-testid="composer-file-input"
                onChange={(e) => {
                  const files = Array.from(e.target.files ?? [])
                  e.target.value = ''
                  if (files.length > 0) onAddFiles(files)
                }}
              />
            </>
          ) : null}
          <textarea
            ref={setRefs}
            rows={1}
            value={draft}
            disabled={disabled}
            onChange={(e) => {
              setNotice(null)
              if (pasted.current) {
                pasted.current = false
                submit(e.target.value)
                return
              }
              onDraft(e.target.value)
            }}
            onKeyDown={onKeyDown}
            onPaste={onPaste}
            placeholder={placeholder ?? (running ? 'Queue a follow-up…' : 'Message Claude — / for commands')}
            aria-label="Message Claude"
            {...menu.field}
            className="max-h-[220px] min-h-[22px] flex-1 resize-none bg-transparent py-[2px]! text-[13px] leading-[1.5] text-text outline-none placeholder:text-text-muted"
          />
          {onFork ? (
            <button
              type="button"
              onClick={askAside}
              disabled={disabled || !draft.trim()}
              title={`Ask aside in a fork (${MOD}Enter)`}
              className="mb-[1px]! shrink-0 rounded-md border border-border px-2! py-1! text-[11px] text-text-muted transition-colors hover:border-accent/60 hover:text-text focus:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-40 disabled:hover:border-border disabled:hover:text-text-muted"
            >
              ✦ Ask aside
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => submit()}
            disabled={!canSend}
            aria-label="Send"
            title="Send (Enter)"
            className="grid size-7 shrink-0 place-items-center rounded-lg bg-accent text-bg transition-colors hover:bg-accent-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-1 focus-visible:ring-offset-bg disabled:opacity-40 disabled:hover:bg-accent"
          >
            <SendArrow size={13} />
          </button>
        </div>
      </div>
      <div className="mt-1.5! flex min-h-[20px] items-center gap-2 text-[10.5px] text-text-muted">
        {onModel ? (
          <ModelPicker
            ref={picker}
            model={model}
            models={models}
            onChange={onModel}
            disabled={running || disabled}
            disabledReason={running ? 'The model can be changed between turns' : 'Session is not running'}
          />
        ) : null}
        {onEffort ? (
          <EffortPicker
            ref={effortPicker}
            effort={effort}
            onChange={onEffort}
            disabled={running || disabled}
            disabledReason={running ? 'The effort can be changed between turns' : 'Session is not running'}
          />
        ) : null}
        {onDictation ? (
          <button
            type="button"
            role="switch"
            aria-checked={dictation}
            aria-label="Dictation mode"
            title={
              dictation
                ? smartDictation
                  ? 'Dictation mode on (smart): text your dictation app pastes sends straight away; your own pastes wait for Enter. Click to turn off'
                  : 'Dictation mode on: pasted text sends straight away. Click to turn off'
                : 'Dictation mode off: pasted text waits for Enter. Click to turn on'
            }
            onClick={() => onDictation(!dictation)}
            className={cn(
              'inline-flex shrink-0 items-center gap-1 rounded-full border px-2! py-[2px]! text-[11px] transition-colors',
              'focus:outline-none focus-visible:ring-2 focus-visible:ring-accent',
              dictation
                ? 'border-accent/60 bg-accent/15 text-text'
                : 'border-border text-text-muted hover:border-accent/50 hover:text-text',
            )}
          >
            <Mic size={10} className={dictation ? 'text-accent' : undefined} />
            <span className="font-medium">Dictation</span>
          </button>
        ) : null}
        {notice ? (
          <span role="status" className="text-warning">
            {notice}
          </span>
        ) : running ? (
          <span className="flex items-center gap-1">
            <kbd className="rounded border border-border px-1! font-sans">Esc</kbd> to interrupt
            <button
              type="button"
              onClick={onInterrupt}
              className="ml-1! inline-flex items-center gap-1 rounded px-1! hover:text-text focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <StopSquare size={9} /> Stop
            </button>
          </span>
        ) : (
          <span className="truncate">
            Enter to send · Shift+Enter for a new line · {onFork ? `${MOD}Enter to ask aside · ` : ''}/ for commands
          </span>
        )}
      </div>
    </div>
  )
})

const NO_ATTACHMENTS: readonly VisualAgentAttachment[] = []

const UNAVAILABLE = 'Not available in this session'

const askClipboard = (): Promise<boolean> =>
  window.api?.dictation?.isDictatedPaste() ?? Promise.resolve(false)

/** One waiting file: a thumbnail for an image, an icon and name for anything else. */
function AttachmentChip({ attachment, onRemove }: { attachment: VisualAgentAttachment; onRemove?: () => void }) {
  const image = isInlineImage(attachment)
  return (
    <li className="flex max-w-[220px] items-center gap-1.5 rounded-lg border border-border bg-bg py-1! pl-1! pr-1.5! text-[11.5px] text-text">
      {image ? (
        <img
          src={`data:${attachment.type};base64,${attachment.data}`}
          alt=""
          className="size-7 shrink-0 rounded object-cover"
        />
      ) : (
        <span className="grid size-7 shrink-0 place-items-center rounded bg-bg-secondary text-text-muted">
          <FileIcon size={13} />
        </span>
      )}
      <span className="min-w-0 truncate" title={attachment.name}>
        {attachment.name}
      </span>
      {onRemove ? (
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Remove ${attachment.name}`}
          className="grid size-4 shrink-0 place-items-center rounded text-text-muted hover:text-text focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <Close size={9} />
        </button>
      ) : null}
    </li>
  )
}
