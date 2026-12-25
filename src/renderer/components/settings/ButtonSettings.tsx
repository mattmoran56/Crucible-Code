import React, { useEffect, useState } from 'react'
import type { ButtonScope, CustomButton, CustomButtonGroup } from '../../../shared/types'
import { useButtonStore } from '../../stores/buttonStore'
import { useProjectStore } from '../../stores/projectStore'
import { renderButtonIcon } from '../buttons/IconPicker'
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  DropdownMenu,
  EmptyState,
  IconButton,
  Kbd,
  PageHeader,
  SectionLabel,
} from '../ui'
import { ArrowDownIcon, ArrowUpIcon, ButtonsIcon, EditIcon, MoreIcon, PlusIcon, TrashIcon } from '../ui/icons'
import { ButtonEditorDialog, GroupDialog, PLACEMENTS } from './ButtonEditorDialog'

const ACTION_NAMES = { shell: 'Shell', claude: 'Claude', 'app-action': 'App action' }
const byOrder = (a: { order: number }, b: { order: number }) => a.order - b.order

export function ButtonSettings() {
  const {
    buttons,
    groups,
    loadButtons,
    loadGroups,
    addButton,
    updateButton,
    removeButton,
    addGroup,
    removeGroup,
    reorderButtons,
  } = useButtonStore()
  const [editing, setEditing] = useState<CustomButton | 'new' | null>(null)
  const [addingGroup, setAddingGroup] = useState(false)
  const [deleting, setDeleting] = useState<CustomButton | null>(null)
  const [removingGroup, setRemovingGroup] = useState<CustomButtonGroup | null>(null)

  useEffect(() => {
    void loadButtons()
    void loadGroups()
  }, [loadButtons, loadGroups])

  const save = async (values: Omit<CustomButton, 'id' | 'order'>) => {
    if (editing === 'new') {
      const last = Math.max(-1, ...buttons.filter((b) => b.placement === values.placement).map((b) => b.order))
      await addButton({ ...values, id: crypto.randomUUID(), order: last + 1 })
    } else if (editing) {
      await updateButton({ ...values, id: editing.id, order: editing.order })
    }
    setEditing(null)
  }

  /** `among` is the list the row is drawn in: a move swaps with its neighbour there. */
  const move = (button: CustomButton, among: CustomButton[], step: -1 | 1) => {
    const neighbour = among[among.indexOf(button) + step]
    if (!neighbour) return
    const ids = buttons
      .filter((b) => b.placement === button.placement)
      .sort(byOrder)
      .map((b) => (b === button ? neighbour.id : b === neighbour ? button.id : b.id))
    void reorderButtons(button.placement, ids)
  }

  const rows = (list: CustomButton[]) =>
    list.map((button, i) => (
      <ButtonRow
        key={button.id}
        button={button}
        onEdit={() => setEditing(button)}
        onDelete={() => setDeleting(button)}
        onMoveUp={i > 0 ? () => move(button, list, -1) : undefined}
        onMoveDown={i < list.length - 1 ? () => move(button, list, 1) : undefined}
      />
    ))

  const empty = buttons.length === 0 && groups.length === 0
  const actions = (
    <>
      <Button variant="secondary" onClick={() => setAddingGroup(true)}>
        Add group
      </Button>
      <Button icon={PlusIcon} onClick={() => setEditing('new')}>
        Add button
      </Button>
    </>
  )

  return (
    <>
      <PageHeader
        title="Custom buttons"
        description="Buttons of your own that run a command, a Claude prompt or an app action."
        actions={empty ? undefined : actions}
      />

      {empty ? (
        <Card>
          <EmptyState
            compact
            icon={ButtonsIcon}
            title="No custom buttons yet"
            description="Put a script or prompt you run often in the session toolbar, the top bar or the right bar."
            action={actions}
          />
        </Card>
      ) : null}

      <div className="flex flex-col gap-6">
        {PLACEMENTS.map(({ value: placement, label }) => {
          const here = buttons.filter((b) => b.placement === placement).sort(byOrder)
          const groupsHere = groups.filter((g) => g.placement === placement)
          const loose = here.filter((b) => !groupsHere.some((g) => g.id === b.groupId))
          if (here.length === 0 && groupsHere.length === 0) return null
          return (
            <section key={placement} aria-label={label}>
              <SectionLabel className="pb-2">{label}</SectionLabel>
              <div className="flex flex-col gap-2">
                {groupsHere.map((group) => (
                  <Card key={group.id} role="group" aria-label={group.label}>
                    <div className="flex h-9 items-center gap-2 border-b border-border pl-4 pr-3 last:border-b-0">
                      <span className="text-text-muted">{renderButtonIcon(group.icon, 14)}</span>
                      <span className="truncate text-sm font-semibold text-text">{group.label}</span>
                      <Badge>Group</Badge>
                      <span className="ml-auto flex">
                        <IconButton label={`Remove group ${group.label}`} onClick={() => setRemovingGroup(group)}>
                          <TrashIcon />
                        </IconButton>
                      </span>
                    </div>
                    {rows(here.filter((b) => b.groupId === group.id))}
                  </Card>
                ))}
                {loose.length > 0 ? <Card>{rows(loose)}</Card> : null}
              </div>
            </section>
          )
        })}
      </div>

      {editing ? (
        <ButtonEditorDialog
          button={editing === 'new' ? undefined : editing}
          groups={groups}
          onClose={() => setEditing(null)}
          onSave={(values) => void save(values)}
        />
      ) : null}
      {addingGroup ? (
        <GroupDialog
          onClose={() => setAddingGroup(false)}
          onSave={async (values) => {
            await addGroup({
              ...values,
              id: crypto.randomUUID(),
              scope: { type: 'global' },
              order: groups.filter((g) => g.placement === values.placement).length,
            })
            setAddingGroup(false)
          }}
        />
      ) : null}
      <ConfirmDialog
        open={!!deleting}
        action="Delete button"
        onConfirm={() => {
          if (deleting) void removeButton(deleting.id)
        }}
        onClose={() => setDeleting(null)}
      >
        &ldquo;{deleting?.label}&rdquo; will be deleted. This can&apos;t be undone.
      </ConfirmDialog>
      <ConfirmDialog
        open={!!removingGroup}
        action="Remove group"
        onConfirm={() => {
          if (removingGroup) void removeGroup(removingGroup.id)
        }}
        onClose={() => setRemovingGroup(null)}
      >
        The buttons in &ldquo;{removingGroup?.label}&rdquo; stay, outside any group.
      </ConfirmDialog>
    </>
  )
}

function useScopeName(scope: ButtonScope): string {
  const projects = useProjectStore((s) => s.projects)
  if (scope.type === 'global') return 'Global'
  if (scope.type === 'all-projects') return 'All projects'
  return scope.projectIds.map((id) => projects.find((p) => p.id === id)?.name ?? id).join(', ') || 'No projects'
}

function ButtonRow({
  button,
  onEdit,
  onDelete,
  onMoveUp,
  onMoveDown,
}: {
  button: CustomButton
  onEdit: () => void
  onDelete: () => void
  onMoveUp?: () => void
  onMoveDown?: () => void
}) {
  const scope = useScopeName(button.scope)
  return (
    <div
      role="group"
      aria-label={button.label}
      className="flex items-center gap-3 border-b border-border py-2 pl-4 pr-3 last:border-b-0"
    >
      <span className="shrink-0 text-text-muted">{renderButtonIcon(button.icon, 14)}</span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span className="truncate text-sm font-medium text-text">{button.label}</span>
          {button.shortcut ? <Kbd>{button.shortcut}</Kbd> : null}
        </span>
        <span className="flex gap-1 text-xs text-text-muted">
          <span className="shrink-0">{ACTION_NAMES[button.actionType]}</span>
          <span aria-hidden="true">·</span>
          <span className="truncate" title={scope}>
            {scope}
          </span>
        </span>
      </span>
      <span className="flex shrink-0 items-center gap-0.5">
        <IconButton label={`Edit ${button.label}`} onClick={onEdit}>
          <EditIcon />
        </IconButton>
        <DropdownMenu
          items={[
            { label: 'Move up', icon: ArrowUpIcon, disabled: !onMoveUp, onClick: () => onMoveUp?.() },
            {
              label: 'Move down',
              icon: ArrowDownIcon,
              disabled: !onMoveDown,
              onClick: () => onMoveDown?.(),
              separatorAfter: true,
            },
            { label: 'Delete button', icon: TrashIcon, variant: 'danger', onClick: onDelete },
          ]}
        >
          <IconButton label={`More for ${button.label}`}>
            <MoreIcon />
          </IconButton>
        </DropdownMenu>
      </span>
    </div>
  )
}
