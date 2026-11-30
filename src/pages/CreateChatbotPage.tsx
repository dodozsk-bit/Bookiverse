import {
  BookOpen,
  Compass,
  HeartHandshake,
  Lightbulb,
  MessageSquareQuote,
  Quote,
  UserCheck,
  WandSparkles,
} from 'lucide-react';
import { PageHeader } from '../components/PageHeader';
import { UpcomingNotice } from '../components/UpcomingNotice';
import './CreateChatbotPage.css';

const INTERPRETATION_STEPS = [
  {
    step: '01',
    title: '책 제목',
    hint: '어떤 이야기에서 만난 인물인가요?',
    icon: BookOpen,
    tone: 'beige',
  },
  {
    step: '02',
    title: '등장인물 이름',
    hint: '내가 직접 대화해 보고 싶은 인물의 이름을 적어요.',
    icon: UserCheck,
    tone: 'sage',
  },
  {
    step: '03',
    title: '등장인물의 성격',
    hint: '다정함, 호기심, 용기 등 내가 느낀 성격을 정리해요.',
    icon: HeartHandshake,
    tone: 'lavender',
  },
  {
    step: '04',
    title: '등장인물의 말투',
    hint: '예의 바른 말투인지, 장난기 있는 말투인지 떠올려 봐요.',
    icon: MessageSquareQuote,
    tone: 'blue',
  },
  {
    step: '05',
    title: '등장인물이 처한 상황',
    hint: '책 속에서 인물이 겪고 있는 사건이나 고민은 무엇인가요?',
    icon: Compass,
    tone: 'beige',
  },
  {
    step: '06',
    title: '등장인물의 행동과 생각',
    hint: '그 상황에서 인물은 왜 그런 선택과 생각을 했을까요?',
    icon: Lightbulb,
    tone: 'sage',
  },
  {
    step: '07',
    title: '그렇게 생각한 이유 또는 책 속 근거',
    hint: '책 속 장면이나 대사를 근거로 나의 해석을 설명해요.',
    icon: Quote,
    tone: 'lavender',
  },
] as const;

export function CreateChatbotPage() {
  return (
    <div className="page-stack">
      <PageHeader
        title="나만의 등장인물 챗봇 만들기"
        description="책 속 등장인물은 어떤 생각을 하고, 어떤 말투로 이야기할까요? 내가 이해한 등장인물을 챗봇으로 만들어 보세요."
        badgeText="입력 폼 및 AI 생성 준비 중"
      />

      <UpcomingNotice
        tone="sage"
        title="챗봇 제작 기능을 준비하고 있어요"
        description="다음 단계에서 아래 7가지 해석 항목을 직접 입력하고 나만의 등장인물 챗봇을 생성할 수 있도록 연결할 예정입니다."
      />

      <section
        className="create-preview surface-card"
        aria-labelledby="create-guide-heading"
      >
        <div className="create-preview__header">
          <div>
            <h2 id="create-guide-heading" className="section-heading">
              앞으로 입력할 등장인물 해석 항목
            </h2>
            <p className="create-preview__subtext">
              책을 읽으며 떠올린 나의 생각을 바탕으로 챗봇의 성격을 설계하게 됩니다.
            </p>
          </div>
          <span className="status-pill status-pill--beige">총 7단계 구성</span>
        </div>

        <ol className="interpretation-grid">
          {INTERPRETATION_STEPS.map((item) => {
            const Icon = item.icon;
            return (
              <li key={item.step} className="interpretation-card">
                <div className="interpretation-card__top">
                  <span
                    className={`interpretation-card__icon interpretation-card__icon--${item.tone}`}
                    aria-hidden="true"
                  >
                    <Icon size={20} strokeWidth={2} />
                  </span>
                  <span className="interpretation-card__step">
                    STEP {item.step}
                  </span>
                </div>
                <h3 className="interpretation-card__title">{item.title}</h3>
                <p className="interpretation-card__hint">{item.hint}</p>
                <div className="interpretation-card__placeholder" aria-hidden="true">
                  입력 칸이 여기에 표시될 예정입니다
                </div>
              </li>
            );
          })}
        </ol>

        <div className="create-preview__footer">
          <p className="create-preview__footer-note">
            현재는 기본 화면 구성 단계로, 실제 입력과 저장은 아직 동작하지 않습니다.
          </p>
          <button type="button" className="btn btn-upcoming" disabled>
            <WandSparkles size={18} aria-hidden="true" />
            <span>챗봇 생성하기 (준비 중)</span>
          </button>
        </div>
      </section>
    </div>
  );
}

