import { useNavigate, useSearchParams } from 'react-router-dom';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  BookOpenCheck,
  Bot,
  GraduationCap,
  MessagesSquare,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { fetchTeacherDashboard } from '../../services/teacherService';
import type { DashboardPeriod } from '../../types/teacher';
import { AvatarBadge } from '../../components/Auth/AvatarBadge';
import { EmptyState } from '../../components/EmptyState';
import { PageHeader } from '../../components/PageHeader';
import { TabBar, type TabOption } from '../../components/TabBar';
import { formatTeacherDateTime } from '../../components/teacher/teacherFormat';
import {
  TeacherActivityList,
  TeacherClassSelector,
  TeacherLoadPanel,
  TeacherNoClassGuide,
} from '../../components/teacher/TeacherShared';
import { useTeacherQuery } from '../../components/teacher/useTeacherQuery';
import './TeacherDashboardPage.css';

const PERIOD_TABS: TabOption<DashboardPeriod>[] = [
  { id: 'all', label: '전체 누적' },
  { id: '7d', label: '최근 7일' },
  { id: '30d', label: '최근 30일' },
];

export function TeacherDashboardPage() {
  const { userProfile, setViewMode } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const requestedClassId = searchParams.get('classId') ?? undefined;
  const periodParam = searchParams.get('period');
  const period: DashboardPeriod =
    periodParam === '7d' || periodParam === '30d' ? periodParam : 'all';

  const uid = userProfile?.uid;
  const { data, error, reload } = useTeacherQuery(
    uid ? `dashboard:${uid}:${requestedClassId ?? 'default'}:${period}` : null,
    () => fetchTeacherDashboard(uid!, requestedClassId, period),
  );

  const handleSelectClass = (nextClassId: string) => {
    const next = new URLSearchParams(searchParams);
    next.set('classId', nextClassId);
    setSearchParams(next, { replace: true });
  };

  const handleSelectPeriod = (nextPeriod: DashboardPeriod) => {
    const next = new URLSearchParams(searchParams);
    if (nextPeriod === 'all') next.delete('period');
    else next.set('period', nextPeriod);
    setSearchParams(next, { replace: true });
  };

  const handleExperienceStudentMode = () => {
    setViewMode('student');
    navigate('/');
  };

  const selectedClass = data?.selectedClass ?? null;
  const classQuery = selectedClass ? `?classId=${encodeURIComponent(selectedClass.id)}` : '';

  const statCards = [
    {
      id: 'students',
      label: '등록 학생 수',
      value: data?.cumulativeSummary.studentCount ?? 0,
      unit: '명',
      subtext: '현재 학급 소속 학생',
      to: `/teacher/students${classQuery}`,
      icon: GraduationCap,
      tone: 'blue',
    },
    {
      id: 'records',
      label: '누적 독서 활동 기록',
      value: data?.cumulativeSummary.recordCount ?? 0,
      unit: '건',
      subtext: '독서·해석 탐색 기록 합계',
      to: `/teacher/records${classQuery}`,
      icon: BookOpenCheck,
      tone: 'beige',
    },
    {
      id: 'chatbots',
      label: '학생이 제작한 챗봇 수',
      value: data?.cumulativeSummary.chatbotCount ?? 0,
      unit: '개',
      subtext: '공유·비공개 원본 포함',
      to: `/teacher/chatbots${classQuery}`,
      icon: Bot,
      tone: 'lavender',
    },
    {
      id: 'sessions',
      label: '챗봇 대화 활동 수',
      value: data?.cumulativeSummary.sessionCount ?? 0,
      unit: '세션',
      subtext: '대화 세션 기준 · 교사 체험 제외',
      to: `/teacher/chatbots${classQuery ? `${classQuery}&sort=sessions` : '?sort=sessions'}`,
      icon: MessagesSquare,
      tone: 'sage',
    },
  ] as const;

  return (
    <div className="page-stack">
      <PageHeader
        title="교사 대시보드"
        description={`${userProfile?.nickname ?? '선생님'}의 학급 독서 활동 현황과 학생별 학습 산출물을 한눈에 확인해 보세요.`}
        actions={
          <div className="teacher-dashboard-actions">
            {data && data.classes.length > 0 && selectedClass && (
              <TeacherClassSelector
                classes={data.classes}
                selectedClassId={selectedClass.id}
                onChange={handleSelectClass}
              />
            )}
            <button
              type="button"
              className="btn btn-soft-sage"
              onClick={handleExperienceStudentMode}
            >
              <BookOpen size={17} aria-hidden="true" />
              <span>학생 모드로 체험하기</span>
            </button>
          </div>
        }
      />

      {!data ? (
        <TeacherLoadPanel
          loadingMessage="학급 독서 활동 현황을 불러오고 있어요…"
          error={error}
          onRetry={reload}
        />
      ) : !selectedClass ? (
        <TeacherNoClassGuide />
      ) : (
        <>
          {/* 3-2. 요약 통계 카드 */}
          <section aria-labelledby="teacher-stats-heading" className="teacher-section">
            <div className="teacher-section__header">
              <div>
                <h2 id="teacher-stats-heading" className="section-heading">
                  {selectedClass.name} 누적 요약 통계
                </h2>
                <p className="teacher-section__subtext">
                  항목을 클릭하면 상세 관리 화면으로 이동해요. (대화 활동 수는 메시지 개수가 아닌 저장된 대화 세션 수 기준이며, 교사 테스트 대화는 제외됩니다.)
                </p>
              </div>
              <span className="status-pill status-pill--sage">실시간 누적 기준</span>
            </div>

            <div className="teacher-stats-grid">
              {statCards.map((card) => {
                const Icon = card.icon;
                return (
                  <Link
                    key={card.id}
                    to={card.to}
                    className={`teacher-stat-card teacher-stat-card--link surface-card`}
                  >
                    <div className="teacher-stat-card__top">
                      <div
                        className={`teacher-stat-card__icon teacher-stat-card__icon--${card.tone}`}
                        aria-hidden="true"
                      >
                        <Icon size={22} strokeWidth={2} />
                      </div>
                      <ArrowRight size={17} className="teacher-stat-card__arrow" aria-hidden="true" />
                    </div>
                    <div className="teacher-stat-card__meta">
                      <span className="teacher-stat-card__label">{card.label}</span>
                      <p className="teacher-stat-card__value">
                        <strong>{card.value}</strong>
                        <span>{card.unit}</span>
                      </p>
                      <span className="teacher-stat-card__subtext">{card.subtext}</span>
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>

          {/* 3-4. 학생별 활동 현황 */}
          <section aria-labelledby="teacher-roster-heading" className="teacher-section">
            <div className="teacher-section__header">
              <div>
                <h2 id="teacher-roster-heading" className="section-heading">
                  학생별 활동 현황
                </h2>
                <p className="teacher-section__subtext">
                  {period === 'all'
                    ? '전체 누적 기준으로 학생별 독서 활동 기록, 제작 챗봇, 대화 세션 수를 표시하고 있어요.'
                    : `선택한 기간(${period === '7d' ? '최근 7일' : '최근 30일'}) 동안의 활동 수입니다. 위 요약 카드는 전체 누적 통계입니다.`}
                </p>
              </div>
              <TabBar
                tabs={PERIOD_TABS}
                activeTab={period}
                onChange={handleSelectPeriod}
                ariaLabel="활동 현황 기간 필터"
              />
            </div>

            {period !== 'all' && (
              <div className="teacher-period-banner surface-card">
                <span>
                  <strong>{period === '7d' ? '최근 7일' : '최근 30일'} 기간 합계</strong>: 독서 활동 기록{' '}
                  {data.periodSummary.recordCount}건 · 제작 챗봇 {data.periodSummary.chatbotCount}개 · 대화 세션{' '}
                  {data.periodSummary.sessionCount}세션
                </span>
              </div>
            )}

            {data.students.length === 0 ? (
              <EmptyState
                icon={GraduationCap}
                tone="blue"
                title="아직 이 학급에 참여한 학생이 없어요"
                description={`학급 관리에서 참여 코드(${selectedClass.code})를 확인해 학생들에게 안내해 주세요.`}
                action={
                  <Link to={`/teacher/classes/${selectedClass.id}`} className="btn btn-primary">
                    학급 관리로 이동
                  </Link>
                }
              />
            ) : (
              <div className="teacher-table-wrap surface-card" role="region" aria-label="학생별 활동 현황" tabIndex={0}>
                <table className="teacher-table">
                  <thead>
                    <tr>
                      <th scope="col">학생 이름</th>
                      <th scope="col">
                        {period === 'all' ? '독서 활동 기록 (누적)' : '독서 활동 기록 (기간)'}
                      </th>
                      <th scope="col">
                        {period === 'all' ? '제작 챗봇 수 (누적)' : '제작 챗봇 수 (기간)'}
                      </th>
                      <th scope="col">
                        {period === 'all' ? '대화 활동 수 (누적)' : '대화 활동 수 (기간)'}
                      </th>
                      <th scope="col">최근 활동일</th>
                      <th scope="col">상세 보기</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.students.map((student) => {
                      const detailUrl = `/teacher/classes/${selectedClass.id}/students/${encodeURIComponent(student.uid)}`;
                      return (
                        <tr key={student.uid}>
                          <td>
                            <Link to={detailUrl} className="teacher-student-link">
                              <AvatarBadge avatarId={student.avatarId} size="sm" />
                              <span>{student.nickname}</span>
                            </Link>
                          </td>
                          <td>{student.recordCount}건</td>
                          <td>{student.chatbotCount}개</td>
                          <td>{student.sessionCount}세션</td>
                          <td>{formatTeacherDateTime(student.lastActivityAt)}</td>
                          <td>
                            <Link to={detailUrl} className="btn btn-secondary teacher-table-btn">
                              상세 보기
                            </Link>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* 3-3. 최근 학습 활동 */}
          <section aria-labelledby="teacher-recent-heading" className="teacher-section">
            <div className="teacher-section__header">
              <div>
                <h2 id="teacher-recent-heading" className="section-heading">
                  최근 학습 활동
                </h2>
                <p className="teacher-section__subtext">
                  실제 저장된 작성·수정·공유·대화 시각을 기준으로 최신순 표시합니다.
                </p>
              </div>
            </div>

            <TeacherActivityList
              activities={data.recentActivities}
              classId={selectedClass.id}
            />
          </section>

          <section className="teacher-privacy-banner surface-card">
            <ShieldCheck size={20} aria-hidden="true" />
            <p>
              담당 교사는 선택한 학급에 현재 소속된 학생의 독서 기록(친구 비공개 포함), 제작 챗봇, 대화 세션만 열람할 수 있으며, 학급에서 내보낸 학생의 데이터에는 접근하지 않습니다.
            </p>
          </section>
        </>
      )}
    </div>
  );
}
