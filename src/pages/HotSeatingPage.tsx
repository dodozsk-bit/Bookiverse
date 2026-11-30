import {
  CircleHelp,
  DoorOpen,
  PlusCircle,
  Radio,
  Sparkles,
  UserCheck,
  Users,
} from 'lucide-react';
import { EmptyState } from '../components/EmptyState';
import { PageHeader } from '../components/PageHeader';
import { UpcomingNotice } from '../components/UpcomingNotice';
import './HotSeatingPage.css';

const HOT_SEATING_STEPS = [
  {
    step: '1',
    title: '등장인물 정하기',
    description:
      '활동방을 만들거나 참여하여 내가 맡을 책 속 등장인물을 선택해요.',
    icon: UserCheck,
  },
  {
    step: '2',
    title: '친구들의 질문 듣기',
    description:
      '친구들이 그 인물의 마음이나 행동에 대해 궁금한 점을 질문으로 보내요.',
    icon: CircleHelp,
  },
  {
    step: '3',
    title: '인물의 입장에서 답하기',
    description:
      '내가 직접 등장인물이 되어 책 속 근거를 떠올리며 답변을 작성해요.',
    icon: Sparkles,
  },
  {
    step: '4',
    title: '서로의 해석 나누기',
    description:
      '질문과 답변을 주고받으며 같은 이야기를 다양한 시선으로 이해해요.',
    icon: Users,
  },
] as const;

export function HotSeatingPage() {
  return (
    <div className="page-stack">
      <PageHeader
        title="디지털 핫시팅"
        description="직접 책 속 등장인물이 되어 보세요. 친구들의 질문에 등장인물의 입장에서 답하며 이야기를 나누어 보세요."
        badgeText="실시간 활동 기능 준비 중"
        actions={
          <>
            <button
              type="button"
              className="btn btn-upcoming"
              disabled
              title="실시간 핫시팅 활동방 만들기 기능은 준비 중입니다."
            >
              <PlusCircle size={18} aria-hidden="true" />
              <span>활동방 만들기 (준비 중)</span>
            </button>
            <button
              type="button"
              className="btn btn-upcoming"
              disabled
              title="실시간 핫시팅 활동방 참여 기능은 준비 중입니다."
            >
              <DoorOpen size={18} aria-hidden="true" />
              <span>활동방 참여하기 (준비 중)</span>
            </button>
          </>
        }
      />

      <UpcomingNotice
        tone="blue"
        title="실시간 디지털 핫시팅 기능을 준비하고 있어요"
        description="현재는 기본 화면과 활동 안내만 제공됩니다. 추후 한 학생이 등장인물 역할을 맡고 친구들과 실시간으로 질문·답변을 주고받는 기능이 연결됩니다."
      />

      <div className="hot-seating-layout">
        {/* 진행 중인 활동방 목록 */}
        <section
          className="hot-seating-rooms"
          aria-labelledby="rooms-heading"
        >
          <div className="hot-seating-section-header">
            <h2 id="rooms-heading" className="section-heading">
              진행 중인 활동방 목록
            </h2>
            <span className="status-pill status-pill--blue">
              <Radio size={13} aria-hidden="true" />
              실시간 연동 준비 중
            </span>
          </div>

          <EmptyState
            icon={Users}
            tone="blue"
            statusLabel="진행 중인 방 없음"
            title="아직 열린 핫시팅 활동방이 없어요"
            description="실시간 핫시팅 기능이 연결되면 우리 반 친구들이 연 활동방 목록이 이곳에 표시되고, 바로 참여할 수 있어요."
            action={
              <div className="hot-seating-empty-actions">
                <button type="button" className="btn btn-upcoming" disabled>
                  <PlusCircle size={17} aria-hidden="true" />
                  <span>활동방 만들기 (준비 중)</span>
                </button>
                <button type="button" className="btn btn-upcoming" disabled>
                  <DoorOpen size={17} aria-hidden="true" />
                  <span>활동방 참여하기 (준비 중)</span>
                </button>
              </div>
            }
          />
        </section>

        {/* 핫시팅 활동 방법 안내 */}
        <aside
          className="hot-seating-guide surface-card"
          aria-labelledby="hot-seating-guide-heading"
        >
          <div className="hot-seating-guide__header">
            <h2 id="hot-seating-guide-heading" className="section-heading">
              핫시팅 활동 방법 안내
            </h2>
            <p className="hot-seating-guide__subtext">
              등장인물의 자리에 앉아 질문에 답하는 독서 토론 활동이에요.
            </p>
          </div>

          <ol className="hot-seating-steps">
            {HOT_SEATING_STEPS.map((item) => {
              const Icon = item.icon;
              return (
                <li key={item.step} className="hot-seating-step">
                  <div className="hot-seating-step__badge" aria-hidden="true">
                    <Icon size={18} />
                  </div>
                  <div className="hot-seating-step__body">
                    <h3 className="hot-seating-step__title">
                      {item.step}. {item.title}
                    </h3>
                    <p className="hot-seating-step__desc">
                      {item.description}
                    </p>
                  </div>
                </li>
              );
            })}
          </ol>
        </aside>
      </div>
    </div>
  );
}
