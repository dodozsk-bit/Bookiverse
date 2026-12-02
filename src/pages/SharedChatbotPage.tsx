import { CharacterEmoji } from '../components/chatbot/CharacterEmoji';
import { RecordEditor } from '../components/library/RecordEditor';
import { readReflectionContext } from '../services/libraryService';
import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, BookOpen } from 'lucide-react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { PageHeader } from '../components/PageHeader';
import { CharacterTrialChat } from '../components/chatbot/CharacterTrialChat';
import { DRAFT_STEPS } from '../components/chatbot/characterDraftFields';
import { useAuth } from '../contexts/AuthContext';
import { getSharedChatbotCard, getSharedInterpretation, removeSharedChatbot } from '../services/classService';
import type { SharedChatbotCard, SharedChatbotInterpretation } from '../types/chatbot';
import './CreateChatbotPage.css';

const INTERPRETATION_FIELDS = [...DRAFT_STEPS[0].fields, ...DRAFT_STEPS[1].fields]
  .filter(({ name }) => name !== 'bookTitle' && name !== 'characterName');

function errorText(error: unknown) {
  return error instanceof Error ? error.message : '챗봇을 불러오지 못했어요.';
}

function Interpretation({ uid, classId, chatbotId, teacher, back, hasOpenedChat, onClose }: {
  uid: string;
  classId: string;
  chatbotId: string;
  teacher: boolean;
  back: string;
  hasOpenedChat: boolean;
  onClose: () => void;
}) {
  const navigate = useNavigate();
  const heading = useRef<HTMLHeadingElement>(null);
  const busy = useRef(false);
  const [result, setResult] = useState<SharedChatbotInterpretation | null>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [confirming, setConfirming] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [removeError, setRemoveError] = useState('');
  const [reflection, setReflection] = useState<Awaited<ReturnType<typeof readReflectionContext>> | null>(null);
  const [reflectionLoading, setReflectionLoading] = useState(false);
  const [reflectionError, setReflectionError] = useState('');
  const [savedBook, setSavedBook] = useState('');
  const reflectionBusy = useRef(false);

  async function beginReflection() {
    if (reflectionBusy.current) return;
    reflectionBusy.current = true;
    setReflectionLoading(true);
    setReflectionError('');
    setSavedBook('');
    try {
      setReflection(await readReflectionContext(uid, classId, chatbotId));
    } catch (error) {
      setReflectionError(errorText(error));
    } finally {
      reflectionBusy.current = false;
      setReflectionLoading(false);
    }
  }

  useEffect(() => { heading.current?.focus(); }, []);
  useEffect(() => {
    let active = true;
    void getSharedInterpretation(uid, classId, chatbotId).then(
      (data) => { if (active) setResult(data); },
      (failure) => { if (active) setError(errorText(failure)); },
    );
    return () => { active = false; };
  }, [uid, classId, chatbotId, attempt]);

  async function remove() {
    if (busy.current) return;
    busy.current = true;
    setRemoving(true);
    setRemoveError('');
    try {
      await removeSharedChatbot(uid, classId, chatbotId);
      navigate(back, { replace: true });
    } catch (failure) {
      setRemoveError(errorText(failure));
    } finally {
      setRemoving(false);
      busy.current = false;
    }
  }

  const title = <h2 ref={heading} tabIndex={-1}>친구가 해석한 등장인물</h2>;
  return (
    <section className="draft-panel surface-card page-stack">
      {title}
      {error ? (
        <div>
          <p role="alert">{error}</p>
          <button type="button" className="btn btn-secondary" onClick={() => {
            setError('');
            setAttempt((previous) => previous + 1);
          }}>다시 시도</button>
        </div>
      ) : !result ? <p role="status">친구의 해석을 불러오고 있어요…</p> : (
        <>
          <div>
            <div className="character-card__top"><CharacterEmoji character={result.card} /><h3>{result.card.characterName}</h3></div>
            <p>『{result.card.bookTitle}』 · 만든 친구 {result.card.creatorNickname}</p>
          </div>
          <dl className="draft-profile__details">
            {INTERPRETATION_FIELDS.map(({ name, label }) => {
              const value = result.draft[name];
              return value === undefined ? null : (
                <div className="draft-profile__detail" key={name}>
                  <dt>{label}</dt>
                  <dd><p className="shared-interpretation-text">{value}</p></dd>
                </div>
              );
            })}
          </dl>
          <p>내가 생각한 등장인물과 친구가 생각한 등장인물은 어떤 점이 같고 다른가요?</p>
          {!teacher && (
            <>
              {!reflection && <div><button type="button" className="btn btn-soft-sage" disabled={reflectionLoading}
                onClick={() => void beginReflection()}>{reflectionLoading ? '도서를 확인하고 있어요…' : '나의 생각 돌아보기'}</button></div>}
              {reflectionError && <p role="alert">{reflectionError}</p>}
              {savedBook && <p role="status">해석 탐색 기록을 저장했어요.{' '}
                <Link to={`/library/${savedBook}?tab=reflection`}>나의 서재에서 보기</Link></p>}
              {reflection && <RecordEditor uid={uid} source={{ kind: 'reflection', classId, chatbotId }}
                bookToAdd={reflection.needsBook ? reflection.bookTitle : undefined}
                onClose={() => setReflection(null)} onSaved={(bookId) => { setSavedBook(bookId); setReflection(null); }} />}
            </>
          )}
          {teacher && (
            <div className="page-stack">
              {confirming ? (
                <>
                  <p>이 학급에서 챗봇 공유를 해제할까요?</p>
                  <div className="chat-gallery-actions">
                    <button type="button" className="btn btn-primary" disabled={removing}
                      onClick={() => void remove()}>{removing ? '해제 중…' : '공유 해제하기'}</button>
                    <button type="button" className="btn btn-secondary" disabled={removing}
                      onClick={() => { setConfirming(false); setRemoveError(''); }}>취소</button>
                  </div>
                </>
              ) : (
                <div>
                  <button type="button" className="btn btn-secondary"
                    onClick={() => setConfirming(true)}>이 학급에서 공유 해제</button>
                </div>
              )}
              {removeError && <p role="alert">{removeError}</p>}
            </div>
          )}
        </>
      )}
      {(!teacher || result) && !reflection && (
        <div><button type="button" className="btn btn-primary" disabled={removing} onClick={onClose}>
          {hasOpenedChat ? '다시 대화하기' : '대화하기'}
        </button></div>
      )}
    </section>
  );
}

function SharedChatbotSession({ uid, classId, chatbotId, back, teacher }: {
  uid: string;
  classId: string;
  chatbotId: string;
  back: string;
  teacher: boolean;
}) {
  const [card, setCard] = useState<SharedChatbotCard | null>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [showInterpretation, setShowInterpretation] = useState(teacher);
  const [hasOpenedChat, setHasOpenedChat] = useState(!teacher);
  const openButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!hasOpenedChat) return;
    let active = true;
    void getSharedChatbotCard(uid, classId, chatbotId).then(
      (data) => { if (active) setCard(data); },
      (failure) => { if (active) setError(errorText(failure)); },
    );
    return () => { active = false; };
  }, [uid, classId, chatbotId, hasOpenedChat, attempt]);

  return (
    <div className="page-stack">
      <div><Link className="btn btn-secondary" to={back}><ArrowLeft size={17} aria-hidden="true" /> 학급으로 돌아가기</Link></div>
      {showInterpretation && (
        <Interpretation uid={uid} classId={classId} chatbotId={chatbotId} teacher={teacher} back={back}
          hasOpenedChat={hasOpenedChat} onClose={() => {
            setHasOpenedChat(true);
            setShowInterpretation(false);
            requestAnimationFrame(() => openButton.current?.focus());
          }} />
      )}
      {card && (
        <div hidden={showInterpretation}>
          <div className="page-stack">
            <PageHeader title={card.characterName} description={`『${card.bookTitle}』 · 만든 친구 ${card.creatorNickname}`}
              actions={<button ref={openButton} type="button" className="btn btn-secondary"
                onClick={() => setShowInterpretation(true)}>
                <BookOpen size={16} aria-hidden="true" /> 친구의 해석 확인하기
              </button>} />
            <p>{teacher ? '교사 체험 모드입니다. 이 대화는 학생 기록이나 학급 통계에 저장되지 않아요.' : '등장인물에게 궁금한 점을 질문해 보세요. 친구는 이 인물을 어떻게 생각했을까요?'}</p>
            <CharacterTrialChat shared={{ ...card, classId, chatbotId }} teacherPreview={teacher} />
          </div>
        </div>
      )}
      {!showInterpretation && !card && (error ? (
        <div>
          <p role="alert">{error}</p>
          <button type="button" className="btn btn-secondary" onClick={() => {
            setError('');
            setAttempt((previous) => previous + 1);
          }}>다시 시도</button>
        </div>
      ) : <p role="status">챗봇을 불러오고 있어요…</p>)}
    </div>
  );
}

export function SharedChatbotPage() {
  const { userProfile } = useAuth();
  const { classId, chatbotId } = useParams();
  const { pathname } = useLocation();
  if (!userProfile || !classId || !chatbotId) return null;

  const base = pathname.startsWith('/teacher/') ? '/teacher/classes' : '/classes';
  return <SharedChatbotSession key={JSON.stringify([userProfile.uid, userProfile.role, classId, chatbotId, base])}
    uid={userProfile.uid} classId={classId} chatbotId={chatbotId}
    teacher={userProfile.role === 'teacher'} back={`${base}/${classId}`} />;
}
