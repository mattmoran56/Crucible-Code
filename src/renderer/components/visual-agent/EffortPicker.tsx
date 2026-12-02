// The effort pill beside the model pill. Same popover as the model pill; a
// change restarts the agent's process on the new `--effort` (resuming the
// conversation), so it is only offered between turns.

import React, { forwardRef } from 'react'
import { CLAUDE_EFFORTS, EFFORT_LABELS, isClaudeEffort, type ClaudeEffort } from '../../../shared/types'
import type { VisualAgentModel } from '../../../shared/visual-agent'
import { ModelPicker, type ModelPickerHandle } from './ModelPicker'

const DEFAULT_ID = 'default'

const EFFORT_HINTS: Record<ClaudeEffort, string> = {
  low: 'Quickest replies, least thinking',
  medium: 'Balanced speed and depth',
  high: 'Thinks harder on each step',
  xhigh: 'Deeper reasoning for tricky work',
  max: 'Thinks longest; uses the most of your plan',
}

/** The pill's options: the account default first, then each level. */
export const EFFORT_OPTIONS: readonly VisualAgentModel[] = [
  { id: DEFAULT_ID, label: 'Default effort', hint: "Your account's default level" },
  ...CLAUDE_EFFORTS.map((level) => ({ id: level, label: `${EFFORT_LABELS[level]} effort`, hint: EFFORT_HINTS[level] })),
]

export const EffortPicker = forwardRef<
  ModelPickerHandle,
  {
    effort: ClaudeEffort | null
    onChange: (effort: ClaudeEffort | null) => void
    disabled?: boolean
    disabledReason?: string
  }
>(function EffortPicker({ effort, onChange, disabled, disabledReason }, ref) {
  return (
    <ModelPicker
      ref={ref}
      model={effort ?? DEFAULT_ID}
      models={EFFORT_OPTIONS}
      onChange={(id) => onChange(isClaudeEffort(id) ? id : null)}
      disabled={disabled}
      disabledReason={disabledReason}
      label="Effort"
      title="Choose the model effort"
    />
  )
})
