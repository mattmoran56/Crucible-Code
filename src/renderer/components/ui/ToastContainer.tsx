import React from 'react'
import { useToastStore, type ToastType } from '../../stores/toastStore'
import { cn } from '../../lib/cn'
import { CloseIcon, ErrorIcon, InfoIcon, SuccessIcon, WarningIcon, type IconComponent } from './icons'

const LOOK: Record<ToastType, { Icon: IconComponent; icon: string }> = {
  error: { Icon: ErrorIcon, icon: 'text-danger' },
  warning: { Icon: WarningIcon, icon: 'text-warning' },
  success: { Icon: SuccessIcon, icon: 'text-success' },
  info: { Icon: InfoIcon, icon: 'text-accent' },
}

/** Passing messages. Top right, clear of the composer and its Send button. */
export function ToastContainer() {
  const { toasts, removeToast } = useToastStore()
  if (toasts.length === 0) return null

  return (
    <div className="fixed right-14 top-12 z-toast flex w-80 flex-col gap-2">
      {toasts.map((toast) => {
        const { Icon, icon } = LOOK[toast.type]
        return (
          <div
            key={toast.id}
            role={toast.type === 'error' ? 'alert' : 'status'}
            data-type={toast.type}
            className="flex animate-pop items-start gap-2 rounded-md border border-border bg-bg-secondary py-2 pl-3 pr-2 text-sm text-text shadow-popover"
          >
            <Icon className={cn('mt-0.5', icon)} />
            <span className="min-w-0 flex-1 break-words">{toast.message}</span>
            <button
              type="button"
              aria-label="Dismiss"
              onClick={() => removeToast(toast.id)}
              className="mt-0.5 shrink-0 rounded-sm p-0.5 text-text-muted transition-colors hover:text-text focus-ring"
            >
              <CloseIcon size={12} />
            </button>
          </div>
        )
      })}
    </div>
  )
}
