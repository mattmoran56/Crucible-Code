import React from 'react'
import { absoluteTime, timeAgo } from '../../lib/time'
import { cn } from '../../lib/cn'
import { Avatar } from '../ui'

/** Who wrote something and when. The top of the description, comments and thread replies alike. */
export function CommentHeader({
  author,
  createdAt,
  verb,
  className,
}: {
  author: string
  createdAt: string
  /** Before the time: "opened". */
  verb?: string
  className?: string
}) {
  return (
    <div className={cn('flex items-center gap-2 text-sm', className)}>
      <Avatar login={author} size={18} />
      <span className="truncate font-medium text-text">{author}</span>
      <time dateTime={createdAt} title={absoluteTime(createdAt)} className="shrink-0 text-xs text-text-muted">
        {verb ? `${verb} ` : ''}
        {timeAgo(createdAt)}
      </time>
    </div>
  )
}
