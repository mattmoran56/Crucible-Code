// The composer: one card holding the message and, under it, everything that
// shapes it (files, model, effort, dictation) and the ways to send it.
// Files ride along as chips above the textarea: picked with the + button,
// pasted, or dropped anywhere on the panel. In dictation mode, text pasted
// into the box (how dictation apps hand over what you said) sends at once;
// smart dictation only sends a paste the clipboard shows a dictation app made.

import React, { forwardRef, useRef, useState } from 'react'
import { isInlineImage, type VisualAgentAttachment, type VisualAgentModel } from '../../../shared/visual-agent'
import { cn } from '../../lib/cn'
import { Button, IconButton, TextArea, TextInput, Tooltip } from '../ui'
import { CloseIcon, FileIcon, MicIcon, PlusIcon, SendIcon, SparkleIcon } from '../ui/icons'
import { BUILTIN_COMMANDS, intentOf, type SlashCommand } from './commands'
import { CommandMenu, useCommandMenu } from './CommandMenu'
import { composerKeyAction } from './composerKeys'
import { messageCard, messageField, useAutoGrow } from './MessageBox'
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
  /** The model picker shows only with `onModel` (a cloud session's model is set on claude.ai). */
  onModel?: (model: string) => void
  /** Model effort (null: the account default). The effort picker shows only with `onEffort`. */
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
  /** Shows the dictation toggle beside the model picker. */
  onDictation?: (enabled: boolean) => void
  /** Smart dictation: only a paste made by a dictation app sends; your own waits for Enter. */
  smartDictation?: boolean
  /** Asks whether the clipboard holds a dictation app's paste; the main process unless a test passes one. */
  isDictatedPaste?: () => Promise<boolean>
  /** Spell the keys out in the composer: for someone who has not sent anything yet. */
  showKeys?: boolean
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
    showKeys = false,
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

  useAutoGrow(box, draft, MAX_HEIGHT)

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

  const keys = `Shift+Enter for a new line${onFork ? `, ${MOD}Enter to ask aside` : ''}`

  return (
    <div className="relative">
      <CommandMenu menu={menu} />
      <div className={cn(messageCard, 'flex flex-col gap-1 bg-bg-secondary p-2')}>
        {attaching ? (
          <ul aria-label="Attachments" className="flex flex-wrap gap-1.5 pb-1">
            {attachments.map((attachment, i) => (
              <AttachmentChip
                key={`${i}-${attachment.name}`}
                attachment={attachment}
                onRemove={onRemoveAttachment ? () => onRemoveAttachment(i) : undefined}
              />
            ))}
          </ul>
        ) : null}
        <TextArea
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
          placeholder={placeholder ?? (running ? 'Queue a follow-up…' : 'Message Claude, or type / for commands')}
          aria-label="Message Claude"
          {...menu.field}
          className={cn(messageField, 'flex-none px-1 text-base')}
        />
        <div className="flex h-7 items-center gap-1 text-xs text-text-muted @container">
          {onAddFiles ? (
            <>
              <IconButton
                label={imagesOnly ? 'Attach images, or drop them here' : 'Attach images or files, or drop them here'}
                aria-label="Attach files"
                tooltipSide="top"
                disabled={disabled}
                onClick={() => filePicker.current?.click()}
              >
                <PlusIcon />
              </IconButton>
              <TextInput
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
            <IconButton
              label={
                dictation
                  ? smartDictation
                    ? 'Dictation on: what your dictation app pastes is sent straight away. Your own pastes wait for Enter'
                    : 'Dictation on: pasted text is sent straight away'
                  : 'Dictation off: pasted text waits for Enter'
              }
              aria-label="Dictation mode"
              role="switch"
              aria-checked={dictation}
              active={dictation}
              tooltipSide="top"
              onClick={() => onDictation(!dictation)}
            >
              <MicIcon />
            </IconButton>
          ) : null}
          {notice ? (
            <span role="status" className="min-w-0 truncate pl-1 text-warning" title={notice}>
              {notice}
            </span>
          ) : showKeys && !running && !disabled ? (
            <span className="hidden min-w-0 truncate pl-1 @xl:inline">Enter to send, {keys}</span>
          ) : null}
          <span className="ml-auto flex shrink-0 items-center gap-1.5">
            {onFork ? (
              <Button
                variant="ghost"
                size="sm"
                icon={SparkleIcon}
                aria-label="Ask aside"
                onClick={askAside}
                disabled={disabled || !draft.trim()}
                title={`Ask this on the side, without adding it to the conversation (${MOD}Enter)`}
              >
                <span className="hidden @md:inline">Ask aside</span>
              </Button>
            ) : null}
            <Tooltip side="top" content={`Send (Enter). ${keys}`}>
              <Button className="w-7 px-0" icon={SendIcon} aria-label="Send" onClick={() => submit()} disabled={!canSend} />
            </Tooltip>
          </span>
        </div>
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
    <li className="flex max-w-56 items-center gap-1.5 rounded-md border border-border bg-bg p-1 text-sm text-text">
      {image ? (
        <img
          src={`data:${attachment.type};base64,${attachment.data}`}
          alt=""
          className="size-6 shrink-0 rounded-sm object-cover"
        />
      ) : (
        <span className="grid size-6 shrink-0 place-items-center text-text-muted">
          <FileIcon />
        </span>
      )}
      <span className="min-w-0 truncate" title={attachment.name}>
        {attachment.name}
      </span>
      {onRemove ? (
        <IconButton label={`Remove ${attachment.name}`} className="size-5" onClick={onRemove}>
          <CloseIcon size={12} />
        </IconButton>
      ) : null}
    </li>
  )
}
