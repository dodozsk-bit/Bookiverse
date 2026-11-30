import { useState } from 'react';
import {
  BookMarked,
  Bot,
  Calendar,
  LibraryBig,
  PenLine,
  Plus,
  Sprout,
  Star,
} from 'lucide-react';
import { EmptyState } from '../components/EmptyState';
import { PageHeader } from '../components/PageHeader';
import { TabBar, type TabOption } from '../components/TabBar';
import { UpcomingNotice } from '../components/UpcomingNotice';
import './LibraryPage.css';

type LibraryTab = 'mine' | 'friends';

const LIBRARY_TABS: TabOption<LibraryTab>[] = [
  { id: 'mine', label: '나의 서재' },
  { id: 'friends', label: '친구들의 서재' },
];

const PLANNED_RECORD_FIELDS = [
  { label: '책 제목', icon: BookMarked },
  { label: '책 표지', icon: LibraryBig },
  { label: '읽은 날짜', icon: Calendar },
  { label: '별점', icon: Star },
  { label: '인상 깊었던 내용 및 감상', icon: PenLine },
  { label: '해당 책과 관련하여 제작한 등장인물 챗봇', icon: Bot },
] as const;

export function LibraryPage() {
  const [activeTab, setActiveTab] = useState<LibraryTab>('mine');

  return (
    <div className="page-stack">
      <PageHeader
        title="우리들의 서재"
        description="나의 독서 경험을 기록하고 친구들이 읽은 책을 만나 보세요."
        badgeText="디지털 책장 · 기록 기능 준비 중"
        actions={
          activeTab === 'mine' ? (
            <button
              type="button"
              className="btn btn-upcoming"
              disabled
              title="독서 기록 등록 기능은 다음 단계에서 연결될 예정입니다."
            >
              <Plus size={18} aria-hidden="true" />
              <span>책 추가하기 (준비 중)</span>
            </button>
          ) : undefined
        }
      />

      <UpcomingNotice
        tone="beige"
        title="독서 기록 저장 및 친구 서재 공유 기능을 준비하고 있어요"
        description="데이터베이스 연결 후에는 읽은 책의 표지가 아래 디지털 책장에 한 권씩 차곡차곡 진열됩니다."
      />

      <div className="library-toolbar">
        <TabBar
          tabs={LIBRARY_TABS}
          activeTab={activeTab}
          onChange={setActiveTab}
          ariaLabel="서재 분류"
        />
        {activeTab === 'mine' && (
          <p className="library-toolbar__hint">
            &lsquo;책 추가하기&rsquo; 버튼은 다음 단계에서 활성화됩니다.
          </p>
        )}
      </div>

      {/* Digital Bookshelf Display */}
      <section
        className="bookshelf-stage surface-card"
        aria-label={
          activeTab === 'mine' ? '나의 디지털 책장' : '친구들의 디지털 책장'
        }
      >
        <div className="bookshelf-stage__top">
          <div className="bookshelf-stage__label">
            <Sprout size={18} aria-hidden="true" />
            <span>
              {activeTab === 'mine' ? '나의 서재 책장' : '친구들의 서재 책장'}
            </span>
          </div>
          <span className="status-pill status-pill--beige">0권 진열됨</span>
        </div>

        <div className="bookshelf-wall">
          <EmptyState
            icon={LibraryBig}
            tone="beige"
            statusLabel="빈 책장 · 준비 중"
            title={
              activeTab === 'mine'
                ? '아직 책장에 꽂힌 책이 없어요'
                : '아직 친구들의 독서 기록이 없어요'
            }
            description={
              activeTab === 'mine'
                ? '책 추가하기 기능이 열리면 내가 읽은 책 표지와 감상평을 따뜻한 디지털 책장에 진열할 수 있어요.'
                : '학급 친구들이 읽은 책과 감상평을 공유하면 서로의 책장을 둘러보며 새로운 책을 발견할 수 있어요.'
            }
            action={
              activeTab === 'mine' ? (
                <button type="button" className="btn btn-upcoming" disabled>
                  <Plus size={17} aria-hidden="true" />
                  <span>책 추가하기 (준비 중)</span>
                </button>
              ) : undefined
            }
          />
          <div className="bookshelf-ledge" aria-hidden="true" />
        </div>
      </section>

      <section
        className="library-fields surface-card"
        aria-labelledby="library-fields-heading"
      >
        <div className="library-fields__header">
          <h2 id="library-fields-heading" className="section-heading">
            앞으로 서재에 담길 독서 기록
          </h2>
          <span className="status-pill status-pill--sage">저장 예정 항목</span>
        </div>

        <ul className="library-fields__grid">
          {PLANNED_RECORD_FIELDS.map((field) => {
            const Icon = field.icon;
            return (
              <li key={field.label} className="library-field-chip">
                <span className="library-field-chip__icon" aria-hidden="true">
                  <Icon size={17} />
                </span>
                <span>{field.label}</span>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}

