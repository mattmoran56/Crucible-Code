import { create } from 'zustand'

export type ToastType = 'error' | 'warning' | 'success' | 'info'

export interface Toast {
  id: string
  type: ToastType
  message: string
}

interface ToastState {
  toasts: Toast[]
  addToast: (type: ToastType, message: string) => void
  removeToast: (id: string) => void
}

export const useToastStore = create<ToastState>((set, get) => ({
  toasts: [],

  addToast: (type, message) => {
    // Something that keeps failing (a poll) must not stack the same error.
    if (get().toasts.some((t) => t.type === type && t.message === message)) return
    const id = crypto.randomUUID()
    set({ toasts: [...get().toasts, { id, type, message }] })
    // An error stays until dismissed: it may be the only trace of what failed.
    if (type === 'error') return
    setTimeout(() => {
      set({ toasts: get().toasts.filter((t) => t.id !== id) })
    }, 5000)
  },

  removeToast: (id) => {
    set({ toasts: get().toasts.filter((t) => t.id !== id) })
  },
}))
