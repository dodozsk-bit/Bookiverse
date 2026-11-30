import { Info } from 'lucide-react';
import type { ActivityTone } from '../types/bookiverse';
import './UpcomingNotice.css';

interface UpcomingNoticeProps {
  title: string;
  description: string;
  tone?: ActivityTone;
}

export function UpcomingNotice({
  title,
  description,
  tone = 'sage',
}: UpcomingNoticeProps) {
  return (
    <aside
      className={`upcoming-notice upcoming-notice--${tone}`}
      aria-label={title}
    >
      <div className="upcoming-notice__icon" aria-hidden="true">
        <Info size={20} strokeWidth={2} />
      </div>
      <div className="upcoming-notice__body">
        <div className="upcoming-notice__header">
          <span className="upcoming-notice__title">{title}</span>
          <span className={`status-pill status-pill--${tone}`}>준비 중</span>
        </div>
        <p className="upcoming-notice__description">{description}</p>
      </div>
    </aside>
  );
}

