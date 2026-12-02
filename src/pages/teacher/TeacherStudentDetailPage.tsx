import { CharacterEmoji } from '../../components/chatbot/CharacterEmoji';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  BookOpenCheck,
  Bot,
  History,
  MessagesSquare,
  Star,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import {
  fetchTeacherStudentChatSession,
  fetchTeacherStudentDetail,
} from '../../services/teacherService';
import { RECORD_FIELDS } from '../../types/records';
import { AvatarBadge } from '../../components/Auth/AvatarBadge';
import { DRAFT_STEPS } from '../../components/chatbot/characterDraftFields';
import { EmptyState } from '../../components/EmptyState';
import { BookCover } from '../../components/library/BookCover';
import { PageHeader } from '../../components/PageHeader';
import { TabBar, type TabOption } from '../../components/TabBar';
import { formatTeacherDateTime } from '../../components/teacher/teacherFormat';
import {
  TeacherActivityList,
  TeacherChatSessionConversation,
  TeacherLoadPanel,
} from '../../components/teacher/TeacherShared';
import { useTeacherQuery } from '../../components/teacher/useTeacherQuery';
import './TeacherStudentDetailPage.css';

type StudentTab = 'records' | 'chatbots' | 'chats' | 'timeline';

const STUDENT_TABS: TabOption<StudentTab>[] = [
  { id: 'records', label: '독서 활동 기록' },
  { id: 'chatbots', label: '제작 챗봇' },
  { id: 'chats', label: '대화 기록' },
  { id: 'timeline', label: '활동 이력' },
];

const ALL_DRAFT_FIELDS = [...DRAFT_STEPS[0].fields, ...DRAFT_STEPS[1].fields];

export function TeacherStudentDetailPage() {
  const { userProfile } = useAuth();
  const { classId, studentUid } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();

  const tabParam = searchParams.get('tab');
  const activeTab: StudentTab =
    tabParam === 'chatbots' || tabParam === 'chats' || tabParam === 'timeline'
      ? tabParam
      : 'records';
  const selectedSessionId = searchParams.get('session');

  const teacherUid = userProfile?.uid;
  const { data, error, reload } = useTeacherQuery(
    teacherUid && classId && studentUid ? `student:${teacherUid}:${classId}:${studentUid}` : null,
    () => fetchTeacherStudentDetail(teacherUid!, classId!, studentUid!),
  );
  const {
    data: sessionDetail,
    error: sessionError,
    reload: reloadSession,
  } = useTeacherQuery(
    teacherUid && classId && studentUid && activeTab === 'chats' && selectedSessionId
      ? `session:${teacherUid}:${classId}:${studentUid}:${selectedSessionId}`
      : null,
    () => fetchTeacherStudentChatSession(teacherUid!, classId!, studentUid!, selectedSessionId!),
  );

  if (!teacherUid || !classId || !studentUid) return null;

  const changeTab = (nextTab: StudentTab) => {
    const next = new URLSearchParams(searchParams);
    if (nextTab === 'records') next.delete('tab');
    else next.set('tab', nextTab);
    next.delete('session');
    setSearchParams(next, { replace: true });
  };

  const openSession = (sessionId: string) => {
    const next = new URLSearchParams(searchParams);
    next.set('tab', 'chats');
    next.set('session', sessionId);
    setSearchParams(next);
  };

  const closeSession = () => {
    const next = new URLSearchParams(searchParams);
    next.delete('session');
    setSearchParams(next, { replace: true });
  };

  return (
    <div className="page-stack">
      <div className="student-detail-nav">
        <Link to={`/teacher/classes/${classId}`} className="btn btn-soft-sage">
          <ArrowLeft size={16} aria-hidden="true" />
          <span>학급으로 돌아가기</span>
        </Link>
        <Link to={`/teacher?classId=${classId}`} className="btn btn-secondary">
          교사 대시보드
        </Link>
      </div>

      {!data ? (
        <TeacherLoadPanel
          loadingMessage="학생의 독서 포트폴리오를 불러오고 있어요…"
          error={error}
          onRetry={reload}
        />
      ) : (
        <>
          <section className="surface-card student-portfolio-hero">
            <div className="student-portfolio-hero__identity">
              <AvatarBadge avatarId={data.student.avatarId} size="lg" />
              <div>
                <span className="status-pill status-pill--sage">{data.classInfo.name}</span>
                <h1>{data.student.nickname}</h1>
                <p>학급 참여일 {formatTeacherDateTime(data.student.joinedAt)}</p>
              </div>
            </div>

            <div className="student-portfolio-hero__stats">
              <div className="student-hero-stat">
                <span>독서 활동 기록</span>
                <strong>{data.stats.recordCount}건</strong>
              </div>
              <div className="student-hero-stat">
                <span>제작 챗봇</span>
                <strong>{data.stats.chatbotCount}개</strong>
              </div>
              <div className="student-hero-stat">
                <span>대화 활동</span>
                <strong>{data.stats.sessionCount}세션</strong>
              </div>
            </div>
          </section>

          <PageHeader
            title={`${data.student.nickname}의 독서 포트폴리오`}
            description="담당 교사는 학생이 작성한 독서 기록(친구 비공개 포함), 등장인물 설정 원본, 대화 기록을 열람할 수 있어요."
          />

          <TabBar
            tabs={[
              { ...STUDENT_TABS[0], label: `독서 활동 기록 (${data.records.length})` },
              { ...STUDENT_TABS[1], label: `제작 챗봇 (${data.chatbots.length})` },
              { ...STUDENT_TABS[2], label: `대화 기록 (${data.chatSessions.length})` },
              { ...STUDENT_TABS[3], label: `활동 이력 (${data.timeline.length})` },
            ]}
            activeTab={activeTab}
            onChange={changeTab}
            ariaLabel="학생 포트폴리오 영역"
          />

          {/* A. 독서 기록 탭 */}
          {activeTab === 'records' && (
            <section className="page-stack" aria-label="학생 독서 기록">
              {data.records.length === 0 ? (
                <EmptyState
                  icon={BookOpenCheck}
                  tone="beige"
                  title="아직 작성한 독서 기록이 없어요"
                  description="학생이 나의 서재에서 독서 기록이나 해석 탐색 기록을 작성하면 이곳에 표시됩니다."
                />
              ) : (
                <div className="student-records-list">
                  {data.records.map((record) => {
                    const kindLabel = record.kind === 'reflection' ? '해석 탐색 기록' : '독서 기록';
                    return (
                      <article key={record.id} className="surface-card student-record-card">
                        <div className="student-record-card__book">
                          <BookCover title={record.bookTitle} isbn={record.bookIsbn} uid={teacherUid} />
                          <div>
                            <div className="student-record-card__badges">
                              <span className="status-pill status-pill--beige">{kindLabel}</span>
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
                              독서 날짜 {formatTeacherDateTime(record.createdAt)}
                              {record.updatedAt !== record.createdAt &&
                                ` · 수정 ${formatTeacherDateTime(record.updatedAt)}`}
                            </p>
                            {record.rating != null && (
                              <p className="student-record-card__rating" aria-label={`별점 ${record.rating}점`}>
                                <Star size={15} fill="currentColor" aria-hidden="true" />
                                <span>
                                  {'★'.repeat(record.rating)} ({record.rating}점)
                                </span>
                              </p>
                            )}
                            {record.kind === 'reflection' && record.characterName && (
                              <p className="student-record-card__author">
                                연결된 등장인물: {record.characterName}
                                {record.creatorNickname ? ` (제작: ${record.creatorNickname})` : ''}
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

                        {record.chatbotId && record.chatbotExists && (
                          <div className="student-record-card__actions">
                            <Link
                              to={`/teacher/chatbots/${classId}/${encodeURIComponent(record.chatbotId)}`}
                              className="btn btn-soft-sage"
                            >
                              <Bot size={16} aria-hidden="true" />
                              <span>연결된 챗봇으로 이동</span>
                            </Link>
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* B. 제작 챗봇 탭 */}
          {activeTab === 'chatbots' && (
            <section className="page-stack" aria-label="학생이 제작한 챗봇">
              {data.chatbots.length === 0 ? (
                <EmptyState
                  icon={Bot}
                  tone="lavender"
                  title="아직 제작한 등장인물 챗봇이 없어요"
                  description="학생이 등장인물 챗봇을 만들면 이곳에서 인물 설정 원본을 모두 확인할 수 있습니다."
                />
              ) : (
                <div className="student-chatbots-list">
                  {data.chatbots.map((bot) => (
                    <article key={bot.id} className="surface-card student-chatbot-card">
                      <div className="student-chatbot-card__head">
                        <div className="student-chatbot-card__title">
                          <CharacterEmoji character={bot} />
                          <div>
                            <div className="student-record-card__badges">
                              <span
                                className={`status-pill ${
                                  bot.isSharedInClass ? 'status-pill--sage' : 'status-pill--lavender'
                                }`}
                              >
                                {bot.isSharedInClass ? '학급 공유 중' : '비공개'}
                              </span>
                              <span className="status-pill status-pill--blue">
                                대화 {bot.sessionCount}세션
                              </span>
                            </div>
                            <h3>{bot.characterName}</h3>
                            <p>
                              『{bot.bookTitle}』 · 제작일 {formatTeacherDateTime(bot.createdAt)}
                            </p>
                          </div>
                        </div>

                        <Link
                          to={`/teacher/chatbots/${classId}/${encodeURIComponent(bot.id)}`}
                          className="btn btn-primary"
                        >
                          챗봇 상세 보기
                        </Link>
                      </div>

                      <div className="student-original-box">
                        <p className="student-original-box__note">
                          학생이 직접 입력한 인물 설정 원본입니다. AI 대화 시 별도의 요약 없이 이 원본 설정이 그대로 적용됩니다.
                        </p>
                        <dl className="student-record-answers">
                          {ALL_DRAFT_FIELDS.map(({ name, label }) => (
                            <div key={name} className="student-record-answer">
                              <dt>{label}</dt>
                              <dd>{bot.draft[name]}</dd>
                            </div>
                          ))}
                        </dl>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* C. 대화 기록 탭 */}
          {activeTab === 'chats' && (
            <section className="page-stack" aria-label="학생 대화 기록">
              {selectedSessionId ? (
                !sessionDetail ? (
                  <TeacherLoadPanel
                    loadingMessage="대화 상세 내역을 불러오고 있어요…"
                    error={sessionError}
                    onRetry={reloadSession}
                  />
                ) : (
                  <TeacherChatSessionConversation
                    detail={sessionDetail}
                    onBack={closeSession}
                    backLabel="대화 목록으로"
                  />
                )
              ) : data.chatSessions.length === 0 ? (
                <EmptyState
                  icon={MessagesSquare}
                  tone="blue"
                  title="아직 저장된 대화 기록이 없어요"
                  description="학생이 자신 또는 학급 친구가 만든 챗봇과 대화를 나누면 대화 세션별로 이곳에 기록됩니다."
                />
              ) : (
                <div className="student-sessions-grid">
                  {data.chatSessions.map((session) => (
                    <article key={session.id} className="surface-card student-session-card">
                      <div className="student-record-card__badges">
                        <span
                          className={`status-pill ${
                            session.sourceType === 'own' ? 'status-pill--sage' : 'status-pill--lavender'
                          }`}
                        >
                          {session.sourceType === 'own' ? '내가 만든 챗봇' : '친구가 만든 챗봇'}
                        </span>
                        <span className="status-pill status-pill--blue">
                          질문 {session.turnCount}회
                        </span>
                      </div>
                      <div className="character-card__top"><CharacterEmoji character={session} /><h3>{session.characterName}</h3></div>
                      <p>『{session.bookTitle}』</p>
                      <p className="student-session-card__meta">
                        챗봇 제작: {session.chatbotOwnerNickname} · 최근 대화 {formatTeacherDateTime(session.lastMessageAt)}
                      </p>
                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={() => openSession(session.id)}
                      >
                        대화 내용 보기
                      </button>
                    </article>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* D. 활동 이력 탭 */}
          {activeTab === 'timeline' && (
            <section className="page-stack" aria-label="학생 활동 이력 타임라인">
              {data.timeline.length === 0 ? (
                <EmptyState
                  icon={History}
                  tone="sage"
                  title="아직 기록된 활동 이력이 없어요"
                  description="학생의 독서 기록, 챗봇 제작·공유, 대화 활동이 시간순으로 표시됩니다."
                />
              ) : (
                <TeacherActivityList
                  activities={data.timeline}
                  classId={classId}
                  hideStudentName
                />
              )}
            </section>
          )}
        </>
      )}
    </div>
  );
}
