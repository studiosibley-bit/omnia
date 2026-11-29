import { X } from 'lucide-react'
import { useEffect } from 'react'
import { create } from 'zustand'
import styles from './toast.module.css'

/* A minimal toast system: one message at a time, optional action, auto-dismiss. */

interface ToastState {
  message: string | null
  tone: 'info' | 'error'
  action?: { label: string; run: () => void }
  key: number
  show: (message: string, opts?: { tone?: 'info' | 'error'; action?: ToastState['action'] }) => void
  dismiss: () => void
}

export const useToast = create<ToastState>()((set) => ({
  message: null,
  tone: 'info',
  key: 0,
  show: (message, opts) =>
    set((s) => ({ message, tone: opts?.tone ?? 'info', action: opts?.action, key: s.key + 1 })),
  dismiss: () => set({ message: null, action: undefined }),
}))

export const toast = (...args: Parameters<ToastState['show']>) => useToast.getState().show(...args)

export function Toaster() {
  const { message, tone, action, key, dismiss } = useToast()

  useEffect(() => {
    if (!message) return
    const t = setTimeout(dismiss, tone === 'error' ? 7000 : 4500)
    return () => clearTimeout(t)
  }, [message, key, tone, dismiss])

  return (
    <div className={styles.region} role="status" aria-live="polite">
      {message && (
        <div key={key} className={`${styles.toast} ${tone === 'error' ? styles.error : ''}`}>
          <span>{message}</span>
          {action && (
            <button
              type="button"
              className={styles.action}
              onClick={() => {
                action.run()
                dismiss()
              }}
            >
              {action.label}
            </button>
          )}
          <button type="button" className={styles.close} onClick={dismiss} aria-label="Dismiss">
            <X size={14} />
          </button>
        </div>
      )}
    </div>
  )
}
