import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BookOpen,
  Bot,
  MessageCircle,
  MessagesSquare,
  UserRound,
  WandSparkles,
} from 'lucide-react';
import { EmptyState } from '../components/EmptyState';
import { PageHeader } from '../components/PageHeader';
import { TabBar, type TabOption } from '../components/TabBar';
import { UpcomingNotice } from '../components/UpcomingNotice';
import './ChatWithCharactersPage.css';

type ChatGalleryTab = 'all' | 'mine' | 'friends';

const CHAT_TABS: TabOption<ChatGalleryTab>[] = [
  { id: 'all', label: '전체 챗봇' },
  { id: 'mine', label: '내가 만든 챗봇' },
  { id: 'friends', label: '친구들이 만든 챗봇' },
];

const EMPTY_TAB_COPY: Record<
  ChatGalleryTab,
  { title: string; description: string }
> = {
  all: {
    title: '아직 등록된 등장인물 챗봇이 없어요',
    description:
      '데이터베이스와 챗봇 생성 기능이 연결되면 내가 만든 챗봇과 친구들이 공유한 챗봇이 이곳에 카드로 모여요.',
  },
  mine: {
    title: '내가 만든 등장인물 챗봇이 아직 없어요',
    description:
      '책 속 인물을 내 관점으로 해석해 나만의 챗봇을 만들면 이곳에서 바로 다시 만나고 대화할 수 있어요.',
  },
  friends: {
    title: '친구들이 만든 챗봇을 불러오는 중이 아니에요',
    description:
      '학급 연결이 완료되면 같은 작품 속 등장인물을 서로 다르게 해석한 친구들의 챗봇을 탐색할 수 있어요.',
  },
};

export function ChatWithCharactersPage() {
  const [activeTab, setActiveTab] = useState<ChatGalleryTab>('all');
  const emptyCopy = EMPTY_TAB_COPY[activeTab];

  return (
    <div className="page-stack">
      <PageHeader
        title="책 속 등장인물 만나기"
        description="나와 친구들이 만든 등장인물 챗봇과 대화하며 책 속 이야기를 더 깊이 탐색해 보세요."
        badgeText="갤러리 · AI 대화 준비 중"
        actions={
          <Link to="/create" className="btn btn-soft-sage">
            <WandSparkles size={18} aria-hidden="true" />
            <span>챗봇 만들기 보기</span>
          </Link>
        }
      />

      <UpcomingNotice
        tone="lavender"
        title="챗봇 대화 및 갤러리 연동을 준비하고 있어요"
        description="현재 단계에서는 탭 전환과 갤러리 기본 레이아웃, 빈 상태 화면을 먼저 확인할 수 있습니다."
      />

      <div className="chat-gallery-controls">
        <TabBar
          tabs={CHAT_TABS}
          activeTab={activeTab}
          onChange={setActiveTab}
          ariaLabel="챗봇 목록 분류"
        />
      </div>

      <section aria-label="챗봇 목록">
        <EmptyState
          icon={MessagesSquare}
          tone="lavender"
          statusLabel="빈 상태 · 준비 중"
          title={emptyCopy.title}
          description={emptyCopy.description}
          action={
            <Link to="/create" className="btn btn-secondary">
              <WandSparkles size={17} aria-hidden="true" />
              <span>챗봇 만들기 화면 살펴보기</span>
            </Link>
          }
        />
      </section>

      <section
        className="card-blueprint surface-card"
        aria-labelledby="card-blueprint-heading"
      >
        <div className="card-blueprint__header">
          <div>
            <h2 id="card-blueprint-heading" className="section-heading">
              챗봇 카드 구성 미리보기
            </h2>
            <p className="card-blueprint__subtext">
              기능이 연결되면 갤러리 카드 하나에 아래 정보가 담길 예정이에요.
            </p>
          </div>
          <span className="status-pill status-pill--lavender">
            가상 예시 · 준비 중
          </span>
        </div>

        <div className="card-blueprint__grid">
          <article className="character-card-preview">
            <div className="character-card-preview__top">
              <div
                className="character-card-preview__avatar"
                aria-hidden="true"
              >
                <Bot size={26} />
              </div>
              <div className="character-card-preview__identity">
                <span className="status-pill status-pill--sage">
                  등장인물 프로필 이미지
                </span>
                <h3 className="character-card-preview__name">
                  등장인물 이름 (예시)
                </h3>
                <p className="character-card-preview__book">
                  <BookOpen size={14} aria-hidden="true" />
                  <span>책 제목이 표시됩니다</span>
                </p>
              </div>
            </div>

            <p className="character-card-preview__intro">
              학생이 직접 해석한 등장인물의 성격, 말투, 생각을 담은 짧은 소개 글이
              이 영역에 표시됩니다.
            </p>

            <div className="character-card-preview__footer">
              <span className="character-card-preview__creator">
                <UserRound size={14} aria-hidden="true" />
                <span>제작자 닉네임</span>
              </span>
              <button type="button" className="btn btn-upcoming" disabled>
                <MessageCircle size={16} aria-hidden="true" />
                <span>대화하기 (준비 중)</span>
              </button>
            </div>
          </article>

          <div className="card-blueprint__checklist">
            <h3 className="card-blueprint__list-title">카드에 포함될 항목</h3>
            <ul className="card-blueprint__list">
              <li>등장인물 프로필 이미지</li>
              <li>등장인물 이름</li>
              <li>책 제목</li>
              <li>제작자 닉네임</li>
              <li>등장인물 소개</li>
              <li>대화하기 버튼</li>
            </ul>
          </div>
        </div>
      </section>
    </div>
  );
}

