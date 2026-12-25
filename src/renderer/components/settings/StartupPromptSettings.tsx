import React, { useEffect, useState } from 'react'
import type { Project, StartupPrompt } from '../../../shared/types'
import { useStartupPromptStore } from '../../stores/startupPromptStore'
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  Dialog,
  EmptyState,
  Field,
  IconButton,
  Input,
  PageHeader,
  SettingRow,
  TextArea,
} from '../ui'
import { EditIcon, PlusIcon, TerminalIcon, TrashIcon } from '../ui/icons'

const NO_PROMPTS: StartupPrompt[] = []
const asksForInput = (command: string) => command.includes('{{input}}')

export function StartupPromptSettings({ project }: { project: Project }) {
  const load = useStartupPromptStore((s) => s.load)
  const prompts = useStartupPromptStore((s) => s.byProject[project.id]) ?? NO_PROMPTS
  const add = useStartupPromptStore((s) => s.add)
  const update = useStartupPromptStore((s) => s.update)
  const remove = useStartupPromptStore((s) => s.remove)
  const [editing, setEditing] = useState<StartupPrompt | 'new' | null>(null)
  const [deleting, setDeleting] = useState<StartupPrompt | null>(null)

  useEffect(() => {
    void load(project.id)
  }, [project.id, load])

  const addButton = (
    <Button icon={PlusIcon} onClick={() => setEditing('new')}>
      Add prompt
    </Button>
  )

  return (
    <>
      <PageHeader
        title="Startup prompts"
        description={`Prompts you can pick in the New Session dialog for ${project.name}. The one you pick is sent to the agent when the session starts.`}
        actions={prompts.length > 0 ? addButton : undefined}
      />
      <Card>
        {prompts.length === 0 ? (
          <EmptyState
            compact
            icon={TerminalIcon}
            title="No startup prompts yet"
            description="Save a prompt you often start with, such as a ticket command."
            action={addButton}
          />
        ) : null}
        {prompts.map((prompt) => (
          <SettingRow
            key={prompt.id}
            label={
              <span className="flex items-center gap-2">
                <span className="truncate">{prompt.label}</span>
                {asksForInput(prompt.command) ? <Badge>Asks for input</Badge> : null}
              </span>
            }
            description={
              <span className="block truncate font-mono" title={prompt.command}>
                {prompt.command}
              </span>
            }
          >
            <span className="flex items-center gap-0.5">
              <IconButton label={`Edit ${prompt.label}`} onClick={() => setEditing(prompt)}>
                <EditIcon />
              </IconButton>
              <IconButton label={`Delete ${prompt.label}`} onClick={() => setDeleting(prompt)}>
                <TrashIcon />
              </IconButton>
            </span>
          </SettingRow>
        ))}
      </Card>

      {editing ? (
        <PromptDialog
          prompt={editing === 'new' ? undefined : editing}
          onClose={() => setEditing(null)}
          onSave={async (values) => {
            if (editing === 'new') {
              await add(project.id, { ...values, id: crypto.randomUUID(), order: prompts.length })
            } else {
              await update(project.id, { ...values, id: editing.id, order: editing.order })
            }
            setEditing(null)
          }}
        />
      ) : null}
      <ConfirmDialog
        open={!!deleting}
        action="Delete prompt"
        onConfirm={() => {
          if (deleting) void remove(project.id, deleting.id)
        }}
        onClose={() => setDeleting(null)}
      >
        &ldquo;{deleting?.label}&rdquo; will no longer be offered for new sessions.
      </ConfirmDialog>
    </>
  )
}

function PromptDialog({
  prompt,
  onClose,
  onSave,
}: {
  prompt?: StartupPrompt
  onClose: () => void
  onSave: (values: Omit<StartupPrompt, 'id' | 'order'>) => void
}) {
  const [label, setLabel] = useState(prompt?.label ?? '')
  const [command, setCommand] = useState(prompt?.command ?? '')
  const [inputLabel, setInputLabel] = useState(prompt?.inputLabel ?? '')
  const [inputPlaceholder, setInputPlaceholder] = useState(prompt?.inputPlaceholder ?? '')
  const hasInput = asksForInput(command)

  const save = () =>
    onSave({
      label: label.trim(),
      command,
      inputLabel: (hasInput && inputLabel.trim()) || undefined,
      inputPlaceholder: (hasInput && inputPlaceholder.trim()) || undefined,
    })

  return (
    <Dialog
      open
      onClose={onClose}
      title={prompt ? 'Edit prompt' : 'Add prompt'}
      width="28rem"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save} disabled={!label.trim() || !command.trim()}>
            {prompt ? 'Save prompt' : 'Add prompt'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <Input label="Label" placeholder="Notion ticket" value={label} onChange={(e) => setLabel(e.target.value)} />
        <Field
          label="Prompt"
          hint={
            <>
              Put <code className="font-mono text-text">{'{{input}}'}</code> where you want to be asked for something,
              such as a ticket link.
            </>
          }
        >
          {(ids) => (
            <TextArea
              {...ids}
              rows={3}
              className="font-mono"
              placeholder="/notion-ticket {{input}}"
              value={command}
              onChange={(e) => setCommand(e.target.value)}
            />
          )}
        </Field>
        {hasInput ? (
          <>
            <Input
              label="What to ask for"
              placeholder="Notion ticket URL"
              value={inputLabel}
              onChange={(e) => setInputLabel(e.target.value)}
            />
            <Input
              label="Example (optional)"
              placeholder="https://notion.so/…"
              hint="Shown in the empty field."
              value={inputPlaceholder}
              onChange={(e) => setInputPlaceholder(e.target.value)}
            />
          </>
        ) : null}
      </div>
    </Dialog>
  )
}
