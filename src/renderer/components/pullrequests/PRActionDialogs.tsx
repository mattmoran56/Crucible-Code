import React, { useState } from 'react'
import type { PRReviewEvent } from '../../../shared/types'
import { usePRReviewStore } from '../../stores/prReviewStore'
import { usePRStore } from '../../stores/prStore'
import { useSessionStore } from '../../stores/sessionStore'
import { Banner, Button, Dialog, Field, TextArea } from '../ui'
import type { MergeReadiness } from './mergeReadiness'

interface DialogProps {
  repoPath: string
  prNumber: number
  onClose: () => void
}

/** Approve or request changes. Stays open with what was typed when GitHub refuses. */
export function ReviewDialog({
  event,
  repoPath,
  prNumber,
  onClose,
}: DialogProps & { event: Extract<PRReviewEvent, 'APPROVE' | 'REQUEST_CHANGES'> }) {
  const submitReview = usePRReviewStore((s) => s.submitReview)
  const busy = usePRReviewStore((s) => s.reviewLoading)
  const [body, setBody] = useState('')
  const [error, setError] = useState<string>()
  const approving = event === 'APPROVE'
  const action = approving ? 'Approve' : 'Request changes'

  const submit = async () => {
    setError(undefined)
    const result = await submitReview(repoPath, prNumber, event, body.trim() || undefined)
    if (result.ok) onClose()
    else setError(result.error)
  }

  return (
    <Dialog
      open
      onClose={onClose}
      title={approving ? `Approve #${prNumber}` : `Request changes on #${prNumber}`}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          {/* GitHub rejects a request for changes that doesn't say which. */}
          <Button loading={busy} disabled={!approving && !body.trim()} onClick={() => void submit()}>
            {action}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <Field label={approving ? 'Comment (optional)' : 'What needs to change'}>
          {(ids) => <TextArea {...ids} value={body} onChange={(e) => setBody(e.target.value)} rows={5} autoFocus />}
        </Field>
        {error ? (
          <Banner tone="danger" role="alert">
            {error}
          </Banner>
        ) : null}
      </div>
    </Dialog>
  )
}

export function MergeDialog({
  baseBranch,
  readiness,
  repoPath,
  prNumber,
  onClose,
}: DialogProps & { baseBranch: string | undefined; readiness: MergeReadiness }) {
  const merge = usePRReviewStore((s) => s.merge)
  const busy = usePRReviewStore((s) => s.mergeLoading)
  const [error, setError] = useState<string>()

  const submit = async () => {
    setError(undefined)
    const result = await merge(repoPath, prNumber, 'merge')
    if (!result.ok) {
      setError(result.error)
      return
    }
    onClose()
    if (baseBranch) {
      // The merge is done either way; this only brings the local branch up to date.
      await window.api.git.fetchAndPull(repoPath, baseBranch).catch(() => {})
    }
    await useSessionStore.getState().clearActiveContext()
    void usePRStore.getState().loadPRs(repoPath)
  }

  return (
    <Dialog
      open
      onClose={onClose}
      title="Merge pull request"
      description={`Creates a merge commit${baseBranch ? ` on ${baseBranch}` : ''} for #${prNumber} and deletes the source branch.`}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button loading={busy} onClick={() => void submit()}>
            Merge pull request
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3 empty:hidden">
        {readiness.blockers.length > 0 ? (
          <Banner tone="warning">
            Not ready yet: {readiness.blockers.map((b) => b.text).join(' · ')}
          </Banner>
        ) : null}
        {error ? (
          <Banner tone="danger" role="alert">
            {error}
          </Banner>
        ) : null}
      </div>
    </Dialog>
  )
}
