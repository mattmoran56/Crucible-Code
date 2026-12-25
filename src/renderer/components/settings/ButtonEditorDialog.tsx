import React, { useRef, useState } from 'react'
import type {
  ButtonActionType,
  ButtonExecutionMode,
  ButtonPlacement,
  CustomButton,
  CustomButtonGroup,
} from '../../../shared/types'
import { getAppAction, getAppActionGroups } from '../../stores/appActions'
import { useProjectStore } from '../../stores/projectStore'
import { IconPicker, renderButtonIcon } from '../buttons/IconPicker'
import {
  Button,
  Checkbox,
  Dialog,
  Field,
  Input,
  Popover,
  Pressable,
  SectionLabel,
  Select,
  TextArea,
  ToggleGroup,
} from '../ui'

export const PLACEMENTS: { value: ButtonPlacement; label: string }[] = [
  { value: 'session-toolbar', label: 'Session' },
  { value: 'project-tabs', label: 'Top bar' },
  { value: 'right-activity-bar', label: 'Right bar' },
]

const ACTIONS: { value: ButtonActionType; label: string }[] = [
  { value: 'shell', label: 'Shell' },
  { value: 'claude', label: 'Claude' },
  { value: 'app-action', label: 'App action' },
]

const EXECUTION_MODES: { value: ButtonExecutionMode; label: string }[] = [
  { value: 'background', label: 'Background' },
  { value: 'terminal', label: 'Terminal' },
]

type ScopeType = CustomButton['scope']['type']

const SCOPES: { value: ScopeType; label: string }[] = [
  { value: 'global', label: 'Global' },
  { value: 'all-projects', label: 'All projects' },
  { value: 'projects', label: 'Specific' },
]

const VARIABLES = ['branch', 'worktreePath', 'sessionName', 'repoPath', 'projectName']

/** The button as edited: optional text is '' and the scope is flat. */
type Form = Required<Omit<CustomButton, 'id' | 'order' | 'scope'>> & {
  scopeType: ScopeType
  projectIds: string[]
}

const toForm = (button?: CustomButton): Form => ({
  label: button?.label ?? '',
  icon: button?.icon ?? 'Play',
  placement: button?.placement ?? 'session-toolbar',
  actionType: button?.actionType ?? 'shell',
  executionMode: button?.executionMode ?? 'background',
  command: button?.command ?? '',
  cwd: button?.cwd ?? '',
  groupId: button?.groupId ?? '',
  confirmMessage: button?.confirmMessage ?? '',
  shortcut: button?.shortcut ?? '',
  scopeType: button?.scope.type ?? 'global',
  projectIds: button?.scope.type === 'projects' ? button.scope.projectIds : [],
})

const fromForm = ({ scopeType, projectIds, ...form }: Form): Omit<CustomButton, 'id' | 'order'> => ({
  ...form,
  icon: form.icon || undefined,
  cwd: form.cwd || undefined,
  groupId: form.groupId || undefined,
  confirmMessage: form.confirmMessage || undefined,
  shortcut: form.shortcut || undefined,
  scope: scopeType === 'projects' ? { type: 'projects', projectIds } : { type: scopeType },
})

export function ButtonEditorDialog({
  button,
  groups,
  onClose,
  onSave,
}: {
  button?: CustomButton
  groups: CustomButtonGroup[]
  onClose: () => void
  onSave: (button: Omit<CustomButton, 'id' | 'order'>) => void
}) {
  const projects = useProjectStore((s) => s.projects)
  const [form, setForm] = useState(() => toForm(button))
  const set = (patch: Partial<Form>) => setForm((f) => ({ ...f, ...patch }))

  const appAction = form.actionType === 'app-action' ? getAppAction(form.command) : undefined
  const placements = appAction
    ? PLACEMENTS.filter((p) => appAction.validPlacements.includes(p.value))
    : PLACEMENTS

  const chooseAppAction = (command: string) => {
    const action = getAppAction(command)
    set({
      command,
      placement:
        action && !action.validPlacements.includes(form.placement) ? action.validPlacements[0] : form.placement,
      confirmMessage: form.confirmMessage || action?.defaultConfirmMessage || '',
    })
  }

  const groupsHere = groups.filter((g) => g.placement === form.placement)
  // A group belongs to one placement, so moving the button leaves it.
  const groupId = groupsHere.some((g) => g.id === form.groupId) ? form.groupId : ''

  return (
    <Dialog
      open
      onClose={onClose}
      title={button ? 'Edit button' : 'Add button'}
      width="32rem"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => onSave(fromForm({ ...form, groupId }))} disabled={!form.label || !form.command}>
            {button ? 'Save button' : 'Add button'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="flex items-end gap-2">
          <IconField value={form.icon} onChange={(icon) => set({ icon })} />
          <Input
            label="Label"
            className="flex-1"
            placeholder="Run tests"
            value={form.label}
            onChange={(e) => set({ label: e.target.value })}
          />
        </div>

        <div className="flex flex-wrap gap-x-6 gap-y-4">
          <Choice
            label="Action"
            options={ACTIONS}
            value={form.actionType}
            onChange={(actionType) => set({ actionType, command: '' })}
          />
          {form.actionType !== 'app-action' ? (
            <Choice
              label="Execution"
              options={EXECUTION_MODES}
              value={form.executionMode}
              onChange={(executionMode) => set({ executionMode })}
            />
          ) : null}
        </div>

        {form.actionType === 'app-action' ? (
          <Field label="App action">
            {(ids) => (
              <Select {...ids} value={form.command} onChange={(e) => chooseAppAction(e.target.value)}>
                <option value="">Select an action</option>
                {getAppActionGroups().map(({ group, actions }) => (
                  <optgroup key={group} label={group}>
                    {actions.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.label}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </Select>
            )}
          </Field>
        ) : (
          <>
            <Field
              label={form.actionType === 'claude' ? 'Claude prompt' : 'Command'}
              hint={
                <>
                  Can use{' '}
                  {VARIABLES.map((name, i) => (
                    <React.Fragment key={name}>
                      {i > 0 ? ', ' : ''}
                      <code className="font-mono">{`{{${name}}}`}</code>
                    </React.Fragment>
                  ))}
                  .
                </>
              }
            >
              {(ids) => (
                <TextArea
                  {...ids}
                  rows={3}
                  className="font-mono"
                  placeholder={
                    form.actionType === 'claude' ? 'Run the test suite and fix any failures' : 'npm test'
                  }
                  value={form.command}
                  onChange={(e) => set({ command: e.target.value })}
                />
              )}
            </Field>
            <Input
              label="Working directory (optional)"
              placeholder="{{worktreePath}}"
              hint="The session's worktree, unless you say otherwise."
              value={form.cwd}
              onChange={(e) => set({ cwd: e.target.value })}
            />
          </>
        )}

        <div className="flex flex-wrap gap-x-6 gap-y-4">
          <Choice
            label="Placement"
            options={placements}
            value={form.placement}
            onChange={(placement) => set({ placement })}
          />
          <Choice
            label="Show for"
            options={SCOPES}
            value={form.scopeType}
            onChange={(scopeType) => set({ scopeType })}
          />
        </div>

        {form.scopeType === 'projects' ? (
          <div role="group" aria-label="Projects" className="flex flex-col gap-1.5">
            {projects.map((p) => (
              <Checkbox
                key={p.id}
                label={p.name}
                checked={form.projectIds.includes(p.id)}
                onChange={(on) =>
                  set({
                    projectIds: on
                      ? [...form.projectIds, p.id]
                      : form.projectIds.filter((id) => id !== p.id),
                  })
                }
              />
            ))}
          </div>
        ) : null}

        {groupsHere.length > 0 ? (
          <Field label="Group (optional)">
            {(ids) => (
              <Select {...ids} value={groupId} onChange={(e) => set({ groupId: e.target.value })}>
                <option value="">None</option>
                {groupsHere.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.label}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        ) : null}

        <Input
          label="Keyboard shortcut (optional)"
          placeholder="Cmd+Shift+T"
          value={form.shortcut}
          onChange={(e) => set({ shortcut: e.target.value })}
        />
        <Input
          label="Confirmation message (optional)"
          placeholder="Are you sure you want to deploy?"
          hint="Asked before the button runs."
          value={form.confirmMessage}
          onChange={(e) => set({ confirmMessage: e.target.value })}
        />
      </div>
    </Dialog>
  )
}

export function GroupDialog({
  onClose,
  onSave,
}: {
  onClose: () => void
  onSave: (group: Pick<CustomButtonGroup, 'label' | 'icon' | 'placement'>) => void
}) {
  const [label, setLabel] = useState('')
  const [icon, setIcon] = useState('Settings')
  const [placement, setPlacement] = useState<ButtonPlacement>('session-toolbar')
  return (
    <Dialog
      open
      onClose={onClose}
      title="Add group"
      description="A group collects buttons in one menu."
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => onSave({ label, icon: icon || undefined, placement })} disabled={!label}>
            Add group
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="flex items-end gap-2">
          <IconField value={icon} onChange={setIcon} />
          <Input
            label="Label"
            className="flex-1"
            placeholder="Deploy"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
          />
        </div>
        <Choice label="Placement" options={PLACEMENTS} value={placement} onChange={setPlacement} />
      </div>
    </Dialog>
  )
}

function Choice<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string
  options: { value: T; label: string }[]
  value: T
  onChange: (value: T) => void
}) {
  return (
    <div className="flex flex-col items-start gap-1.5">
      <SectionLabel>{label}</SectionLabel>
      <ToggleGroup label={label} options={options} value={value} onChange={onChange} />
    </div>
  )
}

function IconField({ value, onChange }: { value: string; onChange: (icon: string) => void }) {
  const [open, setOpen] = useState(false)
  const anchor = useRef<HTMLButtonElement>(null)
  return (
    <div className="flex flex-col gap-1.5">
      <SectionLabel>Icon</SectionLabel>
      <Pressable
        ref={anchor}
        aria-label="Choose an icon"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="flex size-7 items-center justify-center rounded-md border border-border-strong text-text hover:bg-hover"
      >
        {renderButtonIcon(value, 14)}
      </Pressable>
      <Popover open={open} onClose={() => setOpen(false)} anchorRef={anchor} role="dialog" aria-label="Icon" className="w-72 p-2">
        <IconPicker
          value={value}
          onChange={(icon) => {
            onChange(icon)
            setOpen(false)
          }}
        />
      </Popover>
    </div>
  )
}
