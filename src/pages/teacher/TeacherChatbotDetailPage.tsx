import { CharacterEmoji } from '../../components/chatbot/CharacterEmoji';
import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  BookOpenCheck,
  Bot,
  MessageCircle,
  ShieldOff,
  UserRound,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import {
  fetchTeacherChatbotDetail,
  fetchTeacherStudentChatSession,
  unshareTeacherChatbot,
} from '../../services/teacherService';
import { CharacterTrialChat } from '../../components/chatbot/CharacterTrialChat';
import { DRAFT_STEPS } from '../../components/chatbot/characterDraftFields';
import { EmptyState } from '../../components/EmptyState';
import { PageHeader } from '../../components/PageHeader';
import { formatTeacherDateTime } from '../../components/teacher/teacherFormat';
import {
  TeacherChatSessionConversation,
  TeacherLoadPanel,
} from '../../components/teacher/TeacherShared';
import { useTeacherQuery } from '../../components/teacher/useTeacherQuery';
import type { ChatSessionDetail } from '../../types/teacher';
import './TeacherChatbotDetailPage.css';

const ALL_DRAFT_FIELDS = [...DRAFT_STEPS[0].fields, ...DRAFT_STEPS[1].fields];

function UnshareConfirmDialog({
  characterName,
  className,
  pending,
  error,
  onCancel,
  onConfirm,
}: {
  characterName: string;
  className: string;
  pending: boolean;
  error: string;
  onCancel: () => void;
  onConfirm: () => Promise<void>;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    dialogRef.current?.showModal();
  }, []);

  return (
    <dialog
      ref={dialogRef}
      className="chat-delete-dialog surface-card"
      aria-labelledby="unshare-chatbot-title"
      onCancel={(event) => {
        event.preventDefault();
        if (!pending) onCancel();
      }}
    >
      <h2 id="unshare-chatbot-title">『{characterName}』의 학급 공유를 해제할까요?</h2>
      <p>
        {className} 학급 친구들에게만 보이지 않게 됩니다. 학생이 만든 챗봇 원본과 개인 챗봇 목록, 기존 대화 기록은 모두 그대로 유지됩니다.
      </p>
      {error && <p className="draft-error" role="alert">{error}</p>}
      <div className="chat-gallery-actions">
        <button type="button" className="btn btn-secondary" disabled={pending} onClick={onCancel}>
          취소
        </button>
        <button type="button" className="btn btn-primary" disabled={pending} onClick={() => void onConfirm()}>
          {pending ? '공유 해제 중…' : '학급 공유 해제'}
        </button>
      </div>
    </dialog>
  );
}

export function TeacherChatbotDetailPage() {
  const { userProfile } = useAuth();
  const { classId, chatbotId } = useParams();

  const [showPreviewChat, setShowPreviewChat] = useState(false);
  const [showUnshareDialog, setShowUnshareDialog] = useState(false);
  const [unsharing, setUnsharing] = useState(false);
  const [unshareError, setUnshareError] = useState('');
  const [statusMessage, setStatusMessage] = useState('');

  const [selectedSession, setSelectedSession] = useState<ChatSessionDetail | null>(null);
  const [sessionLoading, setSessionLoading] = useState(false);
  const [sessionError, setSessionError] = useState<string | null>(null);

  const teacherUid = userProfile?.uid;
  const { data, error, reload } = useTeacherQuery(
    teacherUid && classId && chatbotId ? `bot:${teacherUid}:${classId}:${chatbotId}` : null,
    () => fetchTeacherChatbotDetail(teacherUid!, classId!, chatbotId!),
  );

  if (!teacherUid || !classId || !chatbotId) return null;

  async function openSession(participantUid: string, sessionId: string) {
    if (!teacherUid || !classId) return;
    setSessionLoading(true);
    setSessionError(null);
    try {
      const detail = await fetchTeacherStudentChatSession(teacherUid, classId, participantUid, sessionId);
      setSelectedSession(detail);
    } catch (err) {
      setSessionError(err instanceof Error ? err.message : '대화 내용을 불러오지 못했어요.');
    } finally {
      setSessionLoading(false);
    }
  }

  async function handleConfirmUnshare() {
    if (!teacherUid || !classId || !chatbotId || unsharing) return;
    setUnsharing(true);
    setUnshareError('');
    try {
      await unshareTeacherChatbot(teacherUid, classId, chatbotId);
      setShowUnshareDialog(false);
      setStatusMessage('학급 공유를 해제했어요. 학생의 원본 챗봇과 대화 기록은 그대로 유지됩니다.');
      reload();
    } catch (err) {
      setUnshareError(err instanceof Error ? err.message : '학급 공유를 해제하지 못했어요.');
    } finally {
      setUnsharing(false);
    }
  }

  return (
    <div className="page-stack">
      <div className="student-detail-nav">
        <Link to={`/teacher/chatbots?classId=${classId}`} className="btn btn-soft-sage">
          <ArrowLeft size={16} aria-hidden="true" />
          <span>챗봇 관리로 돌아가기</span>
        </Link>
        {data && (
          <Link
            to={`/teacher/classes/${classId}/students/${encodeURIComponent(data.chatbot.ownerUid)}`}
            className="btn btn-secondary"
          >
            <UserRound size={16} aria-hidden="true" />
            <span>{data.chatbot.ownerNickname} 학생 포트폴리오</span>
          </Link>
        )}
      </div>

      {statusMessage && (
        <p className="chat-gallery-status" role="status">
          {statusMessage}
        </p>
      )}

      {!data ? (
        <TeacherLoadPanel
          loadingMessage="챗봇 상세 정보를 불러오고 있어요…"
          error={error}
          onRetry={reload}
        />
      ) : (
        <>
          <PageHeader
            title={data.chatbot.characterName}
            description={`『${data.chatbot.bookTitle}』 · 제작 학생 ${data.chatbot.ownerNickname} · ${data.classInfo.name}`}
            actions={
              <div className="chat-gallery-actions">
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => setShowPreviewChat((prev) => !prev)}
                >
                  <MessageCircle size={17} aria-hidden="true" />
                  <span>{showPreviewChat ? '교사 체험 닫기' : '교사 챗봇 체험'}</span>
                </button>
                {data.chatbot.isSharedInClass && (
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => {
                      setUnshareError('');
                      setShowUnshareDialog(true);
                    }}
                  >
                    <ShieldOff size={16} aria-hidden="true" />
                    <span>학급 공유 해제</span>
                  </button>
                )}
              </div>
            }
          />

          <section className="surface-card teacher-chatbot-meta">
            <div className="teacher-chatbot-meta__pills">
              <CharacterEmoji character={data.chatbot} />
              <span
                className={`status-pill ${
                  data.chatbot.isSharedInClass ? 'status-pill--sage' : 'status-pill--lavender'
                }`}
              >
                {data.chatbot.isSharedInClass ? '학급 공유 중' : '비공개'}
              </span>
              <span className="status-pill status-pill--blue">
                담당 학급 대화 {data.sessions.length}세션
              </span>
              <span className="status-pill status-pill--beige">
                제작일 {formatTeacherDateTime(data.chatbot.createdAt)}
              </span>
            </div>

            {data.relatedRecords.length > 0 && (
              <div className="teacher-chatbot-related">
                <span>연결된 학생 독서 기록 {data.relatedRecords.length}건이 있어요.</span>
                <Link
                  to={`/teacher/classes/${classId}/students/${encodeURIComponent(data.chatbot.ownerUid)}?tab=records`}
                  className="btn btn-soft-sage"
                >
                  <BookOpenCheck size={16} aria-hidden="true" />
                  <span>관련 독서 기록 보기</span>
                </Link>
              </div>
            )}
          </section>

          {/* 5-4. 교사 챗봇 체험 */}
          {showPreviewChat && (
            <section className="surface-card teacher-chatbot-preview" aria-label="교사 챗봇 체험">
              <CharacterTrialChat
                shared={{
                  characterName: data.chatbot.characterName,
                  bookTitle: data.chatbot.bookTitle,
                  avatarEmoji: data.chatbot.avatarEmoji,
                  chatbotId: data.chatbot.id,
                  classId: data.classInfo.id,
                }}
                teacherPreview
              />
            </section>
          )}

          {/* 5-3. 학생이 직접 작성한 등장인물 설정 원본 */}
          <section className="surface-card teacher-chatbot-draft" aria-labelledby="chatbot-original-heading">
            <div className="teacher-chatbot-draft__head">
              <div>
                <h2 id="chatbot-original-heading" className="section-heading">
                  학생이 작성한 등장인물 설정 원본
                </h2>
                <p className="teacher-section__subtext">
                  학생이 직접 입력한 학습 산출물입니다. 교사 화면에서는 원본 내용을 수정하거나 삭제하지 않고 그대로 열람합니다.
                </p>
              </div>
              <span className="status-pill status-pill--sage">원본 유지</span>
            </div>

            <dl className="student-record-answers">
              {ALL_DRAFT_FIELDS.map(({ name, label }) => (
                <div key={name} className="student-record-answer">
                  <dt>{label}</dt>
                  <dd>{data.chatbot.draft[name]}</dd>
                </div>
              ))}
            </dl>
          </section>

          {/* 5-3. 해당 챗봇을 이용한 담당 학급 학생들의 대화 기록 */}
          <section className="page-stack" aria-labelledby="chatbot-sessions-heading">
            <div>
              <h2 id="chatbot-sessions-heading" className="section-heading">
                이 학급 학생들의 대화 기록
              </h2>
              <p className="teacher-section__subtext">
                {data.classInfo.name} 소속 학생이 이 챗봇과 나눈 대화만 표시됩니다. (교사 체험 대화 및 타 학급 학생 대화 제외)
              </p>
            </div>

            {selectedSession ? (
              <TeacherChatSessionConversation
                detail={selectedSession}
                onBack={() => setSelectedSession(null)}
                backLabel="대화 목록으로"
                studentPortfolioUrl={`/teacher/classes/${classId}/students/${encodeURIComponent(
                  selectedSession.session.participantUid,
                )}`}
              />
            ) : sessionLoading ? (
              <TeacherLoadPanel
                loadingMessage="대화 내역을 불러오고 있어요…"
                onRetry={() => {}}
              />
            ) : sessionError ? (
              <TeacherLoadPanel
                loadingMessage=""
                error={sessionError}
                onRetry={() => setSessionError(null)}
              />
            ) : data.sessions.length === 0 ? (
              <EmptyState
                icon={Bot}
                tone="blue"
                title="아직 이 챗봇과 나눈 학급 학생 대화가 없어요"
                description="담당 학급 학생이 이 챗봇과 대화를 나누면 대화 참여 학생별로 이곳에 기록됩니다."
              />
            ) : (
              <div className="student-sessions-grid">
                {data.sessions.map((session) => (
                  <article key={session.id} className="surface-card student-session-card">
                    <div className="student-record-card__badges">
                      <span className="status-pill status-pill--sage">
                        대화 학생 · {session.participantNickname}
                      </span>
                      <span className="status-pill status-pill--blue">
                        질문 {session.turnCount}회
                      </span>
                    </div>
                    <p className="student-session-card__meta">
                      최근 대화 {formatTeacherDateTime(session.lastMessageAt)}
                    </p>
                    <div className="chat-gallery-actions">
                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={() => void openSession(session.participantUid, session.id)}
                      >
                        대화 내용 보기
                      </button>
                      <Link
                        to={`/teacher/classes/${classId}/students/${encodeURIComponent(session.participantUid)}`}
                        className="btn btn-secondary"
                      >
                        학생 보기
                      </Link>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>

          {showUnshareDialog && (
            <UnshareConfirmDialog
              characterName={data.chatbot.characterName}
              className={data.classInfo.name}
              pending={unsharing}
              error={unshareError}
              onCancel={() => setShowUnshareDialog(false)}
              onConfirm={handleConfirmUnshare}
            />
          )}
        </>
      )}
    </div>
  );
}
