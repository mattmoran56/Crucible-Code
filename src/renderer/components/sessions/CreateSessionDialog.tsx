import React, { useEffect, useId, useMemo, useRef, useState } from 'react'
import { useSessionStore } from '../../stores/sessionStore'
import { useSchedulerStore } from '../../stores/schedulerStore'
import { useSettingsStore } from '../../stores/settingsStore'
import { useUsageStore } from '../../stores/usageStore'
import { useDictationStore } from '../../stores/dictationStore'
import {
  promptNeedsInput,
  resolveStartupCommand,
  useStartupPromptStore,
} from '../../stores/startupPromptStore'
import { CLAUDE_EFFORTS, EFFORT_LABELS, type ClaudeEffort, type SessionMode, type Project, type QueuedSession, type SessionLocation } from '../../../shared/types'
import { resolveDefaultSessionLocation } from '../../../shared/cloud-session'
import { validateBranchName } from '../../../shared/branch-name'
import { ToggleGroup } from '../ui/ToggleGroup'
import { Dialog } from '../ui/Dialog'
import { Input } from '../ui/Input'
import { BranchCombobox } from '../ui/BranchCombobox'
import { Button } from '../ui/Button'
import { ChevronRight, Mic, VoiceWave } from '../visual-agent/icons'
import { nextResetEpochMs, toLocalDateTimeInputValue, fromLocalDateTimeInputValue, formatClockTime } from '../../lib/scheduleTime'

interface Props {
  open: boolean
  project: Project
  onClose: () => void
  /** Asks whether the clipboard holds a dictation app's paste; the main process unless a test passes one. */
  isDictatedPaste?: () => Promise<boolean>
  /** Open with Advanced expanded (stories and screenshots). */
  defaultAdvancedOpen?: boolean
  /** Open with Advanced → Cloud options expanded too (stories and screenshots). */
  defaultCloudOptionsOpen?: boolean
}

const NONE = '__none__'

/** The session type a project's new sessions start on (Settings → Project Defaults). */
export const resolveDefaultSessionMode = (project: Pick<Project, 'defaultSessionMode'> | null | undefined): SessionMode =>
  project?.defaultSessionMode === 'orchestrator' ? 'orchestrator' : 'single-branch'

const askClipboard = (): Promise<boolean> =>
  window.api?.dictation?.isDictatedPaste?.() ?? Promise.resolve(false)

/**
 * The New Session dialog. Task first: type (or dictate) what the session
 * should do and send it. Where it runs and its type come from the project's
 * defaults (Settings → Project Defaults); those, the name, branch, base
 * branch and scheduling sit under Advanced. Sending closes the dialog at once
 * — the session is set up in the background (a loading card in the sidebar)
 * and starts working without taking focus.
 */
export function CreateSessionDialog({
  open,
  project,
  onClose,
  isDictatedPaste = askClipboard,
  defaultAdvancedOpen = false,
  defaultCloudOptionsOpen = false,
}: Props) {
  const formId = useId()
  const [name, setName] = useState('')
  const [baseBranch, setBaseBranch] = useState('')
  const [branches, setBranches] = useState<string[]>([])
  const [branchesLoading, setBranchesLoading] = useState(false)
  const [scheduling, setScheduling] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [selectedPromptId, setSelectedPromptId] = useState<string>(NONE)
  const [promptInput, setPromptInput] = useState('')
  const [showInputError, setShowInputError] = useState(false)
  const [scheduleEnabled, setScheduleEnabled] = useState(false)
  const [scheduledForInput, setScheduledForInput] = useState('')
  const [advancedOpen, setAdvancedOpen] = useState(defaultAdvancedOpen)
  const [location, setLocation] = useState<SessionLocation>(() => resolveDefaultSessionLocation(project))
  // What the session should do. Required for a cloud or scheduled session;
  // optional for a local one, where it becomes the first prompt.
  const [task, setTask] = useState('')
  const [mode, setMode] = useState<SessionMode>(() => resolveDefaultSessionMode(project))
  // Left blank, the branch is named from the first prompt (feat/…, fix/…, chore/…).
  const [branchInput, setBranchInput] = useState('')
  // Cloud options, a level deeper under Advanced: cloud sessions start in auto
  // permission mode at the account's default effort unless changed here.
  const [cloudOptionsOpen, setCloudOptionsOpen] = useState(defaultCloudOptionsOpen)
  const [cloudAutoMode, setCloudAutoMode] = useState(true)
  const [cloudEffort, setCloudEffort] = useState<ClaudeEffort | ''>('')
  // Cloud only: talk to the session by voice once it starts (Session.cloudVoice).
  const [cloudVoice, setCloudVoice] = useState(false)
  // Local sessions start on the project's default local effort ('' = the account default).
  const [localEffort, setLocalEffort] = useState<ClaudeEffort | ''>(() => project.defaultLocalEffort ?? '')
  const startSession = useSessionStore((s) => s.startSession)
  const addQueuedSession = useSchedulerStore((s) => s.addQueuedSession)
  const usageResetDelayMinutes = useSettingsStore((s) => s.usageResetDelayMinutes)
  const sessionUsages = useUsageStore((s) => s.sessionUsages)
  const dictation = useDictationStore((s) => s.enabled)
  const setDictation = useDictationStore((s) => s.setEnabled)
  const smartDictation = useDictationStore((s) => s.smart)

  const loadPrompts = useStartupPromptStore((s) => s.load)
  const promptsByProject = useStartupPromptStore((s) => s.byProject)
  const prompts = useMemo(
    () => promptsByProject[project.id] ?? [],
    [promptsByProject, project.id]
  )

  const selectedPrompt = useMemo(
    () => (selectedPromptId === NONE ? null : prompts.find((p) => p.id === selectedPromptId) ?? null),
    [selectedPromptId, prompts]
  )
  const needsInput = !!selectedPrompt && promptNeedsInput(selectedPrompt.command)
  const inputMissing = needsInput && !promptInput.trim()

  // Reset to the project's defaults and fetch branches when the dialog opens.
  useEffect(() => {
    if (!open) return
    setName('')
    setError(null)
    setSelectedPromptId(NONE)
    setPromptInput('')
    setShowInputError(false)
    setScheduleEnabled(false)
    setScheduledForInput('')
    setAdvancedOpen(defaultAdvancedOpen)
    setLocation(resolveDefaultSessionLocation(project))
    setTask('')
    setMode(resolveDefaultSessionMode(project))
    setBranchInput('')
    setCloudOptionsOpen(defaultCloudOptionsOpen)
    setCloudAutoMode(true)
    setCloudEffort('')
    setLocalEffort(project.defaultLocalEffort ?? '')
    setBaseBranch('')
    setBranchesLoading(true)
    Promise.all([
      window.api.git.defaultBranch(project.repoPath),
      window.api.git.listBranches(project.repoPath),
      loadPrompts(project.id),
    ]).then(([defaultBranch, list]) => {
      // Keep a base branch the user already typed while this was loading.
      setBaseBranch((typed) => typed || defaultBranch)
      setBranches(list)
      setBranchesLoading(false)
    }).catch(() => setBranchesLoading(false))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, project.id, project.repoPath, project.defaultSessionLocation, project.defaultSessionMode, loadPrompts])

  // The earliest known 5h reset across any active session. Drives both the
  // default-fill on schedule toggle and the "Use next reset" preset button.
  const nextResetMs = useMemo(
    () => nextResetEpochMs(Object.values(sessionUsages)),
    [sessionUsages]
  )

  // When the user toggles "Schedule for later" on, pre-fill with the next 5h
  // reset (across any session) plus the configured delay. Falls back to "1
  // hour from now" if no usage data is available yet.
  const scheduleDefault = useMemo(() => {
    if (nextResetMs) return nextResetMs + usageResetDelayMinutes * 60_000
    return Date.now() + 60 * 60_000
  }, [nextResetMs, usageResetDelayMinutes])

  useEffect(() => {
    if (scheduleEnabled && !scheduledForInput) {
      setScheduledForInput(toLocalDateTimeInputValue(scheduleDefault))
    }
  }, [scheduleEnabled, scheduleDefault, scheduledForInput])

  const scheduledForMs = useMemo(
    () => (scheduledForInput ? fromLocalDateTimeInputValue(scheduledForInput) : null),
    [scheduledForInput]
  )

  const scheduleInPast = scheduleEnabled && scheduledForMs != null && scheduledForMs < Date.now() + 30_000
  // Scheduled sessions always start locally (the scheduler spawns a local agent).
  const cloud = location === 'cloud' && !scheduleEnabled
  // The task box is the prompt unless a startup prompt is picked (a scheduled
  // session always takes the box: a picked chip just fills it).
  const usesChip = !!selectedPrompt && !scheduleEnabled
  const typedTask = usesChip ? '' : task.trim()
  const scheduleNeedsPrompt = scheduleEnabled && !typedTask
  // A cloud session must start with a task: the picked prompt, or a typed one.
  const cloudNeedsTask = cloud && !usesChip && !typedTask
  // Scheduled sessions are created later by the scheduler on the default
  // `session/<name>` branch, so the field is only offered for immediate creates.
  const showBranch = !scheduleEnabled
  const branch = branchInput.trim()
  const branchError = useMemo(() => {
    if (!showBranch || !branch) return null
    const invalid = validateBranchName(branch)
    if (invalid) return invalid
    if (cloud && baseBranch && branch === baseBranch) {
      return 'A cloud session needs its own branch, not the base branch'
    }
    if (branches.includes(branch)) return `A branch named ${branch} already exists`
    return null
  }, [showBranch, branch, cloud, baseBranch, branches])
  // Left blank, the name and/or branch come from the first prompt (one quick
  // Haiku turn). Scheduled sessions are created later, so they need a name now.
  const autoName = !name.trim()
  const autoBranch = showBranch && !branch
  const autoNamingHint = (() => {
    if (!autoName && !autoBranch) return null
    const what = autoName && autoBranch ? 'Name and branch' : autoName ? 'Name' : 'Branch'
    // A cloud session always starts from a task, so say so before one is typed.
    if (typedTask || (cloud && !usesChip)) return `${what} will be picked from the task.`
    if (usesChip) return `${what} will be picked from the startup prompt.`
    if (autoBranch && mode === 'orchestrator') {
      return 'An orchestrator is told its branch when it starts, so without a task it keeps a placeholder branch.'
    }
    return `${what} will be picked from your first message.`
  })()
  const scheduleNameMissing = scheduleEnabled && !name.trim()
  const canSubmit =
    !scheduleNameMissing &&
    !(inputMissing && !scheduleEnabled) &&
    !cloudNeedsTask &&
    !branchError &&
    !scheduling &&
    !scheduleInPast &&
    !scheduleNeedsPrompt &&
    (!scheduleEnabled || scheduledForMs != null)

  const pickChip = (chipId: string) => {
    setShowInputError(false)
    if (scheduleEnabled) {
      // In schedule mode a chip is a pre-fill helper for the task box.
      const chip = prompts.find((p) => p.id === chipId)
      if (chipId === NONE || !chip) return setSelectedPromptId(NONE)
      setSelectedPromptId(chipId)
      setTask(promptInput.trim() ? resolveStartupCommand(chip.command, promptInput.trim()) : chip.command)
      return
    }
    setSelectedPromptId(chipId)
    if (chipId === NONE) setPromptInput('')
  }

  /**
   * Send it. An immediate session is handed to startSession and the dialog
   * closes straight away; the sidebar shows it loading. `taskOverride` is the
   * task box's newest text, for a dictated paste that sends before React has
   * rendered it.
   */
  const handleSubmit = async (e?: React.FormEvent, taskOverride?: string) => {
    e?.preventDefault()
    const typed = taskOverride !== undefined && !usesChip ? taskOverride.trim() : typedTask
    if (scheduleEnabled) {
      if (!name.trim() || !typed || scheduledForMs == null || scheduleInPast) {
        // The name lives under Advanced: show it rather than doing nothing.
        if (!name.trim()) setAdvancedOpen(true)
        return
      }
      setScheduling(true)
      setError(null)
      try {
        const queued: QueuedSession = {
          id: crypto.randomUUID(),
          projectId: project.id,
          name: name.trim(),
          baseBranch: baseBranch || undefined,
          startupPrompt: typed,
          scheduledFor: scheduledForMs,
          createdAt: new Date().toISOString(),
        }
        await addQueuedSession(queued)
        onClose()
      } catch (err: any) {
        setError(err.message || 'Failed to schedule session')
      } finally {
        setScheduling(false)
      }
      return
    }
    if (inputMissing) {
      setShowInputError(true)
      return
    }
    if (cloud && !usesChip && !typed) return
    if (branchError) {
      setAdvancedOpen(true)
      return
    }
    const startupCommand = usesChip && selectedPrompt
      ? resolveStartupCommand(selectedPrompt.command, promptInput.trim())
      : typed || undefined
    // Not awaited: the session is set up in the background.
    void startSession({
      projectId: project.id,
      repoPath: project.repoPath,
      name: name.trim(),
      baseBranch: baseBranch.trim() || undefined,
      startupCommand,
      options: {
        branchName: branch || undefined,
        autoBranch: !branch,
        mode,
        ...(cloud
          ? {
              location: 'cloud' as const,
              ...(cloudAutoMode ? {} : { cloudAutoMode: false }),
              ...(cloudEffort ? { cloudEffort } : {}),
              ...(cloudVoice ? { cloudVoice: true } : {}),
            }
          : { localEffort: localEffort || null }),
      },
    })
    onClose()
  }

  // A dictated paste sends after it lands, so read the newest handler then.
  const submitRef = useRef(handleSubmit)
  submitRef.current = handleSubmit
  // Set by a plain paste in normal dictation, so the change it causes sends.
  const pasted = useRef(false)

  const onTaskPaste = (event: React.ClipboardEvent<HTMLTextAreaElement>) => {
    if (!dictation || scheduleEnabled) return
    const text = event.clipboardData?.getData('text').trim()
    if (!text) return
    if (smartDictation) {
      // The paste lands as usual, then sends once the clipboard shows a
      // dictation app made it. Asked now: the app puts your own clipboard back soon after.
      const box = event.currentTarget
      void isDictatedPaste()
        .then((dictated) => {
          if (dictated) void submitRef.current(undefined, box.value)
        })
        .catch(() => {})
      return
    }
    pasted.current = true
    // The input event follows in the same task; a paste that changed nothing must not linger.
    setTimeout(() => {
      pasted.current = false
    })
  }

  const onTaskChange = (event: React.ChangeEvent<HTMLTextAreaElement>) => {
    const value = event.target.value
    setTask(value)
    if (pasted.current) {
      pasted.current = false
      if (value.trim()) void submitRef.current(undefined, value)
    }
  }

  const onTaskKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    // Enter sends, Shift+Enter is a new line (as in the agent composer).
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return
    event.preventDefault()
    if (canSubmit) void handleSubmit()
  }

  const cloudOptionsSummary = `${cloudAutoMode ? 'Auto mode' : 'Default permissions'} · ${
    cloudEffort ? `${EFFORT_LABELS[cloudEffort]} effort` : 'Default effort'
  }`

  const summary = scheduleEnabled
    ? 'Scheduled · runs locally'
    : `${cloud ? 'Cloud' : 'Local'} · ${mode === 'orchestrator' ? 'Orchestrator' : 'Single branch'}${
        baseBranch ? ` · from ${baseBranch}` : ''
      }${cloud && (!cloudAutoMode || cloudEffort) ? ` · ${cloudOptionsSummary}` : ''}${cloud && cloudVoice ? ' · Voice chat' : ''}${
        !cloud && localEffort ? ` · ${EFFORT_LABELS[localEffort]} effort` : ''
      }`

  // Cloud sessions only (claude.ai's voice mode); a scheduled session runs locally.
  const voicePill =
    cloud && !scheduleEnabled ? (
      <button
        type="button"
        role="switch"
        aria-checked={cloudVoice}
        aria-label="Voice chat"
        title={
          cloudVoice
            ? 'Voice chat on: once the session starts, talk to it and hear it reply. It goes quiet (and stops listening) while you are in another session. Click to turn off'
            : 'Voice chat off: chat by text. Click to talk to the session by voice instead'
        }
        onClick={() => setCloudVoice((v) => !v)}
        data-testid="voice-chat-toggle"
        className={`inline-flex items-center gap-1 rounded-full border text-[11px] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
          cloudVoice
            ? 'border-accent/60 bg-accent/15 text-text'
            : 'border-border text-text-muted hover:border-accent/50 hover:text-text'
        }`}
        style={{ padding: '2px 8px' }}
      >
        <VoiceWave size={10} className={cloudVoice ? 'text-accent' : undefined} />
        <span className="font-medium">Voice chat</span>
      </button>
    ) : null

  const submitLabel = scheduleEnabled ? 'Schedule' : cloud ? 'Start in cloud' : 'Start'

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="New Session"
      footer={
        <div className="flex gap-3 justify-end">
          <Button type="button" variant="ghost" size="sm" onClick={onClose}>
            Cancel
          </Button>
          {/* Outside the form, so it submits by id. */}
          <Button
            type="submit"
            form={formId}
            variant="primary"
            size="sm"
            disabled={!canSubmit}
            loading={scheduling}
          >
            {submitLabel}
          </Button>
        </div>
      }
    >
      <form id={formId} onSubmit={handleSubmit} className="flex flex-col gap-4">
        {usesChip && selectedPrompt ? (
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-text">
                Startup prompt: <span className="font-medium">{selectedPrompt.label}</span>
              </p>
              <span className="flex items-center gap-2">
                {voicePill}
                <button
                  type="button"
                  onClick={() => pickChip(NONE)}
                  className="text-[11px] text-text-muted hover:text-text"
                >
                  Type a task instead
                </button>
              </span>
            </div>
            {needsInput && (
              <Input
                label={selectedPrompt.inputLabel || 'Input'}
                autoFocus
                data-autofocus
                value={promptInput}
                onChange={(e) => {
                  setPromptInput(e.target.value)
                  if (showInputError && e.target.value.trim()) setShowInputError(false)
                }}
                placeholder={selectedPrompt.inputPlaceholder}
                error={showInputError ? 'This prompt requires an input' : undefined}
              />
            )}
          </div>
        ) : (
          <div>
            <div className="flex items-center justify-between" style={{ marginBottom: 6 }}>
              <label htmlFor="session-task" className="block text-xs text-text-muted">
                Task
              </label>
              <span className="flex items-center gap-1.5">
                {voicePill}
                {!scheduleEnabled && (
                  <button
                    type="button"
                    role="switch"
                    aria-checked={dictation}
                    aria-label="Dictation mode"
                    title={
                      dictation
                        ? smartDictation
                          ? 'Dictation on (smart): when your dictation app pastes the task, the session starts straight away. Click to turn off'
                          : 'Dictation on: pasting the task starts the session straight away. Click to turn off'
                        : 'Dictation off: a pasted task waits for Enter. Click to turn on'
                    }
                    onClick={() => setDictation(!dictation)}
                    className={`inline-flex items-center gap-1 rounded-full border text-[11px] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                      dictation
                        ? 'border-accent/60 bg-accent/15 text-text'
                        : 'border-border text-text-muted hover:border-accent/50 hover:text-text'
                    }`}
                    style={{ padding: '2px 8px' }}
                  >
                    <Mic size={10} className={dictation ? 'text-accent' : undefined} />
                    <span className="font-medium">Dictation</span>
                  </button>
                )}
              </span>
            </div>
            <textarea
              id="session-task"
              autoFocus
              data-autofocus
              value={task}
              onChange={onTaskChange}
              onPaste={onTaskPaste}
              onKeyDown={onTaskKeyDown}
              placeholder={
                scheduleEnabled
                  ? 'What should the agent do when it starts?'
                  : cloud
                    ? 'What should Claude do in the cloud?'
                    : 'What should Claude do? (optional)'
              }
              rows={4}
              className="w-full bg-bg border border-border rounded-md text-xs text-text focus:outline-none focus:border-accent font-mono resize-y"
              style={{ padding: '8px 10px' }}
            />
            <p className="text-[10px] text-text-muted mt-1" data-testid="task-hint">
              {scheduleEnabled
                ? 'Sent as the first prompt when the scheduled session starts.'
                : dictation
                  ? 'Enter to start · Shift+Enter for a new line · a dictated task starts on its own'
                  : 'Enter to start · Shift+Enter for a new line'}
            </p>
          </div>
        )}

        {prompts.length > 0 && (
          <div>
            <label className="block text-xs text-text-muted mb-2">
              {scheduleEnabled ? 'Pre-fill from template (optional)' : 'Startup prompt'}
            </label>
            <div className="flex flex-wrap gap-2">
              <PromptChip label="None" active={selectedPromptId === NONE} onClick={() => pickChip(NONE)} />
              {prompts.map((p) => (
                <PromptChip
                  key={p.id}
                  label={p.label}
                  active={selectedPromptId === p.id}
                  onClick={() => pickChip(p.id)}
                />
              ))}
            </div>
          </div>
        )}

        <div className="border border-border rounded-md">
          <button
            type="button"
            aria-expanded={advancedOpen}
            aria-controls="new-session-advanced"
            onClick={() => setAdvancedOpen((v) => !v)}
            className="w-full flex items-center gap-2 text-left text-xs text-text hover:bg-bg-secondary rounded-md"
            style={{ padding: '8px 12px' }}
          >
            <ChevronRight size={10} className={`transition-transform ${advancedOpen ? 'rotate-90' : ''}`} />
            <span className="font-medium">Advanced</span>
            <span className="text-[11px] text-text-muted truncate" data-testid="new-session-summary">
              {summary}
            </span>
          </button>

          {advancedOpen && (
            <div id="new-session-advanced" className="flex flex-col gap-4 border-t border-border" style={{ padding: '12px' }}>
              {!scheduleEnabled && (
                <div>
                  <label className="block text-xs text-text-muted mb-2">Run in</label>
                  <ToggleGroup<SessionLocation>
                    options={[
                      { value: 'cloud', label: 'Cloud' },
                      { value: 'local', label: 'Local' },
                    ]}
                    value={location}
                    onChange={setLocation}
                  />
                  <p className="text-[10px] text-text-muted mt-2">
                    {location === 'cloud'
                      ? 'Runs in Claude Code on the web. The branch is pushed to GitHub; teleport it down from the Agent tab to test locally.'
                      : 'Runs on this machine in the session worktree.'}
                  </p>
                </div>
              )}

              {!scheduleEnabled && (
                <div>
                  <label className="block text-xs text-text-muted mb-2">Session type</label>
                  <ToggleGroup<SessionMode>
                    options={[
                      { value: 'single-branch', label: 'Single branch' },
                      { value: 'orchestrator', label: 'Orchestrator' },
                    ]}
                    value={mode}
                    onChange={setMode}
                  />
                  <p className="text-[10px] text-text-muted mt-2">
                    {mode === 'orchestrator'
                      ? 'Starts on the branch below but may create, switch between and push any branches the task needs.'
                      : cloud
                        ? 'Works on the branch below only and pushes nowhere else.'
                        : 'Works on the branch below in the session worktree.'}
                  </p>
                </div>
              )}

              <Input
                label="Session name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. fix-auth-bug"
                hint={scheduleEnabled ? 'Required for a scheduled session' : 'Optional: leave blank to name it from the task'}
                error={error || undefined}
              />

              {showBranch && (
                <Input
                  label="Branch"
                  value={branchInput}
                  onChange={(e) => setBranchInput(e.target.value)}
                  placeholder="Blank: feat/…, fix/… or chore/… from the task"
                  spellCheck={false}
                  autoCapitalize="off"
                  autoCorrect="off"
                  error={branchError ?? undefined}
                  hint={
                    cloud
                      ? mode === 'orchestrator'
                        ? 'Created from the base branch and pushed; the orchestrator starts on it'
                        : 'Created from the base branch and pushed; the cloud agent commits and pushes to it'
                      : mode === 'orchestrator'
                        ? 'Created from the base branch; the orchestrator starts on it'
                        : 'Created from the base branch for this session'
                  }
                />
              )}

              <BranchCombobox
                label="Base branch"
                hint="Branch to create the new session from"
                value={baseBranch}
                onChange={setBaseBranch}
                onSelect={setBaseBranch}
                branches={branches}
                loading={branchesLoading}
                placeholder="main"
              />

              {!cloud && !scheduleEnabled && (
                <div>
                  <label htmlFor="local-effort" className="block text-xs text-text-muted mb-1">
                    Model effort
                  </label>
                  <select
                    id="local-effort"
                    value={localEffort}
                    onChange={(e) => setLocalEffort(e.target.value as ClaudeEffort | '')}
                    className="bg-bg border border-border rounded-md text-xs text-text focus:outline-none focus:border-accent"
                    style={{ padding: '5px 8px' }}
                  >
                    <option value="">Default</option>
                    {CLAUDE_EFFORTS.map((level) => (
                      <option key={level} value={level}>
                        {EFFORT_LABELS[level]}
                      </option>
                    ))}
                  </select>
                  <p className="text-[10px] text-text-muted mt-1">
                    Higher effort thinks longer and uses more of your plan. Change it any time from the
                    effort pill under the Agent tab&apos;s composer.
                  </p>
                </div>
              )}

              <div>
                <label className="flex items-center gap-2 text-xs text-text cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={scheduleEnabled}
                    onChange={(e) => setScheduleEnabled(e.target.checked)}
                    className="cursor-pointer"
                  />
                  Schedule for later
                </label>
                {scheduleEnabled && (
                  <div style={{ marginTop: 8 }} className="flex flex-col gap-3">
                    <div>
                      <label className="block text-[11px] text-text-muted" style={{ marginBottom: 4 }}>
                        Run at
                      </label>
                      <div className="flex items-center flex-wrap gap-2">
                        <input
                          type="datetime-local"
                          value={scheduledForInput}
                          onChange={(e) => setScheduledForInput(e.target.value)}
                          className="bg-bg border border-border rounded-md text-xs text-text focus:outline-none focus:border-accent"
                          style={{ padding: '6px 10px' }}
                        />
                        {nextResetMs && (
                          <button
                            type="button"
                            onClick={() => setScheduledForInput(toLocalDateTimeInputValue(nextResetMs + usageResetDelayMinutes * 60_000))}
                            className="text-[11px] rounded-full border border-border text-text-muted hover:text-text hover:border-text-muted transition-colors"
                            style={{ padding: '4px 10px' }}
                            title={`Schedule for ${formatClockTime(nextResetMs + usageResetDelayMinutes * 60_000)} (next 5h reset + ${usageResetDelayMinutes}m)`}
                          >
                            Use next reset ({formatClockTime(nextResetMs + usageResetDelayMinutes * 60_000)})
                          </button>
                        )}
                      </div>
                    </div>

                    {scheduleInPast && (
                      <p className="text-[11px] text-danger">
                        Pick a time at least 30 seconds from now.
                      </p>
                    )}
                    {scheduleNeedsPrompt && !scheduleInPast && (
                      <p className="text-[11px] text-danger">
                        Scheduled sessions need a prompt — type it in the Task box.
                      </p>
                    )}
                    {!scheduleInPast && !scheduleNeedsPrompt && (
                      <p className="text-[11px] text-text-muted">
                        Worktree, branch, and agent will be created at that time.
                      </p>
                    )}
                  </div>
                )}
              </div>

              {cloud && (
                <div className="border border-border rounded-md">
                  <button
                    type="button"
                    aria-expanded={cloudOptionsOpen}
                    aria-controls="new-session-cloud-options"
                    onClick={() => setCloudOptionsOpen((v) => !v)}
                    className="w-full flex items-center gap-2 text-left text-xs text-text hover:bg-bg-secondary rounded-md"
                    style={{ padding: '6px 10px' }}
                  >
                    <ChevronRight size={10} className={`transition-transform ${cloudOptionsOpen ? 'rotate-90' : ''}`} />
                    <span className="font-medium">Cloud options</span>
                    <span className="text-[11px] text-text-muted truncate" data-testid="cloud-options-summary">
                      {cloudOptionsSummary}
                    </span>
                  </button>
                  {cloudOptionsOpen && (
                    <div
                      id="new-session-cloud-options"
                      className="flex flex-col gap-3 border-t border-border"
                      style={{ padding: '10px' }}
                    >
                      <div>
                        <label className="flex items-center gap-2 text-xs text-text cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={cloudAutoMode}
                            onChange={(e) => setCloudAutoMode(e.target.checked)}
                            className="cursor-pointer"
                          />
                          Start in auto mode
                        </label>
                        <p className="text-[10px] text-text-muted mt-1">
                          {cloudAutoMode
                            ? 'The cloud agent works hands-off, still asking before anything riskier than an edit.'
                            : 'Starts in your Claude Code on the web default permission mode.'}
                        </p>
                      </div>
                      <div>
                        <label htmlFor="cloud-effort" className="block text-xs text-text-muted mb-1">
                          Model effort
                        </label>
                        <select
                          id="cloud-effort"
                          value={cloudEffort}
                          onChange={(e) => setCloudEffort(e.target.value as ClaudeEffort | '')}
                          className="bg-bg border border-border rounded-md text-xs text-text focus:outline-none focus:border-accent"
                          style={{ padding: '5px 8px' }}
                        >
                          <option value="">Default</option>
                          {CLAUDE_EFFORTS.map((level) => (
                            <option key={level} value={level}>
                              {EFFORT_LABELS[level]}
                            </option>
                          ))}
                        </select>
                        <p className="text-[10px] text-text-muted mt-1">
                          Higher effort thinks longer and uses more of your plan.
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              )}

              <p className="text-[10px] text-text-muted">
                Defaults for Run in, Session type and local Model effort are set per project in Settings → Project Defaults.
              </p>
            </div>
          )}
        </div>

        {!scheduleEnabled && autoNamingHint && (
          <p className="text-[11px] text-text-muted" data-testid="auto-naming-hint">
            {autoNamingHint}
          </p>
        )}
      </form>
    </Dialog>
  )
}

interface PromptChipProps {
  label: string
  active: boolean
  onClick: () => void
}

function PromptChip({ label, active, onClick }: PromptChipProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`text-xs rounded-full border transition-colors ${
        active
          ? 'border-accent bg-accent/10 text-accent'
          : 'border-border text-text-muted hover:text-text hover:border-text-muted'
      }`}
      style={{ padding: '4px 10px' }}
    >
      {label}
    </button>
  )
}
