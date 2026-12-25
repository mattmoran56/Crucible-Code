import React from 'react'
import { cn } from '../../lib/cn'

interface Props {
  login: string
  size?: number
  title?: string
  ringClassName?: string
}

export function Avatar({ login, size = 20, title, ringClassName }: Props) {
  const initials = login.slice(0, 2).toUpperCase()
  const fontSize = Math.max(8, Math.round(size * 0.5))
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-full bg-bg-tertiary font-semibold text-text',
        ringClassName
      )}
      style={{ width: size, height: size, fontSize }}
      title={title ?? login}
    >
      {initials}
    </span>
  )
}
