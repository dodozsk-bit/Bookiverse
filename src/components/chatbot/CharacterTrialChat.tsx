import { Link } from 'react-router-dom';
import { AI_CLASS_REQUIRED } from '../../types/aiAccess';
import { DEFAULT_OPENING_MESSAGE, resolvedCharacterProfile, type CharacterProfile } from '../../types/characterProfile';
import { CharacterEmoji } from './CharacterEmoji';
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { History, LoaderCircle, RotateCcw, Send, ShieldCheck } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import {
  checkTrialChatAccess,
  getOwnChatSessionDetail,
  listOwnChatSessions,
  sendTrialQuestion,
  TrialChatRequestError,
} from '../../services/trialChatService';
import {
  TRIAL_HISTORY_TURNS,
  TRIAL_QUESTION_LIMIT,
  type CharacterChatbotDraft,
  type TrialTurn,
} from '../../types/chatbot';
import type { ChatSessionDetail, ChatSessionSummary } from '../../types/teacher';

interface ChatFailure {
  message: string;
  retryable: boolean;
  signInRequired?: boolean;
  classRequired?: boolean;
}

type AccessState = { phase: 'checking' | 'allowed' } | { phase: 'denied'; failure: ChatFailure };

function failureFor(error: unknown): ChatFailure {
  if (error instanceof TrialChatRequestError) {
    return {
      message: error.message,
      retryable: error.status >= 500 || error.status === 429,
      signInRequired: error.status === 401,
      classRequired: error.code === AI_CLASS_REQUIRED,
    };
  }
  return { message: '시험 대화에 연결할 수 없어요. 잠시 후 다시 시도해 주세요.', retryable: true };
}

const QUESTION_EXAMPLES = [
  '왜 그렇게 행동했어?',
  '그때 어떤 기분이었어?',
  '지금도 같은 생각이야?',
  '다시 그때로 돌아간다면 어떻게 할 거야?',
];

const dateFormatter = new Intl.DateTimeFormat('ko-KR', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Asia/Seoul',
});

type CharacterTrialChatProps =
  | { draft: CharacterChatbotDraft & CharacterProfile; chatbotId?: string; teacherPreview?: boolean }
  | {
      shared: Pick<CharacterChatbotDraft, 'characterName' | 'bookTitle'> & CharacterProfile & {
        chatbotId: string;
        classId: string;
      };
      teacherPreview?: boolean;
    };

export function CharacterTrialChat(props: CharacterTrialChatProps) {
  const target = 'shared' in props ? props.shared : props;
  const { chatbotId } = target;
  const classId = 'shared' in props ? props.shared.classId : undefined;
  const identity = 'shared' in props ? props.shared : props.draft;
  const teacherPreview = Boolean(props.teacherPreview);
  const { userProfile, logout } = useAuth();
  const isStudentAccount = userProfile?.role === 'student';
  const saved = chatbotId !== undefined;
  const canPersist = saved && !teacherPreview && isStudentAccount;
  const chatLabel = teacherPreview ? '교사 체험 대화' : saved ? '인물과 대화' : '시험 대화';

  const [access, setAccess] = useState<AccessState>({ phase: 'checking' });
  const [savedProfile, setSavedProfile] = useState<CharacterProfile>();
  const [accessAttempt, setAccessAttempt] = useState(0);
  const [sessionId, setSessionId] = useState(() => crypto.randomUUID());
  const [sessionProfile, setSessionProfile] = useState<CharacterProfile>();
  const [history, setHistory] = useState<TrialTurn[]>([]);
  const [question, setQuestion] = useState('');
  const [pendingTurn, setPendingTurn] = useState<{ question: string; turnId: string } | null>(null);
  const [failure, setFailure] = useState<ChatFailure | null>(null);
  const [sending, setSending] = useState(false);
  const profile = resolvedCharacterProfile({ ...identity, ...savedProfile, ...sessionProfile });

  const [showPastSessions, setShowPastSessions] = useState(false);
  const [pastSessions, setPastSessions] = useState<ChatSessionSummary[] | null>(null);
  const [pastError, setPastError] = useState('');
  const [selectedSession, setSelectedSession] = useState<ChatSessionDetail | null>(null);
  const [loadingSessionDetail, setLoadingSessionDetail] = useState(false);

  const requestRef = useRef<AbortController | null>(null);
  const logRef = useRef<HTMLDivElement>(null);
  const questionRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    void checkTrialChatAccess(controller.signal, chatbotId, classId, teacherPreview && Boolean(classId)).then(
      (data) => {
        if (!controller.signal.aborted) {
          setSavedProfile(data);
          setAccess({ phase: 'allowed' });
        }
      },
      (error: unknown) => {
        if (!controller.signal.aborted) {
          setAccess({
            phase: 'denied',
            failure:
              classId && !teacherPreview && error instanceof TrialChatRequestError && error.status === 403 && error.code !== AI_CLASS_REQUIRED
                ? { message: '이 계정은 아직 AI 대화를 이용할 수 없어요. 친구가 작성한 해석은 읽을 수 있어요.', retryable: false }
                : failureFor(error),
          });
        }
      },
    );
    return () => controller.abort();
  }, [accessAttempt, chatbotId, classId, teacherPreview]);

  useEffect(() => () => requestRef.current?.abort(), []);

  useEffect(() => {
    const log = logRef.current;
    if (log) log.scrollTop = log.scrollHeight;
  }, [history, pendingTurn, sending, failure]);

  useEffect(() => {
    if (!showPastSessions || !canPersist || !chatbotId) return;
    const controller = new AbortController();
    void listOwnChatSessions(controller.signal, chatbotId, classId).then(
      (sessions) => {
        if (!controller.signal.aborted) {
          setPastError('');
          setPastSessions(sessions);
        }
      },
      (error) => {
        if (!controller.signal.aborted) {
          setPastError(error instanceof Error ? error.message : '지난 대화 기록을 불러오지 못했어요.');
        }
      },
    );
    return () => controller.abort();
  }, [showPastSessions, canPersist, chatbotId, classId, history.length]);

  async function openPastSession(targetSessionId: string) {
    setLoadingSessionDetail(true);
    setPastError('');
    const controller = new AbortController();
    try {
      const detail = await getOwnChatSessionDetail(controller.signal, targetSessionId);
      setSelectedSession(detail);
    } catch (error) {
      setPastError(error instanceof Error ? error.message : '대화 내용을 불러오지 못했어요.');
    } finally {
      setLoadingSessionDetail(false);
    }
  }

  async function send(text: string, existingTurnId?: string) {
    const trimmed = text.trim();
    if (access.phase !== 'allowed' || !trimmed || requestRef.current) return;

    const controller = new AbortController();
    const turnId = existingTurnId ?? crypto.randomUUID();
    requestRef.current = controller;
    setQuestion('');
    setPendingTurn({ question: trimmed, turnId });
    setFailure(null);
    setSending(true);

    try {
      const baseTurn = { question: trimmed, history: history.slice(-TRIAL_HISTORY_TURNS) };
      const payload =
        'shared' in props
          ? {
              ...baseTurn,
              chatbotId: props.shared.chatbotId,
              ...(canPersist ? { sessionId, turnId } : {}),
            }
          : props.chatbotId
            ? {
                ...baseTurn,
                chatbotId: props.chatbotId,
                ...(canPersist ? { sessionId, turnId } : {}),
              }
            : (() => {
                const { openingMessage, ...fields } = props.draft;
                const draft = { ...fields };
                delete draft.avatarEmoji;
                return {
                  ...baseTurn,
                  draft,
                  ...(openingMessage?.trim() && openingMessage.trim() !== DEFAULT_OPENING_MESSAGE ? { openingMessage: openingMessage.trim() } : {}),
                };
              })();

      const { reply, profile: turnProfile } = await sendTrialQuestion(payload, controller.signal, classId, teacherPreview && Boolean(classId));
      if (controller.signal.aborted) return;
      if (turnProfile.openingMessage) setSessionProfile(turnProfile);
      setHistory((previous) => [...previous, { question: trimmed, reply }]);
      setPendingTurn(null);
    } catch (error) {
      if (controller.signal.aborted) return;
      if (error instanceof TrialChatRequestError && (error.status === 401 || error.status === 403 || (saved && error.status === 404))) {
        setAccess({ phase: 'denied', failure: failureFor(error) });
        setPendingTurn(null);
      } else {
        setFailure(failureFor(error));
      }
    } finally {
      if (requestRef.current === controller) {
        requestRef.current = null;
        setSending(false);
      }
    }
  }

  function resetChat() {
    requestRef.current?.abort();
    requestRef.current = null;
    setSessionId(crypto.randomUUID());
    setSessionProfile(undefined);
    setHistory([]);
    setQuestion('');
    setPendingTurn(null);
    setFailure(null);
    setSending(false);
    questionRef.current?.focus();
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void send(question);
  }

  function handleEnter(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing || event.keyCode === 229) return;
    event.preventDefault();
    event.currentTarget.form?.requestSubmit();
  }

  const name = identity.characterName.trim();
  const canCompose = access.phase === 'allowed' && pendingTurn === null;
  return (
    <section className={`draft-chat${saved ? ' draft-chat--saved' : ''}`} aria-labelledby="draft-chat-heading">
      <header className="draft-chat__header">
        <CharacterEmoji character={{ ...identity, ...profile }} className="draft-profile__icon draft-chat__avatar" />
        <div>
          <h3 id="draft-chat-heading">{name} · {chatLabel}</h3>
          <p className="draft-chat__book">『{identity.bookTitle}』</p>
          <p>AI가 구현한 가상의 등장인물이에요. 실제 작품 내용과 다를 수 있어요.</p>
        </div>
        <div className="chat-gallery-actions">
          {canPersist && (
            <button
              type="button"
              className="btn btn-soft-sage"
              aria-expanded={showPastSessions}
              aria-controls="draft-chat-saved-sessions"
              onClick={() => {
                setShowPastSessions((prev) => !prev);
                setSelectedSession(null);
              }}
            >
              <History size={16} aria-hidden="true" /> {showPastSessions ? '기록 닫기' : '지난 대화 기록'}
            </button>
          )}
          {(history.length > 0 || pendingTurn || question) && (
            <button type="button" className="btn btn-secondary" onClick={resetChat}>
              <RotateCcw size={16} aria-hidden="true" /> 새 대화 시작
            </button>
          )}
        </div>
      </header>

      {teacherPreview && (
        <p className="status-pill status-pill--lavender" role="note">
          <ShieldCheck size={14} aria-hidden="true" /> 교사 체험 모드입니다. 이 대화는 학생 대화 기록 및 학급 통계에 저장되지 않아요.
        </p>
      )}

      {showPastSessions && canPersist && (
        <section id="draft-chat-saved-sessions" className="surface-card library-panel page-stack" aria-label="저장된 대화 세션 목록">
          <div className="chat-gallery-actions">
            <h4>나의 지난 대화 세션</h4>
            {selectedSession && (
              <button type="button" className="btn btn-secondary" onClick={() => setSelectedSession(null)}>
                목록으로
              </button>
            )}
          </div>
          {pastError && <p role="alert">{pastError}</p>}
          {loadingSessionDetail ? (
            <p role="status">대화 내용을 불러오고 있어요…</p>
          ) : selectedSession ? (
            <PersonalChatTranscript detail={selectedSession} />
          ) : !pastSessions ? (
            <p role="status">대화 기록을 불러오고 있어요…</p>
          ) : pastSessions.length === 0 ? (
            <p>아직 이 챗봇과 나눈 저장된 대화가 없어요.</p>
          ) : (
            <ul className="library-simple-list">
              {pastSessions.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => void openPastSession(item.id)}
                  >
                    {dateFormatter.format(item.lastMessageAt)} · 질문 {item.turnCount}회
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {access.phase === 'checking' && <p role="status">{chatLabel} 이용 권한을 확인하고 있어요.</p>}
      {access.phase === 'denied' && (
        <div className="draft-chat__notice">
          <p role="status">{access.failure.message}</p>
          {access.failure.classRequired && <Link to="/classes" className="btn btn-soft-sage">학급 참여하기</Link>}
          {saved && access.failure.signInRequired && (
            <button type="button" className="btn btn-secondary" onClick={() => void logout()}>
              다시 로그인하기
            </button>
          )}
          {access.failure.retryable && (
            <button type="button" className="btn btn-secondary" onClick={() => {
              setAccess({ phase: 'checking' });
              setAccessAttempt((previous) => previous + 1);
            }}>다시 연결하기</button>
          )}
        </div>
      )}

      {access.phase === 'allowed' && !selectedSession && (
        <>
          <div ref={logRef} className="draft-chat__log" role="log" aria-label={`${chatLabel} 내용`} tabIndex={0}>
            <CharacterSpeech character={{ ...identity, ...profile }} message={profile.openingMessage.trim() || DEFAULT_OPENING_MESSAGE} />
            {history.map(({ question: asked, reply }, index) => (
              <div className="draft-chat__turn" key={index}>
                <div className="draft-chat__bubble draft-chat__bubble--student">
                  <strong>{teacherPreview ? '선생님' : '나'}</strong><p>{asked}</p>
                </div>
                <CharacterSpeech character={{ ...identity, ...profile }} message={reply} />
              </div>
            ))}
            {pendingTurn && (
              <div className="draft-chat__bubble draft-chat__bubble--student">
                <strong>{teacherPreview ? '선생님' : '나'}</strong><p>{pendingTurn.question}</p>
              </div>
            )}
            {sending && <p className="draft-chat__loading" role="status">
              <LoaderCircle size={16} aria-hidden="true" /> 답을 생각하고 있어요…
            </p>}
          </div>

          {failure && (
            <div className="draft-chat__notice">
              <p className="draft-error" role="alert">{failure.message}</p>
              {failure.retryable && pendingTurn && (
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => void send(pendingTurn.question, pendingTurn.turnId)}
                >
                  다시 시도하기
                </button>
              )}
              <button type="button" className="btn btn-secondary" onClick={() => {
                setQuestion(pendingTurn?.question ?? '');
                setPendingTurn(null);
                setFailure(null);
                requestAnimationFrame(() => questionRef.current?.focus());
              }}>질문 고치기</button>
            </div>
          )}

          {saved && (
            <details className="draft-chat__examples">
              <summary>추천 질문 보기</summary>
              <p>인물의 마음이나 선택이 궁금하다면 예시를 골라 내 말로 바꿔 보세요.</p>
              <div className="draft-chat__notice">
                {QUESTION_EXAMPLES.map((example) => (
                  <button
                    key={example}
                    type="button"
                    className="btn btn-secondary"
                    disabled={!canCompose}
                    onClick={() => {
                      setQuestion(example);
                      questionRef.current?.focus();
                    }}
                  >{example}</button>
                ))}
              </div>
            </details>
          )}

          <form className="draft-chat__compose-form" onSubmit={submit}>
            <label htmlFor="draft-chat-question">인물에게 묻고 싶은 말</label>
            <div className="draft-chat__composer">
              <textarea
                id="draft-chat-question"
                ref={questionRef}
                rows={2}
                placeholder={`${name}에게 궁금한 것을 물어보세요.`}
                value={question}
                maxLength={TRIAL_QUESTION_LIMIT}
                disabled={!canCompose}
                aria-describedby="draft-chat-hint"
                onChange={(event) => setQuestion(event.target.value)}
                onKeyDown={handleEnter}
              />
              <button type="submit" className="btn btn-primary" disabled={!canCompose || !question.trim()}>
                <Send size={17} aria-hidden="true" /> 보내기
              </button>
            </div>
            <p id="draft-chat-hint">실명이나 연락처는 적지 마세요. Enter로 보내고 Shift+Enter로 줄을 바꿀 수 있어요. · {question.length} / {TRIAL_QUESTION_LIMIT}자</p>
          </form>
        </>
      )}
    </section>
  );
}

function CharacterSpeech({ character, message }: {
  character: Pick<CharacterChatbotDraft, 'characterName' | 'bookTitle'> & CharacterProfile;
  message: string;
}) {
  return (
    <div className="draft-chat__bubble">
      <div className="character-speech__speaker">
        <CharacterEmoji character={character} className="character-emoji--small" />
        <strong>{character.characterName}</strong>
      </div>
      <p>{message}</p>
    </div>
  );
}

export function PersonalChatTranscript({ detail }: { detail: ChatSessionDetail }) {
  return (
    <div className="page-stack">
      <p>
        <strong>{detail.session.characterName}</strong> ·{' '}
        {dateFormatter.format(detail.session.lastMessageAt)} · {detail.session.turnCount}회 질문
      </p>
      <div className="draft-chat__log" tabIndex={0} aria-label="지난 대화 내용">
        {detail.session.openingMessage && (
          <CharacterSpeech character={detail.session} message={detail.session.openingMessage} />
        )}
        {detail.messages.map((msg) => (
          msg.role === 'assistant'
            ? <CharacterSpeech key={msg.id} character={detail.session} message={msg.content} />
            : <div key={msg.id} className="draft-chat__bubble draft-chat__bubble--student"><strong>나</strong><p>{msg.content}</p></div>
        ))}
      </div>
    </div>
  );
}
