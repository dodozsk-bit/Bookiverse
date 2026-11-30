import { CheckCircle2, Clock3 } from 'lucide-react';
import {
  TEACHER_SECTIONS,
  type TeacherSectionKey,
} from '../../constants/teacherSections';
import { EmptyState } from '../../components/EmptyState';
import { PageHeader } from '../../components/PageHeader';
import { UpcomingNotice } from '../../components/UpcomingNotice';
import './TeacherManagementPage.css';

interface TeacherManagementPageProps {
  sectionKey: TeacherSectionKey;
}

export function TeacherManagementPage({
  sectionKey,
}: TeacherManagementPageProps) {
  const section = TEACHER_SECTIONS[sectionKey];
  const Icon = section.icon;

  return (
    <div className="page-stack">
      <PageHeader
        title={section.title}
        description={section.description}
        badgeText="교사 기능 준비 중"
        actions={
          <button type="button" className="btn btn-upcoming" disabled>
            <Clock3 size={17} aria-hidden="true" />
            <span>{section.actionLabel}</span>
          </button>
        }
      />

      <UpcomingNotice
        tone={section.tone}
        title={`${section.title} 기능을 준비하고 있어요`}
        description="이번 단계에서는 교사용 화면의 기본 레이아웃과 권한 보호 구조를 적용했으며, 실제 데이터 조회 및 관리 기능은 다음 단계에서 연결할 예정입니다."
      />

      <EmptyState
        icon={Icon}
        tone={section.tone}
        statusLabel="준비 중"
        title={section.emptyTitle}
        description={section.emptyDescription}
        action={
          <button type="button" className="btn btn-upcoming" disabled>
            <Clock3 size={17} aria-hidden="true" />
            <span>{section.actionLabel}</span>
          </button>
        }
      />

      <section
        className="teacher-planned surface-card"
        aria-labelledby="planned-features-heading"
      >
        <div className="teacher-planned__header">
          <h2 id="planned-features-heading" className="section-heading">
            앞으로 제공될 {section.title} 기능
          </h2>
          <span className={`status-pill status-pill--${section.tone}`}>
            설계 예정
          </span>
        </div>

        <ul className="teacher-planned__list">
          {section.plannedItems.map((item) => (
            <li key={item} className="teacher-planned__item">
              <CheckCircle2 size={18} aria-hidden="true" />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

