import React from 'react'
import { CLAUDE_EFFORTS, EFFORT_LABELS, type ClaudeEffort, type SessionMode } from '../../../shared/types'
import { toLocalDateTimeInputValue } from '../../lib/scheduleTime'
import { clockTime } from '../../lib/time'
import { cn } from '../../lib/cn'
import { BranchCombobox, Button, Checkbox, Field, Input, Pressable, Select, TextInput, ToggleGroup } from '../ui'
import { ChevronRightIcon } from '../ui/icons'
import type { CreateSessionForm } from './useCreateSessionForm'

interface DisclosureProps {
  label: string
  /** What the folded settings are set to. */
  summary: string
  summaryTestId: string
  open: boolean
  onToggle: () => void
  children: React.ReactNode
}

export function Disclosure({ label, summary, summaryTestId, open, onToggle, children }: DisclosureProps) {
  return (
    <div className="rounded-md border border-border">
      <Pressable
        aria-expanded={open}
        onClick={onToggle}
        className="flex h-8 w-full items-center gap-2 rounded-md px-2.5 text-sm text-text hover:bg-hover"
      >
        <ChevronRightIcon className={cn('text-text-muted transition-transform', open && 'rotate-90')} />
        <span className="font-medium">{label}</span>
        <span className="min-w-0 truncate text-xs text-text-muted" data-testid={summaryTestId}>
          {summary}
        </span>
      </Pressable>
      {open ? <div className="flex flex-col gap-3 border-t border-border p-3">{children}</div> : null}
    </div>
  )
}

function EffortField({ value, onChange }: { value: ClaudeEffort | ''; onChange: (effort: ClaudeEffort | '') => void }) {
  return (
    <Field label="Model effort">
      {(ids) => (
        <Select {...ids} value={value} onChange={(e) => onChange(e.target.value as ClaudeEffort | '')}>
          <option value="">Default</option>
          {CLAUDE_EFFORTS.map((level) => (
            <option key={level} value={level}>
              {EFFORT_LABELS[level]}
            </option>
          ))}
        </Select>
      )}
    </Field>
  )
}

interface Props {
  form: CreateSessionForm
  cloudOptionsOpen: boolean
  onToggleCloudOptions: () => void
}

/** The New session settings most sessions leave alone. */
export function CreateSessionAdvanced({ form, cloudOptionsOpen, onToggleCloudOptions }: Props) {
  const { values, set, cloud } = form
  const { scheduled } = values
  return (
    <>
      {scheduled ? null : (
        <div className="flex flex-col items-start gap-1.5">
          <span className="text-xs font-medium text-text-muted">Session type</span>
          <ToggleGroup<SessionMode>
            label="Session type"
            options={[
              { value: 'single-branch', label: 'Single branch' },
              { value: 'orchestrator', label: 'Orchestrator' },
            ]}
            value={values.mode}
            onChange={(mode) => set({ mode })}
          />
          <p className="text-xs text-text-muted">
            {values.mode === 'orchestrator'
              ? 'Starts on its branch, but may create, switch between and push others.'
              : 'Works on its own branch only.'}
          </p>
        </div>
      )}

      <div className="grid grid-cols-2 items-start gap-3">
        <Input
          label={scheduled ? 'Session name (required)' : 'Session name'}
          className={scheduled ? 'col-span-2' : undefined}
          value={values.name}
          onChange={(e) => set({ name: e.target.value })}
          placeholder="e.g. fix-auth-bug"
          error={form.error || undefined}
        />
        {scheduled ? null : (
          <Input
            label="Branch"
            value={values.branch}
            onChange={(e) => set({ branch: e.target.value })}
            placeholder="e.g. fix/auth-bug"
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            error={form.branchError ?? undefined}
          />
        )}
        <BranchCombobox
          label="Base branch"
          className={cloud || scheduled ? 'col-span-2' : undefined}
          value={values.baseBranch}
          onChange={(baseBranch) => set({ baseBranch })}
          onSelect={(baseBranch) => set({ baseBranch })}
          branches={form.branches}
          loading={form.branchesLoading}
          placeholder="main"
        />
        {cloud || scheduled ? null : (
          <EffortField value={values.localEffort} onChange={(localEffort) => set({ localEffort })} />
        )}
      </div>

      <Checkbox checked={scheduled} onChange={form.setScheduled} label="Schedule for later" />
      {scheduled ? <ScheduleFields form={form} /> : null}

      {cloud ? (
        <Disclosure
          label="Cloud options"
          summary={form.cloudSummary}
          summaryTestId="cloud-options-summary"
          open={cloudOptionsOpen}
          onToggle={onToggleCloudOptions}
        >
          <Checkbox
            checked={values.cloudAutoMode}
            onChange={(cloudAutoMode) => set({ cloudAutoMode })}
            label="Start in auto mode"
          />
          <p className="-mt-2 pl-5.5 text-xs text-text-muted">
            {values.cloudAutoMode
              ? 'Works hands-off, still asking before anything riskier than an edit.'
              : 'Starts in your Claude Code on the web default permission mode.'}
          </p>
          <EffortField value={values.cloudEffort} onChange={(cloudEffort) => set({ cloudEffort })} />
        </Disclosure>
      ) : null}
    </>
  )
}

function ScheduleFields({ form }: { form: CreateSessionForm }) {
  const { values, set, afterReset, runAtInPast } = form
  return (
    <Field
      label="Run at"
      className="pl-5.5"
      error={runAtInPast ? 'Pick a time at least 30 seconds from now.' : undefined}
      hint="The worktree, branch and agent are created at that time."
    >
      {(ids) => (
        <div className="flex flex-wrap items-center gap-2">
          <TextInput
            {...ids}
            type="datetime-local"
            className="w-auto"
            value={values.runAt}
            onChange={(e) => set({ runAt: e.target.value })}
          />
          {afterReset ? (
            <Button
              variant="secondary"
              title="Just after your 5-hour limit resets"
              onClick={() => set({ runAt: toLocalDateTimeInputValue(afterReset) })}
            >
              At next reset ({clockTime(afterReset)})
            </Button>
          ) : null}
        </div>
      )}
    </Field>
  )
}
