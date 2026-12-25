import React from 'react'
import type { ButtonPlacement, CustomButton, CustomButtonGroup } from '../../../shared/types'
import { useButtonStore } from '../../stores/buttonStore'
import { useProjectStore } from '../../stores/projectStore'
import { useReviewLoopStore } from '../../stores/reviewLoopStore'
import { DropdownMenu, IconButton } from '../ui'
import { ButtonsIcon } from '../ui/icons'
import { ButtonGroupRenderer, CustomButtonRenderer, useCustomButtonRunner } from './CustomButtonRenderer'

/** A button on its own (`group` unset) or a group with its buttons. */
interface Entry {
  id: string
  order: number
  group?: CustomButtonGroup
  buttons: CustomButton[]
}

/**
 * The custom buttons of one place in the app. In a row that uses `useRowFit`
 * they lose their labels when it is tight, and then fold into one menu.
 */
export function CustomButtonBar({ placement }: { placement: ButtonPlacement }) {
  const activeProjectId = useProjectStore((s) => s.activeProjectId)
  const { getGroupedButtons } = useButtonStore()
  // Turning the review loop on or off for a project shows or hides its button.
  useReviewLoopStore((s) => s.settings)
  const { menuItems, dialog } = useCustomButtonRunner()

  const { ungrouped, groups } = getGroupedButtons(placement, activeProjectId)
  const entries: Entry[] = [
    ...ungrouped.map((b) => ({ id: b.id, order: b.order, buttons: [b] })),
    ...groups.map(({ group, buttons }) => ({ id: group.id, order: group.order, group, buttons })),
  ].sort((a, b) => a.order - b.order)
  if (entries.length === 0) return null

  const vertical = placement === 'right-activity-bar'
  const orientation = vertical ? 'vertical' : 'horizontal'
  const items = entries.map(({ id, group, buttons }) =>
    group ? (
      <ButtonGroupRenderer key={id} group={group} buttons={buttons} orientation={orientation} />
    ) : (
      <CustomButtonRenderer key={id} button={buttons[0]} orientation={orientation} />
    )
  )

  if (vertical) {
    return (
      <div role="toolbar" aria-label="Custom buttons" aria-orientation="vertical" className="flex flex-col items-center gap-1">
        <div className="my-1 h-px w-6 bg-border" />
        {items}
      </div>
    )
  }

  return (
    <>
      <div
        role="toolbar"
        aria-label="Custom buttons"
        className="flex shrink-0 items-center gap-0.5 group-data-[fit~=menu]/fit:hidden"
      >
        {items}
      </div>
      <div className="hidden shrink-0 group-data-[fit~=menu]/fit:flex">
        <DropdownMenu items={entries.flatMap(({ buttons }) => buttons.flatMap((b) => menuItems(b, true)))}>
          <IconButton label="More custom buttons">
            <ButtonsIcon />
          </IconButton>
        </DropdownMenu>
      </div>
      {dialog}
    </>
  )
}
