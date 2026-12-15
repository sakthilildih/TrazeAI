import { useSyncExternalStore } from 'react'

export interface Toast {
  id: number
  tone: 'safe' | 'violation' | 'warning' | 'info' | 'sim'
  title: string
  body?: string
}

let toasts: Toast[] = []
let nextId = 1
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

export function pushToast(t: Omit<Toast, 'id'>, ms = 4200) {
  const toast = { ...t, id: nextId++ }
  toasts = [...toasts.slice(-3), toast]
  emit()
  window.setTimeout(() => dismissToast(toast.id), ms)
}

export function dismissToast(id: number) {
  toasts = toasts.filter((t) => t.id !== id)
  emit()
}

export function useToasts(): Toast[] {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => toasts,
    () => toasts,
  )
}
