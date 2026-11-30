import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  BookOpenCheck,
  Bot,
  GraduationCap,
  School,
  ShieldCheck,
} from 'lucide-react';
import { TEACHER_SECTIONS } from '../../constants/teacherSections';
import { useAuth } from '../../contexts/AuthContext';
import type { TeacherDashboardStats } from '../../types/bookiverse';
import { PageHeader } from '../../components/PageHeader';
import { UpcomingNotice } from '../../components/UpcomingNotice';
import './TeacherDashboardPage.css';

const INITIAL_TEACHER_STATS: TeacherDashboardStats = {
  classroomCount: 0,
  studentCount: 0,
  studentChatbotsCount: 0,
  studentRecordsCount: 0,
};

export function TeacherDashboardPage() {
  const { userProfile, setViewMode } = useAuth();
  const navigate = useNavigate();

  const statCards = [
    {
      id: 'classes',
      label: '나의 학급 수',
      value: INITIAL_TEACHER_STATS.classroomCount,
      unit: '개',
      icon: School,
      tone: 'sage',
    },
    {
      id: 'students',
      label: '참여 학생 수',
      value: INITIAL_TEACHER_STATS.studentCount,
      unit: '명',
      icon: GraduationCap,
      tone: 'blue',
    },
    {
      id: 'chatbots',
      label: '학생이 제작한 챗봇 수',
      value: INITIAL_TEACHER_STATS.studentChatbotsCount,
      unit: '개',
      icon: Bot,
      tone: 'lavender',
    },
    {
      id: 'records',
      label: '학생 독서 기록 수',
      value: INITIAL_TEACHER_STATS.studentRecordsCount,
      unit: '건',
      icon: BookOpenCheck,
      tone: 'beige',
    },
  ] as const;

  const managementCards = Object.values(TEACHER_SECTIONS);

  const handleExperienceStudentMode = () => {
    setViewMode('student');
    navigate('/');
  };

  return (
    <div className="page-stack">
      <PageHeader
        title="교사 대시보드"
        description={`${userProfile?.nickname ?? '선생님'}의 학급과 학생 독서 활동을 한눈에 살피고 수업을 준비하는 공간입니다.`}
        badgeText="학급 관리 기능 준비 중"
        actions={
          <button
            type="button"
            className="btn btn-soft-sage"
            onClick={handleExperienceStudentMode}
          >
            <BookOpen size={17} aria-hidden="true" />
            <span>학생 모드로 체험하기</span>
          </button>
        }
      />

      <UpcomingNotice
        tone="sage"
        title="교사용 학급·학생 관리 기능을 준비하고 있어요"
        description="현재 단계에서는 교사 대시보드와 관리 메뉴 기본 화면을 제공하며, 이후 내가 관리하는 학급에 소속된 학생 데이터만 안전하게 조회할 수 있도록 연결할 예정입니다."
      />

      {/* 4 Dashboard Cards */}
      <section aria-labelledby="teacher-stats-heading" className="teacher-section">
        <div className="teacher-section__header">
          <h2 id="teacher-stats-heading" className="section-heading">
            우리 반 독서 활동 요약
          </h2>
          <span className="status-pill status-pill--beige">연동 전 기본값</span>
        </div>

        <div className="teacher-stats-grid">
          {statCards.map((card) => {
            const Icon = card.icon;
            return (
              <div key={card.id} className="teacher-stat-card surface-card">
                <div
                  className={`teacher-stat-card__icon teacher-stat-card__icon--${card.tone}`}
                  aria-hidden="true"
                >
                  <Icon size={23} strokeWidth={2} />
                </div>
                <div className="teacher-stat-card__meta">
                  <span className="teacher-stat-card__label">{card.label}</span>
                  <p className="teacher-stat-card__value">
                    <strong>{card.value}</strong>
                    <span>{card.unit}</span>
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Management Shortcuts */}
      <section aria-labelledby="teacher-menus-heading" className="teacher-section">
        <div className="teacher-section__header">
          <div>
            <h2 id="teacher-menus-heading" className="section-heading">
              교사 관리 메뉴 바로가기
            </h2>
            <p className="teacher-section__subtext">
              각 관리 메뉴를 선택해 향후 제공될 화면 구성을 미리 살펴볼 수 있어요.
            </p>
          </div>
        </div>

        <div className="teacher-menu-grid">
          {managementCards.map((section) => {
            const Icon = section.icon;
            return (
              <Link
                key={section.key}
                to={section.path}
                className={`teacher-menu-card teacher-menu-card--${section.tone}`}
              >
                <div className="teacher-menu-card__top">
                  <span
                    className={`teacher-menu-card__icon teacher-menu-card__icon--${section.tone}`}
                    aria-hidden="true"
                  >
                    <Icon size={21} strokeWidth={2} />
                  </span>
                  <span className="teacher-menu-card__arrow" aria-hidden="true">
                    <ArrowRight size={18} />
                  </span>
                </div>
                <h3 className="teacher-menu-card__title">{section.title}</h3>
                <p className="teacher-menu-card__desc">{section.description}</p>
              </Link>
            );
          })}
        </div>
      </section>

      <section className="teacher-privacy-banner surface-card">
        <ShieldCheck size={20} aria-hidden="true" />
        <p>
          Bookiverse는 학생 개인정보 보호를 위해 교사 계정이라도 내가 관리하는
          학급의 활동 데이터에만 접근하도록 설계되며, 상단 버튼으로 언제든
          학생 모드로 전환해 실제 학생 화면을 체험할 수 있습니다.
        </p>
      </section>
    </div>
  );
}

