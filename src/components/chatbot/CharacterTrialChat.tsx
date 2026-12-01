import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { LoaderCircle, RotateCcw, Send, UserRound } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { checkTrialChatAccess, sendTrialQuestion, TrialChatRequestError } from '../../services/trialChatService';
import {
  TRIAL_HISTORY_TURNS,
  TRIAL_QUESTION_LIMIT,
  type CharacterChatbotDraft,
  type TrialTurn,
} from '../../types/chatbot';

interface ChatFailure {
  message: string;
  retryable: boolean;
  signInRequired?: boolean;
}

type AccessState = { phase: 'checking' | 'allowed' } | { phase: 'denied'; failure: ChatFailure };

function failureFor(error: unknown): ChatFailure {
  if (error instanceof TrialChatRequestError) {
    return { message: error.message, retryable: error.status >= 500 || error.status === 429, signInRequired: error.status === 401 };
  }
  return { message: '시험 대화에 연결할 수 없어요. 잠시 후 다시 시도해 주세요.', retryable: true };
}

const QUESTION_EXAMPLES = [
  '왜 그렇게 행동했어?',
  '그때 어떤 기분이었어?',
  '지금도 같은 생각이야?',
  '다시 그때로 돌아간다면 어떻게 할 거야?',
];

type CharacterTrialChatProps =
  | { draft: CharacterChatbotDraft; chatbotId?: string }
  | { shared: Pick<CharacterChatbotDraft, 'characterName' | 'bookTitle'> & { chatbotId: string; classId: string } };

export function CharacterTrialChat(props: CharacterTrialChatProps) {
  const target = 'shared' in props ? props.shared : props;
  const { chatbotId } = target;
  const classId = 'shared' in props ? props.shared.classId : undefined;
  const identity = 'shared' in props ? props.shared : props.draft;
  const { logout } = useAuth();
  const saved = chatbotId !== undefined;
  const chatLabel = saved ? '인물과 대화' : '시험 대화';
  const [access, setAccess] = useState<AccessState>({ phase: 'checking' });
  const [accessAttempt, setAccessAttempt] = useState(0);
  const [history, setHistory] = useState<TrialTurn[]>([]);
  const [question, setQuestion] = useState('');
  const [pendingQuestion, setPendingQuestion] = useState<string | null>(null);
  const [failure, setFailure] = useState<ChatFailure | null>(null);
  const [sending, setSending] = useState(false);
  const requestRef = useRef<AbortController | null>(null);
  const logRef = useRef<HTMLDivElement>(null);
  const questionRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    void checkTrialChatAccess(controller.signal, chatbotId, classId).then(
      () => {
        if (!controller.signal.aborted) setAccess({ phase: 'allowed' });
      },
      (error: unknown) => {
        if (!controller.signal.aborted) setAccess({ phase: 'denied', failure: classId && error instanceof TrialChatRequestError && error.status === 403
          ? { message: '이 계정은 아직 AI 대화를 이용할 수 없어요. 친구가 작성한 해석은 읽을 수 있어요.', retryable: false }
          : failureFor(error) });
      },
    );
    return () => controller.abort();
  }, [accessAttempt, chatbotId, classId]);

  useEffect(() => () => requestRef.current?.abort(), []);

  useEffect(() => {
    const log = logRef.current;
    if (log) log.scrollTop = log.scrollHeight;
  }, [history, pendingQuestion, sending, failure]);

  async function send(text: string) {
    const trimmed = text.trim();
    if (access.phase !== 'allowed' || !trimmed || requestRef.current) return;

    const controller = new AbortController();
    requestRef.current = controller;
    setQuestion('');
    setPendingQuestion(trimmed);
    setFailure(null);
    setSending(true);

    try {
      const turn = { question: trimmed, history: history.slice(-TRIAL_HISTORY_TURNS) };
      const reply = await sendTrialQuestion(
        'shared' in props ? { ...turn, chatbotId: props.shared.chatbotId }
          : props.chatbotId ? { ...turn, chatbotId: props.chatbotId }
            : { ...turn, draft: props.draft },
        controller.signal,
        classId,
      );
      if (controller.signal.aborted) return;
      setHistory((previous) => [...previous, { question: trimmed, reply }]);
      setPendingQuestion(null);
    } catch (error) {
      if (controller.signal.aborted) return;
      if (error instanceof TrialChatRequestError && (error.status === 401 || error.status === 403 || (saved && error.status === 404))) {
        setAccess({ phase: 'denied', failure: failureFor(error) });
        setPendingQuestion(null);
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
    setHistory([]);
    setQuestion('');
    setPendingQuestion(null);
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
  const canCompose = access.phase === 'allowed' && pendingQuestion === null;
  return (
    <section className="draft-chat" aria-labelledby="draft-chat-heading">
      <header className="draft-chat__header">
        <span className="draft-profile__icon"><UserRound size={21} aria-hidden="true" /></span>
        <div>
          <h3 id="draft-chat-heading">{chatLabel} · {name}</h3>
          <p>AI가 구현한 가상의 등장인물이에요. 실제 작품 내용과 다를 수 있어요.</p>
        </div>
        {(history.length > 0 || pendingQuestion || question) && (
          <button type="button" className="btn btn-secondary" onClick={resetChat}>
            <RotateCcw size={16} aria-hidden="true" /> 대화 초기화
          </button>
        )}
      </header>

      {access.phase === 'checking' && <p role="status">{chatLabel} 이용 권한을 확인하고 있어요.</p>}
      {access.phase === 'denied' && (
        <div className="draft-chat__notice">
          <p role="status">{access.failure.message}</p>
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

      {access.phase === 'allowed' && (
        <>
          <div ref={logRef} className="draft-chat__log" role="log" aria-label={`${chatLabel} 내용`} tabIndex={0}>
            {saved ? (
              <div className="draft-chat__bubble">
                <strong>{name}</strong>
                <p>안녕! 내 이름은 {name}. 『{identity.bookTitle}』에 나와. 내 마음이나 내가 한 선택에 대해 궁금한 게 있니?</p>
              </div>
            ) : history.length === 0 && !pendingQuestion && <p>책 속 이야기나 인물의 마음에 대해 질문해 보세요.</p>}
            {history.map(({ question: asked, reply }, index) => (
              <div className="draft-chat__turn" key={index}>
                <div className="draft-chat__bubble draft-chat__bubble--student">
                  <strong>나</strong><p>{asked}</p>
                </div>
                <div className="draft-chat__bubble">
                  <strong>{name}</strong><p>{reply}</p>
                </div>
              </div>
            ))}
            {pendingQuestion && (
              <div className="draft-chat__bubble draft-chat__bubble--student">
                <strong>나</strong><p>{pendingQuestion}</p>
              </div>
            )}
            {sending && <p className="draft-chat__loading" role="status">
              <LoaderCircle size={16} aria-hidden="true" /> 답을 생각하고 있어요…
            </p>}
          </div>

          {failure && (
            <div className="draft-chat__notice">
              <p className="draft-error" role="alert">{failure.message}</p>
              {failure.retryable && pendingQuestion && (
                <button type="button" className="btn btn-secondary" onClick={() => void send(pendingQuestion)}>다시 시도하기</button>
              )}
              <button type="button" className="btn btn-secondary" onClick={() => {
                setQuestion(pendingQuestion ?? '');
                setPendingQuestion(null);
                setFailure(null);
                requestAnimationFrame(() => questionRef.current?.focus());
              }}>질문 고치기</button>
            </div>
          )}

          {saved && (
            <details className="draft-chat__examples">
              <summary>어떤 질문을 해 볼까요?</summary>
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
