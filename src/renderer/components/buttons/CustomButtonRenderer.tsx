import React, { useState } from 'react'
import type { CustomButton, CustomButtonGroup } from '../../../shared/types'
import { useButtonStore } from '../../stores/buttonStore'
import { cn } from '../../lib/cn'
import { Button, Dialog, DropdownMenu, IconButton, Spinner, Tooltip, type MenuItem } from '../ui'
import { ChevronDownIcon } from '../ui/icons'
import { renderButtonIcon } from './IconPicker'

type Orientation = 'horizontal' | 'vertical'

/** Running custom buttons, with the confirmation some of them ask for first. */
export function useCustomButtonRunner() {
  const { executeButton, cancelButton, viewButtonOutput, runningButtons } = useButtonStore()
  const [asking, setAsking] = useState<CustomButton | null>(null)

  const run = (button: CustomButton) => {
    if (button.confirmMessage) setAsking(button)
    else void executeButton(button.id)
  }

  const isRunning = (button: CustomButton) => !!runningButtons[button.id]?.running
  /** Running where nobody can see it, so its button offers the output and a way to stop. */
  const inBackground = (button: CustomButton) => isRunning(button) && button.executionMode === 'background'

  /** The button as menu entries. `named` puts its label on them, for menus that hold several. */
  const menuItems = (button: CustomButton, named: boolean): MenuItem[] => {
    if (!inBackground(button)) return [{ label: button.label, hint: button.shortcut, onClick: () => run(button) }]
    const suffix = named ? `: ${button.label}` : ''
    const cancel: MenuItem = {
      label: `Cancel${suffix}`,
      variant: 'danger',
      onClick: () => cancelButton(button.id),
    }
    return runningButtons[button.id]?.terminalId
      ? [{ label: `View output${suffix}`, onClick: () => viewButtonOutput(button.id) }, cancel]
      : [cancel]
  }

  const dialog = (
    <Dialog
      open={asking !== null}
      title={`Run "${asking?.label}"?`}
      onClose={() => setAsking(null)}
      footer={
        <>
          <Button variant="ghost" onClick={() => setAsking(null)}>
            Cancel
          </Button>
          <Button
            onClick={() => {
              if (asking) void executeButton(asking.id)
              setAsking(null)
            }}
          >
            Run
          </Button>
        </>
      }
    >
      <p>{asking?.confirmMessage}</p>
    </Dialog>
  )

  return { run, isRunning, inBackground, menuItems, dialog }
}

interface FaceProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  label: string
  tooltip?: string
  icon: string | undefined
  running: boolean
  orientation: Orientation
  /** Opens a menu made of these instead of acting. */
  menu?: MenuItem[]
}

/** How a custom button or a group of them looks; the label drops out when its row is tight. */
function Face({ label, tooltip = label, icon, running, orientation, menu, ...rest }: FaceProps) {
  const vertical = orientation === 'vertical'
  const glyph = running ? <Spinner size={vertical ? 16 : 14} /> : renderButtonIcon(icon, vertical ? 16 : 14)
  const className = running ? 'text-accent' : undefined

  const button = vertical ? (
    <IconButton label={label} size="md" tooltipSide="left" className={className} {...rest}>
      {glyph}
    </IconButton>
  ) : (
    <Button variant="ghost" aria-label={label} className={cn('px-2 font-normal', className)} {...rest}>
      {glyph}
      <span className="group-data-[fit~=labels]/fit:hidden">{label.replace(/ \(running\)$/, '')}</span>
      {menu ? <ChevronDownIcon size={12} /> : null}
    </Button>
  )
  const opener = menu ? <DropdownMenu items={menu}>{button}</DropdownMenu> : button
  return vertical ? opener : <Tooltip content={tooltip}>{opener}</Tooltip>
}

export function CustomButtonRenderer({
  button,
  orientation = 'horizontal',
}: {
  button: CustomButton
  orientation?: Orientation
}) {
  const { run, isRunning, inBackground, menuItems, dialog } = useCustomButtonRunner()
  const background = inBackground(button)

  return (
    <>
      <Face
        label={background ? `${button.label} (running)` : button.label}
        tooltip={
          background
            ? `${button.label} is running`
            : `${button.label}${button.shortcut ? ` (${button.shortcut})` : ''}`
        }
        icon={button.icon}
        running={isRunning(button)}
        orientation={orientation}
        menu={background ? menuItems(button, false) : undefined}
        onClick={background ? undefined : () => run(button)}
      />
      {dialog}
    </>
  )
}

export function ButtonGroupRenderer({
  group,
  buttons,
  orientation = 'horizontal',
}: {
  group: CustomButtonGroup
  buttons: CustomButton[]
  orientation?: Orientation
}) {
  const { isRunning, menuItems, dialog } = useCustomButtonRunner()

  return (
    <>
      <Face
        label={group.label}
        icon={group.icon}
        running={buttons.some(isRunning)}
        orientation={orientation}
        menu={buttons.flatMap((b) => menuItems(b, true))}
      />
      {dialog}
    </>
  )
}
