import { AlertCircle, CheckCircle2, Info, TriangleAlert, X } from 'lucide-react'
import type { ReactNode } from 'react'

type AlertKind = 'error' | 'success' | 'warning' | 'info'

const ICONS = { error: AlertCircle, success: CheckCircle2, warning: TriangleAlert, info: Info }

interface AlertProps {
  kind?: AlertKind
  children: ReactNode
  onClose?: () => void
}

/** Message box. Errors are announced to screen readers immediately (role="alert"). */
export function Alert({ kind = 'info', children, onClose }: AlertProps) {
  const Icon = ICONS[kind]
  return (
    <div className={`alert alert-${kind}`} role={kind === 'error' ? 'alert' : 'status'}>
      <Icon size={20} aria-hidden="true" style={{ flex: 'none', marginTop: 2 }} />
      <div>{children}</div>
      {onClose && (
        <button type="button" className="alert-close" onClick={onClose} aria-label="Затвори съобщението">
          <X size={18} aria-hidden="true" />
        </button>
      )}
    </div>
  )
}

export function LoadingState({ label = 'Зареждане...' }: { label?: string }) {
  return (
    <div className="state" role="status">
      <div className="spinner" aria-hidden="true" />
      <p>{label}</p>
    </div>
  )
}

interface EmptyStateProps {
  icon?: ReactNode
  title: string
  children?: ReactNode
  action?: ReactNode
}

export function EmptyState({ icon, title, children, action }: EmptyStateProps) {
  return (
    <div className="state">
      {icon}
      <h3>{title}</h3>
      {children && <p>{children}</p>}
      {action}
    </div>
  )
}

/** Error with a retry button, for pages whose main data failed to load. */
export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="state">
      <AlertCircle size={36} aria-hidden="true" style={{ color: 'var(--red)' }} />
      <h3>Нещо се обърка</h3>
      <p>{message}</p>
      {onRetry && (
        <button type="button" className="btn btn-secondary" onClick={onRetry}>
          Опитайте отново
        </button>
      )}
    </div>
  )
}
