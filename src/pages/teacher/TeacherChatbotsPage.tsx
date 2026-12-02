import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { BookOpen, Bot, MessageCircle, Search, UserRound } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { fetchTeacherClassChatbots } from '../../services/teacherService';
import { EmptyState } from '../../components/EmptyState';
import { PageHeader } from '../../components/PageHeader';
import { TabBar, type TabOption } from '../../components/TabBar';
import { formatTeacherDateTime } from '../../components/teacher/teacherFormat';
import {
  TeacherClassSelector,
  TeacherLoadPanel,
  TeacherNoClassGuide,
} from '../../components/teacher/TeacherShared';
import { useTeacherQuery } from '../../components/teacher/useTeacherQuery';
import '../ChatWithCharactersPage.css';

type ShareFilter = 'all' | 'shared' | 'private';
type SortOrder = 'newest' | 'sessions';

const SHARE_FILTER_TABS: TabOption<ShareFilter>[] = [
  { id: 'all', label: '전체' },
  { id: 'shared', label: '학급 공유' },
  { id: 'private', label: '비공개' },
];

function normalizeText(value: string) {
  return value.trim().normalize('NFC').toLocaleLowerCase('ko');
}

export function TeacherChatbotsPage() {
  const { userProfile } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedClassId = searchParams.get('classId') ?? undefined;
  const sort: SortOrder = searchParams.get('sort') === 'sessions' ? 'sessions' : 'newest';

  const [shareFilter, setShareFilter] = useState<ShareFilter>('all');
  const [query, setQuery] = useState('');
  const uid = userProfile?.uid;
  const { data, error, reload } = useTeacherQuery(
    uid ? `chatbots:${uid}:${requestedClassId ?? 'default'}` : null,
    () => fetchTeacherClassChatbots(uid!, requestedClassId),
  );

  const selectedClass = data?.selectedClass ?? null;
  const term = normalizeText(query);

  const filtered = (data?.chatbots ?? [])
    .filter((bot) => {
      if (shareFilter === 'shared' && !bot.isSharedInClass) return false;
      if (shareFilter === 'private' && bot.isSharedInClass) return false;
      if (!term) return true;
      return [bot.characterName, bot.bookTitle, bot.ownerNickname].some((value) =>
        normalizeText(value).includes(term),
      );
    })
    .sort((a, b) => {
      if (sort === 'sessions') {
        return b.sessionCount - a.sessionCount || b.createdAt - a.createdAt || a.id.localeCompare(b.id);
      }
      return b.createdAt - a.createdAt || a.id.localeCompare(b.id);
    });

  return (
    <div className="page-stack">
      <PageHeader
        title="챗봇 관리"
        description="담당 학급 학생들이 제작한 등장인물 챗봇(공유·비공개 포함)을 열람하고 직접 체험하거나 학급 공유를 관리해 보세요."
        actions={
          data && data.classes.length > 0 && selectedClass ? (
            <TeacherClassSelector
              classes={data.classes}
              selectedClassId={selectedClass.id}
              onChange={(nextClassId) => {
                const next = new URLSearchParams(searchParams);
                next.set('classId', nextClassId);
                setSearchParams(next, { replace: true });
              }}
            />
          ) : undefined
        }
      />

      {!data ? (
        <TeacherLoadPanel
          loadingMessage="학급 챗봇 목록을 불러오고 있어요…"
          error={error}
          onRetry={reload}
        />
      ) : !selectedClass ? (
        <TeacherNoClassGuide />
      ) : (
        <>
          <div className="chat-gallery-controls">
            <TabBar
              tabs={SHARE_FILTER_TABS}
              activeTab={shareFilter}
              onChange={setShareFilter}
              ariaLabel="챗봇 공유 상태 필터"
            />
            <div className="teacher-dashboard-actions">
              <label className="chat-gallery-search">
                <span>챗봇 검색</span>
                <span>
                  <Search size={17} aria-hidden="true" />
                  <input
                    type="search"
                    placeholder="등장인물, 책 제목, 제작 학생"
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                  />
                </span>
              </label>
              <label className="teacher-class-select">
                <span>정렬</span>
                <select
                  value={sort}
                  aria-label="챗봇 정렬 기준"
                  onChange={(event) => {
                    const next = new URLSearchParams(searchParams);
                    if (event.target.value === 'sessions') next.set('sort', 'sessions');
                    else next.delete('sort');
                    setSearchParams(next, { replace: true });
                  }}
                >
                  <option value="newest">최신 제작순</option>
                  <option value="sessions">대화 횟수순</option>
                </select>
              </label>
            </div>
          </div>

          {data.chatbots.length === 0 ? (
            <EmptyState
              icon={Bot}
              tone="lavender"
              title="아직 이 학급 학생이 제작한 챗봇이 없어요"
              description="학생들이 책 속 등장인물 챗봇을 만들면 공유 여부와 관계없이 이곳에서 모두 살펴볼 수 있어요."
            />
          ) : filtered.length === 0 ? (
            <EmptyState
              icon={Search}
              tone="lavender"
              title="검색 조건에 맞는 챗봇이 없어요"
              description="검색어나 공유 상태 필터를 변경해 보세요."
            />
          ) : (
            <div className="chat-gallery-grid">
              {filtered.map((bot) => (
                <Link
                  key={bot.id}
                  to={`/teacher/chatbots/${selectedClass.id}/${encodeURIComponent(bot.id)}`}
                  className="character-card surface-card shared-character-card"
                >
                  <div className="character-card__top">
                    <span className="character-card__avatar" aria-hidden="true">
                      <Bot size={26} />
                    </span>
                    <div>
                      <h3>{bot.characterName}</h3>
                      <p className="character-card__book">
                        <BookOpen size={15} aria-hidden="true" /> {bot.bookTitle}
                      </p>
                      <p>
                        <UserRound size={14} style={{ display: 'inline', verticalAlign: 'text-bottom' }} aria-hidden="true" />{' '}
                        제작 학생 · {bot.ownerNickname}
                      </p>
                    </div>
                  </div>

                  <p className="character-card__intro">{bot.personality}</p>

                  <div className="chat-gallery-actions">
                    <span
                      className={`status-pill ${
                        bot.isSharedInClass ? 'status-pill--sage' : 'status-pill--lavender'
                      }`}
                    >
                      {bot.isSharedInClass ? '학급 공유 중' : '비공개'}
                    </span>
                    <span className="status-pill status-pill--blue">
                      <MessageCircle size={13} aria-hidden="true" /> 대화 {bot.sessionCount}세션
                    </span>
                  </div>

                  <p className="teacher-section__subtext">
                    제작일 {formatTeacherDateTime(bot.createdAt)}
                  </p>
                </Link>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
