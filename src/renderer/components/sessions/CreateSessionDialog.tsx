import React, { useEffect, useId, useState } from 'react'
import type { Project, SessionLocation } from '../../../shared/types'
import { Button, Dialog, Field, Input, Pressable, Select, ToggleGroup } from '../ui'
import { VoiceIcon } from '../ui/icons'
import { cn } from '../../lib/cn'
import { CreateSessionAdvanced, Disclosure } from './CreateSessionAdvanced'
import { TaskField } from './TaskField'
import { useCreateSessionForm } from './useCreateSessionForm'

interface Props {
  open: boolean
  project: Project
  onClose: () => void
  /** Asks whether the clipboard holds a dictation app's paste; the main process unless a test passes one. */
  isDictatedPaste?: () => Promise<boolean>
  /** Open with Advanced expanded (stories and screenshots). */
  defaultAdvancedOpen?: boolean
  /** Open with Advanced → Cloud options expanded too (stories and screenshots). */
  defaultCloudOptionsOpen?: boolean
}

const askClipboard = (): Promise<boolean> =>
  window.api?.dictation?.isDictatedPaste?.() ?? Promise.resolve(false)

/**
 * The New session dialog: where it runs, and what it should do. Its type, name,
 * branch and scheduling have defaults and sit under Advanced. Sending closes
 * the dialog at once; the session is set up in the background (a loading row in
 * the sidebar) and starts working without taking focus.
 */
export function CreateSessionDialog({
  open,
  project,
  onClose,
  isDictatedPaste = askClipboard,
  defaultAdvancedOpen = false,
  defaultCloudOptionsOpen = false,
}: Props) {
  const formId = useId()
  const [advancedOpen, setAdvancedOpen] = useState(defaultAdvancedOpen)
  const [cloudOptionsOpen, setCloudOptionsOpen] = useState(defaultCloudOptionsOpen)
  useEffect(() => {
    if (!open) return
    setAdvancedOpen(defaultAdvancedOpen)
    setCloudOptionsOpen(defaultCloudOptionsOpen)
  }, [open, project.id])

  const form = useCreateSessionForm({ open, project, onClose, onNeedsAdvanced: () => setAdvancedOpen(true) })
  const { values, set, prompt, prompts, cloud } = form
  const { scheduled } = values

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="New session"
      width="30rem"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          {/* Outside the form, so it submits by id. */}
          <Button type="submit" form={formId} disabled={!form.canSubmit} loading={form.scheduling}>
            {scheduled ? 'Schedule' : cloud ? 'Start in cloud' : 'Start'}
          </Button>
        </>
      }
    >
      <form
        id={formId}
        onSubmit={(e) => {
          e.preventDefault()
          void form.submit()
        }}
        className="flex flex-col gap-4"
      >
        <div className="flex h-6 items-center gap-2">
          <span className="text-xs font-medium text-text-muted">Run in</span>
          {scheduled ? (
            <span className="text-sm text-text">This machine, at the scheduled time</span>
          ) : (
            <>
              <ToggleGroup<SessionLocation>
                label="Run in"
                options={[
                  { value: 'cloud', label: 'Cloud' },
                  { value: 'local', label: 'Local' },
                ]}
                value={values.location}
                onChange={(location) => set({ location })}
              />
              <span className="min-w-0 truncate text-xs text-text-muted">
                {cloud ? 'Claude Code on the web' : 'A worktree on this machine'}
              </span>
              {cloud ? <VoiceChatToggle on={values.cloudVoice} onChange={(cloudVoice) => set({ cloudVoice })} /> : null}
            </>
          )}
        </div>

        {form.usesPrompt ? null : (
          <TaskField
            value={values.task}
            onChange={(task) => set({ task })}
            onSend={(task) => {
              if (task !== undefined || form.canSubmit) void form.submit(task)
            }}
            scheduled={scheduled}
            cloud={cloud}
            isDictatedPaste={isDictatedPaste}
          />
        )}

        {prompts.length > 0 ? (
          <Field
            label={scheduled ? 'Fill the task from a startup prompt' : 'Startup prompt'}
            hint={form.usesPrompt ? 'Sent instead of a task' : undefined}
          >
            {(ids) => (
              <Select {...ids} value={values.promptId} onChange={(e) => form.pickPrompt(e.target.value)}>
                <option value="">None</option>
                {prompts.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        ) : null}
        {form.usesPrompt && prompt && form.needsInput ? (
          <Input
            label={prompt.inputLabel || 'Input'}
            autoFocus
            data-autofocus
            value={values.promptInput}
            onChange={(e) => form.setPromptInput(e.target.value)}
            placeholder={prompt.inputPlaceholder}
            error={form.showInputError ? 'This prompt requires an input' : undefined}
          />
        ) : null}

        <Disclosure
          label="Advanced"
          summary={form.summary}
          summaryTestId="new-session-summary"
          open={advancedOpen}
          onToggle={() => setAdvancedOpen((v) => !v)}
        >
          <CreateSessionAdvanced
            form={form}
            cloudOptionsOpen={cloudOptionsOpen}
            onToggleCloudOptions={() => setCloudOptionsOpen((v) => !v)}
          />
        </Disclosure>

        {form.namingHint ? (
          <p className="text-xs text-text-muted" data-testid="auto-naming-hint">
            {form.namingHint}
          </p>
        ) : null}
      </form>
    </Dialog>
  )
}

/** Cloud only: talk to the session by voice once it starts (claude.ai's voice mode). */
function VoiceChatToggle({ on, onChange }: { on: boolean; onChange: (on: boolean) => void }) {
  return (
    <Pressable
      role="switch"
      aria-checked={on}
      aria-label="Voice chat"
      data-testid="voice-chat-toggle"
      title={
        on
          ? 'Voice chat on: once the session starts, talk to it and hear it reply. It goes quiet (and stops listening) while you are in another session'
          : 'Voice chat off: chat by text. Click to talk to the session by voice instead'
      }
      onClick={() => onChange(!on)}
      className={cn(
        'ml-auto flex h-5 shrink-0 items-center gap-1 px-1.5 text-xs',
        on ? 'bg-accent-subtle text-accent' : 'text-text-muted hover:bg-hover hover:text-text'
      )}
    >
      <VoiceIcon size={12} />
      Voice chat {on ? 'on' : 'off'}
    </Pressable>
  )
}
