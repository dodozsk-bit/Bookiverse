import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { BookOpenCheck, Bot, Search, Star } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { fetchTeacherClassRecords } from '../../services/teacherService';
import { RECORD_FIELDS } from '../../types/records';
import { EmptyState } from '../../components/EmptyState';
import { BookCover } from '../../components/library/BookCover';
import { PageHeader } from '../../components/PageHeader';
import { TabBar, type TabOption } from '../../components/TabBar';
import { formatTeacherDateTime } from '../../components/teacher/teacherFormat';
import {
  TeacherClassSelector,
  TeacherLoadPanel,
  TeacherNoClassGuide,
} from '../../components/teacher/TeacherShared';
import { useTeacherQuery } from '../../components/teacher/useTeacherQuery';

type VisibilityFilter = 'all' | 'shared' | 'private';

const VISIBILITY_TABS: TabOption<VisibilityFilter>[] = [
  { id: 'all', label: '전체 기록' },
  { id: 'shared', label: '학급 공개' },
  { id: 'private', label: '친구 비공개' },
];

function normalizeText(value: string) {
  return value.trim().normalize('NFC').toLocaleLowerCase('ko');
}

export function TeacherRecordsPage() {
  const { userProfile } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedClassId = searchParams.get('classId') ?? undefined;
  const [visibility, setVisibility] = useState<VisibilityFilter>('all');
  const [query, setQuery] = useState('');
  const uid = userProfile?.uid;
  const { data, error, reload } = useTeacherQuery(
    uid ? `records:${uid}:${requestedClassId ?? 'default'}` : null,
    () => fetchTeacherClassRecords(uid!, requestedClassId),
  );

  if (!uid) return null;

  const selectedClass = data?.selectedClass ?? null;
  const term = normalizeText(query);
  const filtered = (data?.records ?? []).filter((record) => {
    if (visibility === 'shared' && !record.isSharedInClass) return false;
    if (visibility === 'private' && record.isSharedInClass) return false;
    if (!term) return true;
    return [record.bookTitle, record.studentNickname, record.characterName ?? ''].some((value) =>
      normalizeText(value).includes(term),
    );
  });

  return (
    <div className="page-stack">
      <PageHeader
        title="독서 기록 관리"
        description="담당 학급 학생들의 독서 기록과 해석 탐색 기록을 친구 공개 여부와 함께 열람합니다."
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
          loadingMessage="학급 독서 기록을 불러오고 있어요…"
          error={error}
          onRetry={reload}
        />
      ) : !selectedClass ? (
        <TeacherNoClassGuide />
      ) : (
        <>
          <div className="chat-gallery-controls">
            <TabBar
              tabs={VISIBILITY_TABS}
              activeTab={visibility}
              onChange={setVisibility}
              ariaLabel="독서 기록 공개 상태 필터"
            />
            <label className="chat-gallery-search">
              <span>기록 검색</span>
              <span>
                <Search size={17} aria-hidden="true" />
                <input
                  type="search"
                  placeholder="책 제목, 학생 이름, 등장인물"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                />
              </span>
            </label>
          </div>

          {data.records.length === 0 ? (
            <EmptyState
              icon={BookOpenCheck}
              tone="beige"
              title="아직 작성된 학생 독서 기록이 없어요"
              description="학급 학생들이 나의 서재에 독서 기록이나 해석 탐색 기록을 작성하면 이곳에 모입니다."
            />
          ) : filtered.length === 0 ? (
            <EmptyState
              icon={Search}
              tone="beige"
              title="조건에 맞는 독서 기록을 찾지 못했어요"
              description="필터나 검색어를 바꾸어 다시 확인해 보세요."
            />
          ) : (
            <div className="student-records-list">
              {filtered.map((record) => {
                const studentUrl = `/teacher/classes/${selectedClass.id}/students/${encodeURIComponent(record.studentUid)}?tab=records`;
                return (
                  <article key={`${record.studentUid}_${record.id}`} className="surface-card student-record-card">
                    <div className="student-record-card__book">
                      <BookCover title={record.bookTitle} isbn={record.bookIsbn} uid={uid} />
                      <div>
                        <div className="student-record-card__badges">
                          <span className="status-pill status-pill--beige">
                            {record.kind === 'reflection' ? '해석 탐색 기록' : '독서 기록'}
                          </span>
                          <span
                            className={`status-pill ${
                              record.isSharedInClass ? 'status-pill--sage' : 'status-pill--lavender'
                            }`}
                          >
                            {record.isSharedInClass ? '학급 공개' : '친구 비공개'}
                          </span>
                        </div>
                        <h3>{record.bookTitle}</h3>
                        {record.bookAuthor && <p className="student-record-card__author">{record.bookAuthor}</p>}
                        <p className="student-record-card__dates">
                          작성 학생{' '}
                          <Link to={studentUrl} className="teacher-activity-item__student">
                            {record.studentNickname}
                          </Link>{' '}
                          · {formatTeacherDateTime(record.createdAt)}
                        </p>
                        {record.rating != null && (
                          <p className="student-record-card__rating">
                            <Star size={15} fill="currentColor" aria-hidden="true" />
                            <span>
                              {'★'.repeat(record.rating)} ({record.rating}점)
                            </span>
                          </p>
                        )}
                      </div>
                    </div>

                    <dl className="student-record-answers">
                      {RECORD_FIELDS[record.kind].map(({ name, label }) => {
                        const text = record.answers[name];
                        if (!text) return null;
                        return (
                          <div key={name} className="student-record-answer">
                            <dt>{label}</dt>
                            <dd>{text}</dd>
                          </div>
                        );
                      })}
                    </dl>

                    <div className="student-record-card__actions">
                      <Link to={studentUrl} className="btn btn-secondary">
                        학생 포트폴리오 보기
                      </Link>
                      {record.chatbotId && record.chatbotExists && (
                        <Link
                          to={`/teacher/chatbots/${selectedClass.id}/${encodeURIComponent(record.chatbotId)}`}
                          className="btn btn-soft-sage"
                        >
                          <Bot size={16} aria-hidden="true" /> 연결된 챗봇 보기
                        </Link>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}
