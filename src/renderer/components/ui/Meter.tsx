import React from 'react'
import { cn } from '../../lib/cn'

export type MeterTone = 'accent' | 'warning' | 'danger' | 'success'

/** How worrying a used percentage is. Shared by every limit the app shows. */
export const usageTone = (percent: number): MeterTone =>
  percent >= 85 ? 'danger' : percent >= 60 ? 'warning' : 'accent'

const FILL: Record<MeterTone, string> = {
  accent: 'bg-accent',
  warning: 'bg-warning',
  danger: 'bg-danger',
  success: 'bg-success',
}

interface MeterProps {
  /** 0-100. */
  value: number
  label: string
  tone?: MeterTone
  className?: string
}

/** The bar alone. Pair it with the number: colour is never the only signal. */
export function Meter({ value, label, tone = 'accent', className }: MeterProps) {
  const percent = Math.min(100, Math.max(0, value))
  return (
    <div
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(percent)}
      className={cn('h-1.5 w-full overflow-hidden rounded-full bg-bg-tertiary', className)}
    >
      <div
        className={cn('h-full rounded-full transition-[width]', FILL[tone])}
        style={{ width: `${percent}%` }}
      />
    </div>
  )
}
