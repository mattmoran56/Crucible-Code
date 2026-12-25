import { useEffect, useMemo, useState } from 'react'
import { useSchedulerStore } from '../../stores/schedulerStore'
import { useSessionStore } from '../../stores/sessionStore'
import { useSettingsStore } from '../../stores/settingsStore'
import { promptNeedsInput, resolveStartupCommand, useStartupPromptStore } from '../../stores/startupPromptStore'
import { useUsageStore } from '../../stores/usageStore'
import {
  EFFORT_LABELS,
  type ClaudeEffort,
  type Project,
  type QueuedSession,
  type SessionLocation,
  type SessionMode,
} from '../../../shared/types'
import { resolveDefaultSessionLocation } from '../../../shared/cloud-session'
import { validateBranchName } from '../../../shared/branch-name'
import { fromLocalDateTimeInputValue, nextResetEpochMs, toLocalDateTimeInputValue } from '../../lib/scheduleTime'

/** The session type a project's new sessions start on (Settings → Project defaults). */
const resolveDefaultSessionMode = (project: Pick<Project, 'defaultSessionMode'>): SessionMode =>
  project.defaultSessionMode === 'orchestrator' ? 'orchestrator' : 'single-branch'

/** What the person can fill in. Everything else is worked out from it. */
interface Values {
  name: string
  /** Required for a cloud or scheduled session; for a local one, its first prompt if there is one. */
  task: string
  /** '' for none. */
  promptId: string
  promptInput: string
  location: SessionLocation
  mode: SessionMode
  /** Blank: named from the first prompt (feat/…, fix/…, chore/…). */
  branch: string
  baseBranch: string
  scheduled: boolean
  /** A datetime-local value. */
  runAt: string
  /** Cloud sessions start in auto permission mode unless this is unticked. */
  cloudAutoMode: boolean
  /** '' is the account's default. */
  cloudEffort: ClaudeEffort | ''
  /** Cloud only: talk to the session by voice once it starts (Session.cloudVoice). */
  cloudVoice: boolean
  localEffort: ClaudeEffort | ''
}

const initialValues = (project: Project): Values => ({
  name: '',
  task: '',
  promptId: '',
  promptInput: '',
  location: resolveDefaultSessionLocation(project),
  mode: resolveDefaultSessionMode(project),
  branch: '',
  baseBranch: '',
  scheduled: false,
  runAt: '',
  cloudAutoMode: true,
  cloudEffort: '',
  cloudVoice: false,
  localEffort: project.defaultLocalEffort ?? '',
})

interface Options {
  open: boolean
  project: Project
  onClose: () => void
  /** Something under Advanced needs fixing before the form can be sent. */
  onNeedsAdvanced: () => void
}

/** State, rules and submission of the New session dialog. */
export function useCreateSessionForm({ open, project, onClose, onNeedsAdvanced }: Options) {
  const [values, setValues] = useState<Values>(() => initialValues(project))
  const set = (patch: Partial<Values>) => setValues((v) => ({ ...v, ...patch }))
  const [branches, setBranches] = useState<string[]>([])
  const [branchesLoading, setBranchesLoading] = useState(false)
  const [scheduling, setScheduling] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [showInputError, setShowInputError] = useState(false)

  const loadPrompts = useStartupPromptStore((s) => s.load)
  const prompts = useStartupPromptStore((s) => s.byProject[project.id])
  const resetDelayMinutes = useSettingsStore((s) => s.usageResetDelayMinutes)
  const sessionUsages = useUsageStore((s) => s.sessionUsages)

  useEffect(() => {
    if (!open) return
    setValues(initialValues(project))
    setError(null)
    setShowInputError(false)
    setBranchesLoading(true)
    Promise.all([
      window.api.git.defaultBranch(project.repoPath),
      window.api.git.listBranches(project.repoPath),
      loadPrompts(project.id),
    ])
      .then(([defaultBranch, list]) => {
        // Keep a base branch typed while this was loading.
        setValues((v) => ({ ...v, baseBranch: v.baseBranch || defaultBranch }))
        setBranches(list)
      })
      .catch(() => {})
      .finally(() => setBranchesLoading(false))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, project.id, project.repoPath, project.defaultSessionLocation, project.defaultSessionMode, loadPrompts])

  // Just after the next 5-hour limit resets, in whichever session reported one.
  const afterReset = useMemo(() => {
    const reset = nextResetEpochMs(Object.values(sessionUsages))
    return reset ? reset + resetDelayMinutes * 60_000 : null
  }, [sessionUsages, resetDelayMinutes])

  const { scheduled, mode, baseBranch } = values
  const prompt = prompts?.find((p) => p.id === values.promptId) ?? null
  const needsInput = !!prompt && promptNeedsInput(prompt.command)
  const inputMissing = needsInput && !values.promptInput.trim()
  // A picked prompt is sent instead of the task, except in a scheduled
  // session, where picking one just fills the task box.
  const usesPrompt = !!prompt && !scheduled
  const typedTask = usesPrompt ? '' : values.task.trim()
  // The scheduler starts a local agent.
  const cloud = values.location === 'cloud' && !scheduled
  const cloudNeedsTask = cloud && !usesPrompt && !typedTask

  const runAtMs = values.runAt ? fromLocalDateTimeInputValue(values.runAt) : null
  const runAtInPast = scheduled && runAtMs != null && runAtMs < Date.now() + 30_000
  const scheduleNeedsTask = scheduled && !typedTask
  const scheduleNeedsName = scheduled && !values.name.trim()

  // Scheduled sessions are created later, on the default `session/<name>` branch.
  const branch = scheduled ? '' : values.branch.trim()
  const branchError = useMemo(() => {
    if (!branch) return null
    const invalid = validateBranchName(branch)
    if (invalid) return invalid
    if (cloud && baseBranch && branch === baseBranch) {
      return 'A cloud session needs its own branch, not the base branch'
    }
    return branches.includes(branch) ? `A branch named ${branch} already exists` : null
  }, [branch, cloud, baseBranch, branches])

  const canSubmit =
    !scheduling &&
    !branchError &&
    (scheduled
      ? !scheduleNeedsName && !scheduleNeedsTask && !runAtInPast && runAtMs != null
      : !inputMissing && !cloudNeedsTask)

  /** Where a blank name or branch will come from. */
  const namingHint = (() => {
    const autoName = !values.name.trim()
    if (scheduled || (!autoName && branch)) return null
    const what = autoName && !branch ? 'Name and branch' : autoName ? 'Name' : 'Branch'
    // A cloud session always starts from a task, so say so before one is typed.
    if (typedTask || (cloud && !usesPrompt)) return `${what} will be picked from the task.`
    if (usesPrompt) return `${what} will be picked from the startup prompt.`
    if (!branch && mode === 'orchestrator') {
      return 'Without a task, an orchestrator keeps a placeholder branch: it is told its branch when it starts.'
    }
    return `${what} will be picked from your first message.`
  })()

  const pickPrompt = (promptId: string) => {
    setShowInputError(false)
    const picked = prompts?.find((p) => p.id === promptId)
    if (!picked) return set({ promptId: '', ...(scheduled ? {} : { promptInput: '' }) })
    if (!scheduled) return set({ promptId })
    const input = values.promptInput.trim()
    set({ promptId, task: input ? resolveStartupCommand(picked.command, input) : picked.command })
  }

  const setPromptInput = (promptInput: string) => {
    set({ promptInput })
    if (promptInput.trim()) setShowInputError(false)
  }

  const setScheduled = (next: boolean) =>
    set({
      scheduled: next,
      ...(next && !values.runAt ? { runAt: toLocalDateTimeInputValue(afterReset ?? Date.now() + 60 * 60_000) } : {}),
    })

  const schedule = async (task: string) => {
    if (!values.name.trim() || !task || runAtMs == null || runAtInPast) {
      // The name lives under Advanced: show it rather than doing nothing.
      if (!values.name.trim()) onNeedsAdvanced()
      return
    }
    setScheduling(true)
    setError(null)
    try {
      const queued: QueuedSession = {
        id: crypto.randomUUID(),
        projectId: project.id,
        name: values.name.trim(),
        baseBranch: baseBranch || undefined,
        startupPrompt: task,
        scheduledFor: runAtMs,
        createdAt: new Date().toISOString(),
      }
      await useSchedulerStore.getState().addQueuedSession(queued)
      onClose()
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : 'Failed to schedule session')
    } finally {
      setScheduling(false)
    }
  }

  /**
   * Send it. The session is handed to startSession and the dialog closes
   * straight away; the sidebar shows it loading. `taskOverride` is the task
   * box's newest text, for a dictated paste that sends before React has
   * rendered it.
   */
  const submit = async (taskOverride?: string) => {
    const task = taskOverride !== undefined && !usesPrompt ? taskOverride.trim() : typedTask
    if (scheduled) return schedule(task)
    if (inputMissing) return setShowInputError(true)
    if (cloud && !usesPrompt && !task) return
    if (branchError) return onNeedsAdvanced()
    void useSessionStore.getState().startSession({
      projectId: project.id,
      repoPath: project.repoPath,
      name: values.name.trim(),
      baseBranch: baseBranch.trim() || undefined,
      startupCommand: usesPrompt
        ? resolveStartupCommand(prompt.command, values.promptInput.trim())
        : task || undefined,
      options: {
        branchName: branch || undefined,
        autoBranch: !branch,
        mode,
        ...(cloud
          ? {
              location: 'cloud' as const,
              ...(values.cloudAutoMode ? {} : { cloudAutoMode: false }),
              ...(values.cloudEffort ? { cloudEffort: values.cloudEffort } : {}),
              ...(values.cloudVoice ? { cloudVoice: true } : {}),
            }
          : { localEffort: values.localEffort || null }),
      },
    })
    onClose()
  }

  const cloudSummary = `${values.cloudAutoMode ? 'Auto mode' : 'Default permissions'} · ${
    values.cloudEffort ? `${EFFORT_LABELS[values.cloudEffort]} effort` : 'Default effort'
  }`
  const summary = scheduled
    ? 'Scheduled'
    : [
        mode === 'orchestrator' ? 'Orchestrator' : 'Single branch',
        baseBranch && `from ${baseBranch}`,
        cloud && (!values.cloudAutoMode || values.cloudEffort) && cloudSummary,
        cloud && values.cloudVoice && 'Voice chat',
        !cloud && values.localEffort && `${EFFORT_LABELS[values.localEffort]} effort`,
      ]
        .filter(Boolean)
        .join(' · ')

  return {
    values,
    set,
    prompts: prompts ?? [],
    prompt,
    pickPrompt,
    setPromptInput,
    setScheduled,
    needsInput,
    showInputError,
    usesPrompt,
    cloud,
    branches,
    branchesLoading,
    branchError,
    afterReset,
    runAtInPast,
    namingHint,
    summary,
    cloudSummary,
    error,
    scheduling,
    canSubmit,
    submit,
  }
}

export type CreateSessionForm = ReturnType<typeof useCreateSessionForm>
