import React, { useEffect, useMemo } from 'react'
import type { PRReviewThread } from '../../../shared/types'
import { usePRReviewStore } from '../../stores/prReviewStore'
import { FileName } from '../files'
import { Badge, Card, Pressable } from '../ui'
import { CommentHeader } from './CommentHeader'
import { InlineThread, lineLabel } from './InlineThread'
import { MergeReadinessCard } from './MergeReadinessCard'
import { PRMarkdown } from './PRMarkdown'
import { useActivePR, usePRActions } from './useActivePR'

function CommentCard({
  author,
  createdAt,
  verb,
  body,
}: {
  author: string
  createdAt: string
  verb?: string
  body: string
}) {
  return (
    <Card className="flex flex-col gap-1 px-3 py-2">
      <CommentHeader author={author} createdAt={createdAt} verb={verb} />
      {body.trim() ? <PRMarkdown body={body} /> : <p className="py-1 text-sm text-text-muted">No description</p>}
    </Card>
  )
}

function Heading({ children }: { children: React.ReactNode }) {
  return <h3 className="flex items-center gap-2 text-sm font-semibold text-text">{children}</h3>
}

/** Threads by file, in line order. */
function threadsByFile(threads: PRReviewThread[]): Array<[string, PRReviewThread[]]> {
  const byPath = new Map<string, PRReviewThread[]>()
  for (const thread of threads) byPath.set(thread.path, [...(byPath.get(thread.path) ?? []), thread])
  return [...byPath]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([path, list]) => [path, list.sort((a, b) => (a.line ?? 0) - (b.line ?? 0))])
}

/** Can it merge, what is it, and what has been said about it. */
export function PRConversationTab() {
  const { project, pr } = useActivePR()
  const actions = usePRActions()
  const repoPath = project?.repoPath
  const { detail, conversationComments, reviewThreads, loadCollaborators, setActiveTab, setCommentFilter, selectCommit, selectFile } =
    usePRReviewStore()

  useEffect(() => {
    if (repoPath) void loadCollaborators(repoPath)
  }, [repoPath, loadCollaborators])

  const groups = useMemo(() => threadsByFile(reviewThreads), [reviewThreads])
  const unresolved = reviewThreads.filter((t) => !t.isResolved).length

  const openFile = async (path: string) => {
    if (repoPath) await selectCommit(repoPath, null)
    setCommentFilter('all')
    selectFile(path)
    setActiveTab('files')
  }

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="flex max-w-[860px] flex-col gap-4 p-4">
        {repoPath ? <MergeReadinessCard repoPath={repoPath} pr={pr} /> : null}
        {detail ? (
          <CommentCard author={detail.author} createdAt={detail.createdAt} verb="opened this" body={detail.body} />
        ) : null}

        {conversationComments.length > 0 ? (
          <section className="flex flex-col gap-2">
            <Heading>Comments ({conversationComments.length})</Heading>
            {conversationComments.map((c) => (
              <CommentCard key={c.id} author={c.author} createdAt={c.createdAt} body={c.body} />
            ))}
          </section>
        ) : null}

        {groups.length > 0 ? (
          <section className="flex flex-col gap-3">
            <Heading>
              Review comments ({reviewThreads.length})
              {unresolved > 0 ? <Badge tone="warning">{unresolved} unresolved</Badge> : null}
            </Heading>
            {groups.map(([path, threads]) => (
              <section key={path} aria-label={path} className="flex flex-col gap-1.5">
                <Pressable
                  className="flex max-w-full self-start text-sm hover:underline"
                  title="Open in the Files tab"
                  onClick={() => void openFile(path)}
                >
                  <FileName path={path} />
                </Pressable>
                {threads.map((thread) => (
                  <InlineThread
                    key={thread.id}
                    thread={thread}
                    className="m-0 max-w-none"
                    title={<span>{lineLabel(thread)}</span>}
                    onReply={actions?.reply}
                    onResolve={actions?.resolve}
                    onUnresolve={actions?.unresolve}
                  />
                ))}
              </section>
            ))}
          </section>
        ) : null}

        {conversationComments.length === 0 && groups.length === 0 ? (
          <p className="text-sm text-text-muted">No comments yet</p>
        ) : null}
      </div>
    </div>
  )
}
