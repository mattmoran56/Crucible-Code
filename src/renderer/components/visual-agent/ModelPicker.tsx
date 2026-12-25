// The model picker under the composer. Opens upward; disabled (with a reason)
// while a turn is running, since the CLI applies a model change between turns.

import React, { forwardRef, useEffect, useId, useImperativeHandle, useMemo, useRef, useState } from 'react'
import { VISUAL_AGENT_MODELS, type VisualAgentModel } from '../../../shared/visual-agent'
import { cn } from '../../lib/cn'
import { Button, Popover, SectionLabel } from '../ui'
import { CheckIcon, ChevronDownIcon } from '../ui/icons'
import { modelName } from './transcript'

export const modelLabel = (id: string, models: readonly VisualAgentModel[] = VISUAL_AGENT_MODELS): string =>
  (models.find((m) => m.id === id) ?? VISUAL_AGENT_MODELS.find((m) => m.id === id))?.label ?? modelName(id)

/**
 * The first model of each family (Fable, Opus, Sonnet, Haiku), then the rest.
 * The CLI lists newest first, so what comes later in a family is an older one.
 */
export const byGeneration = (models: readonly VisualAgentModel[]): { current: VisualAgentModel[]; earlier: VisualAgentModel[] } => {
  const families = new Set<string>()
  const current: VisualAgentModel[] = []
  const earlier: VisualAgentModel[] = []
  for (const model of models) {
    const family = /^claude-([a-z]+)-/.exec(model.id)?.[1] ?? model.id
    if (families.has(family)) earlier.push(model)
    else current.push(model)
    families.add(family)
  }
  return { current, earlier }
}

export interface ModelPickerHandle {
  open: () => void
}

export const ModelPicker = forwardRef<
  ModelPickerHandle,
  {
    model: string
    onChange: (model: string) => void
    disabled?: boolean
    disabledReason?: string
    models?: readonly VisualAgentModel[]
    /** The list's accessible name. */
    label?: string
    /** The button's tooltip when enabled. */
    title?: string
  }
>(function ModelPicker(
  { model, onChange, disabled = false, disabledReason, models = VISUAL_AGENT_MODELS, label = 'Model', title = 'Choose the model' },
  ref
) {
  const [open, setOpen] = useState(false)
  const [at, setAt] = useState(0)
  const button = useRef<HTMLButtonElement>(null)
  const list = useRef<HTMLUListElement>(null)
  const listId = useId()
  const { current, earlier } = useMemo(() => byGeneration(models), [models])
  const options = useMemo(() => [...current, ...earlier], [current, earlier])

  const show = (): void => {
    if (disabled) return
    setAt(Math.max(0, options.findIndex((m) => m.id === model)))
    setOpen(true)
  }
  useImperativeHandle(ref, () => ({ open: show }))

  useEffect(() => {
    if (open) list.current?.focus()
  }, [open])

  useEffect(() => {
    if (disabled) setOpen(false)
  }, [disabled])

  const close = (): void => {
    setOpen(false)
    button.current?.focus()
  }

  const pick = (id: string): void => {
    close()
    if (id !== model) onChange(id)
  }

  const onKeyDown = (e: React.KeyboardEvent): void => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      const step = e.key === 'ArrowDown' ? 1 : -1
      setAt((held) => (held + step + options.length) % options.length)
    } else if (e.key === 'Enter' || e.key === ' ') {
      if (options[at]) pick(options[at].id)
    } else if (e.key === 'Tab') close()
    else return
    e.preventDefault()
  }

  return (
    <>
      <Button
        ref={button}
        variant="ghost"
        size="sm"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-disabled={disabled || undefined}
        title={disabled ? (disabledReason ?? 'Unavailable') : title}
        onClick={() => (open ? close() : show())}
        className={cn('min-w-0 shrink gap-1 px-1.5', disabled && 'cursor-not-allowed opacity-50 enabled:hover:bg-transparent')}
      >
        <span className="truncate">{modelLabel(model, models)}</span>
        <ChevronDownIcon size={12} />
      </Button>
      <Popover open={open} onClose={close} anchorRef={button} side="top" className="w-72 animate-pop">
        <ul
          ref={list}
          id={listId}
          role="listbox"
          tabIndex={-1}
          aria-label={label}
          aria-activedescendant={`${listId}-${at}`}
          onKeyDown={onKeyDown}
          className="max-h-96 overflow-y-auto p-1 outline-none"
        >
          {options.map((m, index) => (
            <React.Fragment key={m.id}>
              {index === current.length ? (
                <li role="presentation" className="mt-1 border-t border-border px-2 pb-1 pt-2">
                  <SectionLabel>Earlier models</SectionLabel>
                </li>
              ) : null}
              <li
                id={`${listId}-${index}`}
                role="option"
                aria-selected={m.id === model}
                onMouseMove={() => setAt(index)}
                onMouseDown={(e) => {
                  e.preventDefault()
                  pick(m.id)
                }}
                className={cn('flex items-start gap-2 rounded-sm px-2 py-1.5', index === at && 'bg-hover')}
              >
                <CheckIcon size={12} className={cn('mt-0.5 text-accent', m.id !== model && 'invisible')} />
                <span className="flex min-w-0 flex-col">
                  <span className={cn('text-sm text-text', m.id === model && 'font-medium')}>{m.label}</span>
                  <span className="text-xs text-text-muted">{m.hint}</span>
                </span>
              </li>
            </React.Fragment>
          ))}
        </ul>
      </Popover>
    </>
  )
})
