import { useCallback, useEffect, useRef, useState } from 'react'
import { ToastContext } from '@/lib/toast'

const LIFETIME_MS = 5000
const EXIT_MS = 220

const ICONS = {
  error: <path d="M8 4.5V8.5M8 11h.01" strokeLinecap="round" />,
  success: <path d="M4.5 8.2L7 10.5L11.5 5.5" strokeLinecap="round" strokeLinejoin="round" />,
  info: <path d="M8 7.5V11M8 5h.01" strokeLinecap="round" />,
}

let nextToastId = 0

function Toast({ toast, onDismiss }) {
  const [paused, setPaused] = useState(false)
  const remaining = useRef(LIFETIME_MS)
  const startedAt = useRef(0)

  useEffect(() => {
    if (paused || toast.leaving) return
    startedAt.current = Date.now()
    const timer = setTimeout(() => onDismiss(toast.id), remaining.current)
    return () => {
      clearTimeout(timer)
      remaining.current -= Date.now() - startedAt.current
    }
  }, [paused, toast.id, toast.leaving, onDismiss])

  return (
    <li
      className={`toast tone-${toast.tone}${toast.leaving ? ' is-leaving' : ''}`}
      role={toast.tone === 'error' ? 'alert' : 'status'}
      onPointerEnter={() => setPaused(true)}
      onPointerLeave={() => setPaused(false)}
    >
      <span className="toast-icon" aria-hidden="true">
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8">
          {ICONS[toast.tone]}
        </svg>
      </span>
      <div className="toast-body">
        <strong>{toast.title}</strong>
        {toast.description && <p>{toast.description}</p>}
      </div>
      <button type="button" className="toast-close" aria-label="Dismiss" onClick={() => onDismiss(toast.id)}>
        <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
          <path d="M1.5 1.5L8.5 8.5M8.5 1.5L1.5 8.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      </button>
      {!toast.leaving && <span className={`toast-timer${paused ? ' is-paused' : ''}`} aria-hidden="true" />}
    </li>
  )
}

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])

  const dismiss = useCallback((id) => {
    setToasts((current) => current.map((toast) => (toast.id === id ? { ...toast, leaving: true } : toast)))
    setTimeout(() => setToasts((current) => current.filter((toast) => toast.id !== id)), EXIT_MS)
  }, [])

  const show = useCallback(({ tone = 'info', title, description = '' }) => {
    setToasts((current) => {
      const withoutDuplicate = current.filter((toast) => toast.title !== title || toast.leaving)
      return [...withoutDuplicate, { id: ++nextToastId, tone, title, description, leaving: false }].slice(-3)
    })
  }, [])

  return (
    <ToastContext.Provider value={show}>
      {children}
      <ol className="toaster" aria-label="Notifications">
        {toasts.map((toast) => (
          <Toast key={toast.id} toast={toast} onDismiss={dismiss} />
        ))}
      </ol>
    </ToastContext.Provider>
  )
}
