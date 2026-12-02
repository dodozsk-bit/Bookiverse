import { CharacterEmoji } from '../chatbot/CharacterEmoji';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  BookOpenCheck,
  Bot,
  MessageCircle,
  School,
  Share2,
  Sparkles,
} from 'lucide-react';
import type {
  ChatSessionDetail,
  TeacherActivityItem,
  TeacherActivityType,
  TeacherClassSummary,
} from '../../types/teacher';
import { EmptyState } from '../EmptyState';
import { formatTeacherDateTime } from './teacherFormat';
import './TeacherShared.css';

const ACTIVITY_META: Record<
  TeacherActivityType,
  { label: string; tone: 'beige' | 'sage' | 'lavender' | 'blue'; icon: typeof BookOpenCheck }
> = {
  reading_record: { label: '독서 기록 작성', tone: 'beige', icon: BookOpenCheck },
  reflection_record: { label: '해석 탐색 작성', tone: 'sage', icon: Sparkles },
  chatbot_create: { label: '등장인물 챗봇 제작', tone: 'lavender', icon: Bot },
  chatbot_share: { label: '챗봇 학급 공유', tone: 'sage', icon: Share2 },
  chat_session: { label: '챗봇 대화', tone: 'blue', icon: MessageCircle },
};

export function TeacherClassSelector({
  classes,
  selectedClassId,
  onChange,
  label = '학급 선택',
}: {
  classes: TeacherClassSummary[];
  selectedClassId: string;
  onChange: (classId: string) => void;
  label?: string;
}) {
  if (!classes.length) return null;

  if (classes.length === 1) {
    return (
      <div className="teacher-class-pill">
        <School size={17} aria-hidden="true" />
        <span>{classes[0].name}</span>
        <span className="status-pill status-pill--sage">코드 {classes[0].code}</span>
      </div>
    );
  }

  return (
    <label className="teacher-class-select">
      <span>{label}</span>
      <select
        value={selectedClassId}
        onChange={(event) => onChange(event.target.value)}
        aria-label={label}
      >
        {classes.map((item) => (
          <option key={item.id} value={item.id}>
            {item.name} ({item.code})
          </option>
        ))}
      </select>
    </label>
  );
}

export function TeacherNoClassGuide() {
  return (
    <EmptyState
      icon={School}
      tone="sage"
      title="아직 관리하는 학급이 없어요"
      description="먼저 학급을 만들고 학생들에게 참여 코드를 안내해 주세요. 학급이 만들어지면 학생들의 독서 활동을 확인할 수 있어요."
      action={
        <Link to="/teacher/classes" className="btn btn-primary">
          <School size={17} aria-hidden="true" />
          <span>학급 만들러 가기</span>
        </Link>
      }
    />
  );
}

export function TeacherLoadPanel({
  loadingMessage,
  error,
  onRetry,
}: {
  loadingMessage: string;
  error?: string | null;
  onRetry: () => void;
}) {
  if (error) {
    return (
      <div className="surface-card teacher-load-card">
        <p role="alert">{error}</p>
        <button type="button" className="btn btn-soft-sage" onClick={onRetry}>
          다시 시도
        </button>
      </div>
    );
  }
  return (
    <div className="surface-card teacher-load-card" role="status">
      <p>{loadingMessage}</p>
    </div>
  );
}

export function TeacherActivityList({
  activities,
  classId,
  hideStudentName = false,
}: {
  activities: TeacherActivityItem[];
  classId: string;
  hideStudentName?: boolean;
}) {
  if (!activities.length) {
    return (
      <EmptyState
        icon={Sparkles}
        tone="sage"
        title="아직 확인된 학습 활동이 없어요"
        description="학생이 독서 기록을 남기거나 챗봇을 만들고 대화하면 시간순으로 여기에 표시돼요."
      />
    );
  }

  return (
    <ul className="teacher-activity-list">
      {activities.map((item) => {
        const meta = ACTIVITY_META[item.type];
        const Icon = meta.icon;
        const targetHref =
          item.type === 'chatbot_create' || item.type === 'chatbot_share'
            ? item.chatbotId
              ? `/teacher/chatbots/${classId}/${encodeURIComponent(item.chatbotId)}`
              : `/teacher/classes/${classId}/students/${encodeURIComponent(item.studentUid)}?tab=chatbots`
            : item.type === 'chat_session'
              ? `/teacher/classes/${classId}/students/${encodeURIComponent(item.studentUid)}?tab=chats${
                  item.sessionId ? `&session=${encodeURIComponent(item.sessionId)}` : ''
                }`
              : `/teacher/classes/${classId}/students/${encodeURIComponent(item.studentUid)}?tab=records`;

        const subjectLabel = item.characterName
          ? `『${item.bookTitle}』 · ${item.characterName}`
          : `『${item.bookTitle}』`;

        return (
          <li key={item.id} className="teacher-activity-item surface-card">
            <span className={`teacher-activity-item__icon teacher-activity-item__icon--${meta.tone}`} aria-hidden="true">
              <Icon size={18} />
            </span>
            <div className="teacher-activity-item__body">
              <div className="teacher-activity-item__top">
                {!hideStudentName && (
                  <Link
                    to={`/teacher/classes/${classId}/students/${encodeURIComponent(item.studentUid)}`}
                    className="teacher-activity-item__student"
                  >
                    {item.studentNickname}
                  </Link>
                )}
                <span className={`status-pill status-pill--${meta.tone}`}>{meta.label}</span>
                <time className="teacher-activity-item__time">
                  {formatTeacherDateTime(item.occurredAt)}
                </time>
              </div>
              <p className="teacher-activity-item__subject">{subjectLabel}</p>
            </div>
            <Link to={targetHref} className="btn btn-secondary teacher-activity-item__link">
              보기
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export function TeacherChatSessionConversation({
  detail,
  onBack,
  backLabel = '대화 목록으로',
  studentPortfolioUrl,
}: {
  detail: ChatSessionDetail;
  onBack: () => void;
  backLabel?: string;
  studentPortfolioUrl?: string;
}) {
  const { session, messages } = detail;

  return (
    <section className="surface-card teacher-session-detail page-stack" aria-label="대화 상세 기록">
      <div className="teacher-session-detail__header">
        <button type="button" className="btn btn-secondary" onClick={onBack}>
          <ArrowLeft size={16} aria-hidden="true" />
          <span>{backLabel}</span>
        </button>
        {studentPortfolioUrl && (
          <Link to={studentPortfolioUrl} className="btn btn-soft-sage">
            {session.participantNickname} 학생 포트폴리오
          </Link>
        )}
      </div>

      <div className="teacher-session-detail__meta">
        <div>
          <div className="character-card__top"><CharacterEmoji character={session} /><h3>{session.characterName}</h3></div>
          <p>
            『{session.bookTitle}』 · 제작자 {session.chatbotOwnerNickname} · 대화 참여자{' '}
            <strong>{session.participantNickname}</strong>
          </p>
        </div>
        <div className="teacher-session-detail__pills">
          <span className="status-pill status-pill--blue">
            질문 {session.turnCount}회
          </span>
          <span className="status-pill status-pill--beige">
            {formatTeacherDateTime(session.lastMessageAt)}
          </span>
        </div>
      </div>

      {messages.length === 0 ? (
        <p>저장된 메시지가 없어요.</p>
      ) : (
        <div className="teacher-chat-thread" role="log" aria-label="학생과 AI 등장인물의 대화 내용">
          {session.openingMessage && (
            <div className="teacher-chat-bubble teacher-chat-bubble--bot">
              <div className="character-speech__speaker"><CharacterEmoji character={session} className="character-emoji--small" /><strong>{session.characterName}의 첫인사</strong></div>
              <p>{session.openingMessage}</p>
            </div>
          )}
          {messages.map((message) => {
            const isStudent = message.role === 'user';
            return (
              <div
                key={message.id}
                className={`teacher-chat-bubble ${
                  isStudent ? 'teacher-chat-bubble--student' : 'teacher-chat-bubble--bot'
                }`}
              >
                <div className="teacher-chat-bubble__head">
                  {!isStudent && <CharacterEmoji character={session} className="character-emoji--small" />}
                  <strong>
                    {isStudent ? `${session.participantNickname ?? '학생'} (학생)` : `${session.characterName} (AI)`}
                  </strong>
                  <span>{formatTeacherDateTime(message.createdAt)}</span>
                </div>
                <p>{message.content}</p>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
