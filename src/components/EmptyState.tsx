import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import type { ActivityTone } from '../types/bookiverse';
import './EmptyState.css';

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description: string;
  tone?: ActivityTone;
  statusLabel?: string;
  action?: ReactNode;
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  tone = 'sage',
  statusLabel,
  action,
}: EmptyStateProps) {
  return (
    <div className="empty-state surface-card">
      <div className={`empty-state__icon empty-state__icon--${tone}`}>
        <Icon size={30} strokeWidth={1.9} aria-hidden="true" />
      </div>
      {statusLabel && (
        <span className={`status-pill status-pill--${tone}`}>{statusLabel}</span>
      )}
      <h2 className="empty-state__title">{title}</h2>
      <p className="empty-state__description">{description}</p>
      {action && <div className="empty-state__action">{action}</div>}
    </div>
  );
}

