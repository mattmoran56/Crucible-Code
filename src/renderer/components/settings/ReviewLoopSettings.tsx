import React from 'react'
import type {
  Project,
  ReviewLoopConfig,
  ReviewLoopProjectOverride,
  ReviewLoopVariant,
} from '../../../shared/types'
import { useReviewLoopStore } from '../../stores/reviewLoopStore'
import {
  Button,
  Card,
  IconButton,
  NumberInput,
  PageHeader,
  RadioCard,
  SectionLabel,
  SettingRow,
  Switch,
  ToggleGroup,
} from '../ui'
import { UndoIcon } from '../ui/icons'

type Key = keyof ReviewLoopConfig
type Update = (patch: Partial<ReviewLoopConfig>) => void

const VARIANTS: { value: ReviewLoopVariant; label: string; description: string }[] = [
  {
    value: 'lite',
    label: 'Lite',
    description: 'Runs /review, triages, then does what it thinks. You see the raw output.',
  },
  {
    value: 'pro',
    label: 'Pro',
    description: 'Separate review, triage and fix phases, with an issue list and a sticky PR comment.',
  },
  {
    value: 'efficient',
    label: 'Efficient',
    description: 'Fresh reviews feed one live worker that remembers every round. Cheaper.',
  },
]

const ROWS: { key: Key; label: string }[] = [
  { key: 'enabled', label: 'Show review loop' },
  { key: 'variant', label: 'Variant' },
  { key: 'headless', label: 'Run mode' },
  { key: 'maxIterations', label: 'Max iterations' },
  { key: 'consecutiveCleanRounds', label: 'Clean rounds to stop' },
]

function describe(key: Key, config: ReviewLoopConfig): string | undefined {
  switch (key) {
    case 'enabled':
      return config.enabled
        ? 'The toolbar has a review loop button.'
        : 'The toolbar button is hidden and the loop cannot run.'
    case 'headless':
      if (config.variant === 'efficient') return 'Efficient always runs headless reviews and one live worker.'
      return config.headless
        ? 'Phases run in the background and the panel streams each transcript.'
        : 'Each phase opens a terminal you can watch and type into.'
    case 'maxIterations':
      return 'The loop stops after this many rounds, whatever is left.'
    case 'consecutiveCleanRounds':
      return 'The loop stops early after this many rounds in a row find nothing.'
    default:
      return undefined
  }
}

/** Only what differs from the defaults is stored for a project. */
function toOverride(defaults: ReviewLoopConfig, next: ReviewLoopConfig): ReviewLoopProjectOverride | undefined {
  const changed = ROWS.filter(({ key }) => next[key] !== defaults[key]).map(({ key }) => [key, next[key]])
  return changed.length > 0 ? Object.fromEntries(changed) : undefined
}

export function ReviewLoopSettings({ project }: { project?: Project }) {
  const settings = useReviewLoopStore((s) => s.settings)
  const setWorkspaceConfig = useReviewLoopStore((s) => s.setWorkspaceConfig)
  const defaults = settings.workspace
  const update: Update = (patch) => void setWorkspaceConfig({ ...defaults, ...patch })

  return (
    <>
      <PageHeader
        title="Review loop"
        description="Reviews a branch, triages what it finds, fixes it, and goes round again until it is clean."
      />
      <section aria-label="Defaults">
        <SectionLabel className="pb-2">Defaults for every project</SectionLabel>
        <Card>
          {ROWS.map(({ key, label }) =>
            key === 'variant' ? (
              <SettingRow key={key} label={label} stacked>
                <div role="radiogroup" aria-label="Variant" className="grid grid-cols-3 gap-2">
                  {VARIANTS.map((v) => (
                    <RadioCard
                      key={v.value}
                      label={v.label}
                      description={v.description}
                      checked={v.value === defaults.variant}
                      onSelect={() => update({ variant: v.value })}
                    />
                  ))}
                </div>
              </SettingRow>
            ) : (
              <SettingRow key={key} label={label} description={describe(key, defaults)}>
                <Control name={key} label={label} config={defaults} update={update} />
              </SettingRow>
            )
          )}
        </Card>
      </section>
      {project ? <ProjectOverrides project={project} /> : null}
    </>
  )
}

function ProjectOverrides({ project }: { project: Project }) {
  const settings = useReviewLoopStore((s) => s.settings)
  const setProjectOverride = useReviewLoopStore((s) => s.setProjectOverride)
  const config = useReviewLoopStore((s) => s.effectiveConfig)(project.id)
  const defaults = settings.workspace
  const override = settings.projectOverrides[project.id]
  const overridden = ROWS.filter(({ key }) => override?.[key] !== undefined)
  const update: Update = (patch) =>
    void setProjectOverride(project.id, toOverride(defaults, { ...config, ...patch }))

  return (
    <section aria-label={project.name} className="mt-6">
      <div className="flex h-6 items-center justify-between pb-2">
        <SectionLabel>{project.name}</SectionLabel>
        {overridden.length > 1 ? (
          <Button variant="ghost" size="sm" onClick={() => void setProjectOverride(project.id, undefined)}>
            Reset all
          </Button>
        ) : null}
      </div>
      <Card>
        {ROWS.map(({ key, label }) => (
          <SettingRow key={key} label={label} className="min-h-11 py-2">
            <span className="flex items-center gap-3">
              {key === 'headless' && config.variant === 'efficient' ? null : override?.[key] === undefined ? (
                <span className="text-xs text-text-muted">Inherited</span>
              ) : (
                <IconButton label={`Reset ${label.toLowerCase()} to the default`} onClick={() => update({ [key]: defaults[key] })}>
                  <UndoIcon />
                </IconButton>
              )}
              <Control name={key} label={label} config={config} update={update} />
            </span>
          </SettingRow>
        ))}
      </Card>
    </section>
  )
}

function Control({
  name,
  label,
  config,
  update,
}: {
  name: Key
  label: string
  config: ReviewLoopConfig
  update: Update
}) {
  switch (name) {
    case 'enabled':
      return <Switch label={label} checked={config.enabled} onChange={(enabled) => update({ enabled })} />
    case 'variant':
      return (
        <ToggleGroup label={label} options={VARIANTS} value={config.variant} onChange={(variant) => update({ variant })} />
      )
    case 'headless':
      if (config.variant === 'efficient') return <span className="text-sm text-text-muted">Fixed</span>
      return (
        <ToggleGroup
          label={label}
          options={[
            { value: 'headless', label: 'Headless' },
            { value: 'interactive', label: 'Interactive' },
          ]}
          value={config.headless ? 'headless' : 'interactive'}
          onChange={(v) => update({ headless: v === 'headless' })}
        />
      )
    default:
      return (
        <NumberInput
          aria-label={label}
          min={1}
          max={name === 'maxIterations' ? 20 : 5}
          value={config[name]}
          onChange={(n) => update({ [name]: Math.round(n) })}
        />
      )
  }
}
