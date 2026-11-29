import { useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { CheckCircle2, XCircle } from 'lucide-react'
import { cx } from './ui'

interface Toast {
  id: number
  tone: 'success' | 'error'
  message: string
}

// Tiny global store: toast.success('…') can be called from anywhere, including mutation callbacks.
let toasts: Toast[] = []
let nextId = 1
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

function push(tone: Toast['tone'], message: string) {
  const id = nextId++
  toasts = [...toasts, { id, tone, message }]
  emit()
  setTimeout(() => {
    toasts = toasts.filter((t) => t.id !== id)
    emit()
  }, tone === 'error' ? 6000 : 3500)
}

export const toast = {
  success: (message: string) => push('success', message),
  error: (message: string) => push('error', message),
}

export function Toaster() {
  const items = useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => toasts,
  )
  return createPortal(
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-[60] flex print:hidden flex-col items-center gap-2 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:items-end">
      {items.map((t) => (
        <div
          key={t.id}
          role={t.tone === 'error' ? 'alert' : 'status'}
          className={cx(
            'pointer-events-auto flex w-full max-w-sm animate-pop-in items-start gap-2.5 rounded-lg border px-4 py-3 text-[0.95rem] shadow-lg',
            t.tone === 'success'
              ? 'border-emerald-200 bg-white text-slate-800 dark:border-emerald-900 dark:bg-slate-900 dark:text-slate-100'
              : 'border-rose-200 bg-white text-slate-800 dark:border-rose-900 dark:bg-slate-900 dark:text-slate-100',
          )}
        >
          {t.tone === 'success' ? <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-emerald-600" /> : <XCircle className="mt-0.5 size-5 shrink-0 text-rose-600" />}
          <span>{t.message}</span>
        </div>
      ))}
    </div>,
    document.body,
  )
}
