import React, { useEffect, useRef, useState } from 'react'
import type { NotionIntegrationConfig, Project } from '../../../../shared/types'
import { DEFAULT_NOTION_CONFIG, useNotionStore } from '../../../stores/notionStore'
import { useToastStore } from '../../../stores/toastStore'
import {
  Badge,
  Button,
  Card,
  Checkbox,
  Field,
  Input,
  PageHeader,
  SectionLabel,
  Select,
  SettingRow,
  Switch,
  TextArea,
} from '../../ui'
import { CheckIcon, CopyIcon } from '../../ui/icons'
import { FilterGroupsEditor } from './FilterGroupsEditor'
import { UpdatesEditor } from './UpdatesEditor'
import { fromGroups, groupsOf, summarise } from './filters'
import { buildCreatePrompt, buildExistingPrompt } from './setupPrompts'

const PLACEHOLDERS = ['taskUrl', 'taskTitle', 'taskTitleSlug', 'taskId', 'branch', 'sessionId']

export function NotionIntegrationSettings({ project }: { project: Project }) {
  const { load, save, testConnection, loadSchema, clearPickedUp } = useNotionStore()
  const config = useNotionStore((s) => s.configByProject[project.id])
  const schema = useNotionStore((s) => s.schemaByProject[project.id])
  const addToast = useToastStore((s) => s.addToast)
  const [draft, setDraft] = useState<NotionIntegrationConfig>(config ?? DEFAULT_NOTION_CONFIG)
  const [backfill, setBackfill] = useState(false)
  const [testing, setTesting] = useState(false)
  const [saved, flashSaved] = useFlash()

  useEffect(() => {
    void load(project.id)
  }, [project.id, load])

  useEffect(() => {
    if (config) setDraft(config)
  }, [config])

  const edit = (patch: Partial<NotionIntegrationConfig>) => setDraft({ ...draft, ...patch })

  const commit = async (patch?: Partial<NotionIntegrationConfig>) => {
    const next = { ...draft, ...patch }
    setDraft(next)
    await save(project.id, next, { backfill })
    flashSaved()
  }

  const test = async () => {
    setTesting(true)
    try {
      const res = await testConnection(draft.apiToken, draft.databaseId)
      if (res.ok) {
        const n = res.taskCount ?? 0
        addToast('success', `Connected. ${n} ${n === 1 ? 'task matches' : 'tasks match'} the filters now.`)
        await loadSchema(project.id, draft.apiToken, draft.databaseId)
      } else {
        addToast('error', res.error ?? 'Connection failed')
      }
    } finally {
      setTesting(false)
    }
  }

  const titles = schema?.properties.filter((p) => p.type === 'title') ?? []

  return (
    <>
      <PageHeader
        title="Notion"
        description={`Watches a Notion database and starts a session in ${project.name} for each new task.`}
        actions={
          <span role="status">
            {saved ? (
              <Badge tone="success" icon={CheckIcon}>
                Saved
              </Badge>
            ) : null}
          </span>
        }
      />
      <Card>
        <SettingRow label="Pick up tasks from Notion" description={summarise(draft)}>
          <Switch
            label="Pick up tasks from Notion"
            checked={draft.enabled}
            onChange={(enabled) => void commit({ enabled })}
          />
        </SettingRow>
      </Card>

      <Group label="Connection">
        <Input
          label="API token"
          type="password"
          placeholder="secret_…"
          hint="Create an internal integration at notion.so/profile/integrations and share the database with it."
          value={draft.apiToken}
          onChange={(e) => edit({ apiToken: e.target.value })}
          onBlur={() => void commit()}
        />
        <Input
          label="Database"
          placeholder="Notion link or 32-character id"
          value={draft.databaseId}
          onChange={(e) => edit({ databaseId: e.target.value })}
          onBlur={() => void commit()}
        />
        <div className="flex items-center gap-3">
          <Button
            variant="secondary"
            onClick={() => void test()}
            loading={testing}
            disabled={!draft.apiToken || !draft.databaseId}
          >
            Test connection
          </Button>
          {schema ? null : (
            <span className="text-xs text-text-muted">Also loads the database&apos;s properties for the lists below.</span>
          )}
        </div>
        {titles.length > 0 ? (
          <Field label="Title property">
            {(ids) => (
              <Select
                {...ids}
                value={draft.titlePropertyName ?? schema?.titlePropertyName}
                onChange={(e) => void commit({ titlePropertyName: e.target.value })}
              >
                {titles.map((p) => (
                  <option key={p.name} value={p.name}>
                    {p.name}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        ) : null}
      </Group>

      <Group label="Which tasks">
        <FilterGroupsEditor
          schema={schema}
          token={draft.apiToken}
          groups={groupsOf(draft)}
          onChange={(groups) => void commit(fromGroups(groups))}
        />
        <Checkbox
          label="Include tasks that already match when this is first turned on"
          checked={backfill}
          onChange={setBackfill}
        />
        <div className="flex items-center gap-3">
          <Button variant="secondary" size="sm" onClick={() => void clearPickedUp(project.id)}>
            Forget picked-up tasks
          </Button>
          <span className="text-xs text-text-muted">Tasks that still match are then picked up again.</span>
        </div>
      </Group>

      <Group
        label="When a task is picked up"
        hint={
          <>
            These fields can use{' '}
            {PLACEHOLDERS.map((name, i) => (
              <React.Fragment key={name}>
                {i > 0 ? ', ' : ''}
                <code className="font-mono">{`{{${name}}}`}</code>
              </React.Fragment>
            ))}
            .
          </>
        }
      >
        <Field label="Startup prompt">
          {(ids) => (
            <TextArea
              {...ids}
              rows={2}
              className="font-mono"
              placeholder="/notion-ticket {{taskUrl}}"
              value={draft.startupPromptTemplate}
              onChange={(e) => edit({ startupPromptTemplate: e.target.value })}
              onBlur={() => void commit()}
            />
          )}
        </Field>
        <Input
          label="Branch name"
          placeholder="notion/{{taskTitleSlug}}"
          value={draft.branchNameTemplate ?? ''}
          onChange={(e) => edit({ branchNameTemplate: e.target.value })}
          onBlur={() => void commit()}
        />
        <div className="flex flex-col gap-1.5">
          <SectionLabel>Property updates</SectionLabel>
          <UpdatesEditor
            schema={schema}
            updates={draft.pickupUpdates}
            onChange={(pickupUpdates) => void commit({ pickupUpdates })}
          />
        </div>
        <Field label="Append to the page (optional)" hint="Markdown.">
          {(ids) => (
            <TextArea
              {...ids}
              rows={2}
              className="font-mono"
              placeholder="Picked up by Crucible on {{branch}}"
              value={draft.pickupAppendMarkdown ?? ''}
              onChange={(e) => edit({ pickupAppendMarkdown: e.target.value })}
              onBlur={() => void commit()}
            />
          )}
        </Field>
      </Group>

      <AgentSetup projectId={project.id} />
    </>
  )
}

function Group({ label, hint, children }: { label: string; hint?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section aria-label={label} className="mt-6">
      <SectionLabel className="pb-2">{label}</SectionLabel>
      <Card className="flex flex-col gap-4 p-4">
        {hint ? <p className="text-xs text-text-muted">{hint}</p> : null}
        {children}
      </Card>
    </section>
  )
}

function useFlash(): [boolean, () => void] {
  const [on, setOn] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])
  return [
    on,
    () => {
      setOn(true)
      clearTimeout(timer.current)
      timer.current = setTimeout(() => setOn(false), 1500)
    },
  ]
}

function AgentSetup({ projectId }: { projectId: string }) {
  const configPath = useNotionStore((s) => s.configPath)
  const loadConfigPath = useNotionStore((s) => s.loadConfigPath)
  const addToast = useToastStore((s) => s.addToast)

  useEffect(() => {
    void loadConfigPath()
  }, [loadConfigPath])

  const copy = async (build: typeof buildCreatePrompt) => {
    if (!configPath) return
    try {
      await navigator.clipboard.writeText(build(projectId, configPath))
      addToast('success', 'Prompt copied')
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : String(err))
    }
  }

  return (
    <section aria-label="Let an agent set it up" className="mt-6">
      <SectionLabel className="pb-2">Let an agent set it up</SectionLabel>
      <Card>
        <p className="border-b border-border px-4 py-3 text-xs text-text-muted">
          Paste one of these prompts into an agent that has the Notion MCP. It finds or creates the database, asks you
          for a token and writes the settings above
          {configPath ? (
            <>
              {' '}
              to <span className="break-all font-mono">{configPath}</span>
            </>
          ) : null}
          .
        </p>
        <SettingRow label="Create a new database">
          <Button
            variant="secondary"
            size="sm"
            icon={CopyIcon}
            aria-label="Copy the prompt for a new database"
            disabled={!configPath}
            onClick={() => void copy(buildCreatePrompt)}
          >
            Copy prompt
          </Button>
        </SettingRow>
        <SettingRow
          label="Use a database you have"
          description={
            <>
              Replace <code className="font-mono">&lt;DB NAME&gt;</code> with its name.
            </>
          }
        >
          <Button
            variant="secondary"
            size="sm"
            icon={CopyIcon}
            aria-label="Copy the prompt for an existing database"
            disabled={!configPath}
            onClick={() => void copy(buildExistingPrompt)}
          >
            Copy prompt
          </Button>
        </SettingRow>
      </Card>
    </section>
  )
}
