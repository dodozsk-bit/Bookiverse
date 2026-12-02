import { BookOpen, Bot, MessageCircle } from 'lucide-react';
import type { ReadingStats } from '../types/bookiverse';
import './ReadingStatsGrid.css';

interface ReadingStatsGridProps {
  stats: Partial<Record<keyof ReadingStats, number | null>>;
  home?: boolean;
}

export function ReadingStatsGrid({ stats, home = false }: ReadingStatsGridProps) {
  const items = [
    {
      id: 'books',
      label: home ? '기록한 책' : '읽은 책',
      value: stats.booksRead,
      unit: '권',
      icon: BookOpen,
      tone: 'beige',
    },
    {
      id: 'chatbots',
      label: '만든 챗봇',
      value: stats.chatbotsCreated,
      unit: '개',
      icon: Bot,
      tone: 'sage',
    },
    {
      id: 'chats',
      label: home ? '인물과의 대화' : '나눈 대화',
      value: stats.conversationsCount,
      unit: home ? '세션' : '회',
      icon: MessageCircle,
      tone: 'lavender',
    },
  ] as const;

  return (
    <div className="reading-stats-grid">
      {items.map((item) => {
        const Icon = item.icon;
        return (
          <div key={item.id} className="reading-stat-card surface-card">
            <span
              className={`reading-stat-card__icon reading-stat-card__icon--${item.tone}`}
              aria-hidden="true"
            >
              <Icon size={22} strokeWidth={2} />
            </span>
            <div className="reading-stat-card__meta">
              <span className="reading-stat-card__label">{item.label}</span>
              <p className="reading-stat-card__value">
                {item.value === undefined ? <span>불러오는 중…</span>
                  : item.value === null ? <span>조회 실패</span>
                  : <><strong>{item.value}</strong><span>{item.unit}</span></>}
              </p>
            </div>
          </div>
        );
      })}
    </div>
  );
}

