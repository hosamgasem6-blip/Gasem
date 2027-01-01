import type { ReactNode } from 'react'
import { X } from 'lucide-react'
import type { ContainerStatus, PaymentStatus, RentalStatus } from '../types/models'
import {
  CONTAINER_STATUS_LABELS,
  PAYMENT_STATUS_LABELS,
  RENTAL_STATUS_LABELS,
} from '../types/models'

export function Modal({
  title,
  onClose,
  children,
  footer,
  wide,
}: {
  title: string
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
  wide?: boolean
}) {
  return (
    <div className="modal-overlay" onClick={onClose} role="dialog" aria-modal="true">
      <div
        className={`modal-panel ${wide ? 'wide' : ''}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header no-print">
          <h3 className="modal-title">{title}</h3>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="إغلاق">
            <X size={18} />
          </button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-footer no-print">{footer}</div>}
      </div>
    </div>
  )
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: ReactNode
  title: string
  description?: string
  action?: ReactNode
}) {
  return (
    <div className="empty-state">
      <div className="empty-state-icon">{icon}</div>
      <div style={{ fontWeight: 700, color: 'var(--text-primary)', fontSize: 15 }}>{title}</div>
      {description && <div style={{ maxWidth: 420, fontSize: 13 }}>{description}</div>}
      {action}
    </div>
  )
}

export function ContainerStatusBadge({ status }: { status: ContainerStatus }) {
  const cls =
    status === 'available'
      ? 'badge-success'
      : status === 'rented'
        ? 'badge-warning'
        : status === 'maintenance'
          ? 'badge-danger'
          : 'badge-neutral'
  return <span className={`badge ${cls}`}>{CONTAINER_STATUS_LABELS[status]}</span>
}

export function RentalStatusBadge({ status }: { status: RentalStatus }) {
  const cls =
    status === 'active'
      ? 'badge-info'
      : status === 'pending_pickup'
        ? 'badge-warning'
        : status === 'completed'
          ? 'badge-success'
          : 'badge-neutral'
  return <span className={`badge ${cls}`}>{RENTAL_STATUS_LABELS[status]}</span>
}

export function PaymentStatusBadge({ status }: { status: PaymentStatus }) {
  const cls =
    status === 'paid'
      ? 'badge-success'
      : status === 'partial'
        ? 'badge-warning'
        : status === 'unpaid'
          ? 'badge-danger'
          : 'badge-neutral'
  return <span className={`badge ${cls}`}>{PAYMENT_STATUS_LABELS[status]}</span>
}
