import type { ReactNode } from 'react';
import { Clock3 } from 'lucide-react';
import './PageHeader.css';

interface PageHeaderProps {
  title: string;
  description: string;
  badgeText?: string;
  actions?: ReactNode;
}

export function PageHeader({
  title,
  description,
  badgeText,
  actions,
}: PageHeaderProps) {
  return (
    <header className="page-header">
      <div className="page-header__content">
        {badgeText && (
          <span className="status-pill status-pill--sage page-header__badge">
            <Clock3 size={14} aria-hidden="true" />
            {badgeText}
          </span>
        )}
        <h1 className="page-header__title">{title}</h1>
        <p className="page-header__description">{description}</p>
      </div>
      {actions && <div className="page-header__actions">{actions}</div>}
    </header>
  );
}

