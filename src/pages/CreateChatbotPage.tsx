import { DEFAULT_OPENING_MESSAGE, type CharacterProfile } from '../types/characterProfile';
import { useCharacterProfile } from '../components/chatbot/useCharacterProfile';
import { BookPicker } from '../components/library/BookPicker';
import { readPersonalBook } from '../services/libraryService';
import type { BookChoice, PersonalBook } from '../types/library';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useBlocker, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, BookOpen, Check, Lightbulb, MessageCircle } from 'lucide-react';
import { CharacterDraftInput } from '../components/chatbot/CharacterDraftInput';
import { CharacterDraftReview } from '../components/chatbot/CharacterDraftReview';
import {
  DRAFT_STEPS,
  EMPTY_CHARACTER_DRAFT,
  draftFieldId,
} from '../components/chatbot/characterDraftFields';
import { useAuth } from '../contexts/AuthContext';
import { getOwnChatbot, saveOwnChatbot } from '../services/chatbotService';
import { PageHeader } from '../components/PageHeader';
import type { CharacterChatbotDraft, CharacterDraftField } from '../types/chatbot';
import './CreateChatbotPage.css';

type DraftStep = 0 | 1 | 2;
type DraftErrors = Partial<Record<CharacterDraftField, string>>;

const STEP_ICONS = [BookOpen, Lightbulb, MessageCircle];

interface ChatbotEditorProps {
  uid: string;
  chatbotId?: string;
  bookId?: string;
}

export function CreateChatbotPage() {
  const { firebaseUser } = useAuth();
  const [params] = useSearchParams();
  const chatbotId = params.get('edit') ?? undefined;
  const bookId = chatbotId ? undefined : params.get('book') ?? undefined;
  if (!firebaseUser) return null;
  return <ChatbotEditor key={JSON.stringify([firebaseUser.uid, chatbotId, bookId])} uid={firebaseUser.uid} chatbotId={chatbotId} bookId={bookId} />;
}

function ChatbotEditor({ uid, chatbotId, bookId }: ChatbotEditorProps) {
  if (bookId) return <FromLibrary uid={uid} bookId={bookId} />;
  if (chatbotId === undefined) return <ChatbotForm uid={uid} initialDraft={EMPTY_CHARACTER_DRAFT} />;
  return <EditChatbot uid={uid} chatbotId={chatbotId} />;
}

function FromLibrary({ uid, bookId }: { uid: string; bookId: string }) {
  const [value, setValue] = useState<PersonalBook | 'error' | null>(null);
  useEffect(() => {
    let active = true;
    void readPersonalBook(uid, bookId).then(
      (book) => { if (active) setValue(book); },
      () => { if (active) setValue('error'); },
    );
    return () => { active = false; };
  }, [uid, bookId]);
  if (value === 'error') return <p role="alert">책을 불러오지 못했어요. <Link to="/library">나의 서재</Link></p>;
  if (!value) return <p role="status">선택한 책을 불러오고 있어요…</p>;
  return <ChatbotForm uid={uid} initialDraft={{ ...EMPTY_CHARACTER_DRAFT, bookTitle: value.title }}
    initialBook={{ kind: 'existing', id: value.id }} />;
}

function EditChatbot({ uid, chatbotId }: { uid: string; chatbotId: string }) {
  const [draft, setDraft] = useState<(CharacterChatbotDraft & CharacterProfile) | null>(null);
  const [hasError, setHasError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    void getOwnChatbot(uid, chatbotId).then(
      (saved) => { if (active) setDraft(saved); },
      () => { if (active) setHasError(true); },
    );
    return () => { active = false; };
  }, [uid, chatbotId, attempt]);

  if (draft) return <ChatbotForm uid={uid} chatbotId={chatbotId} initialDraft={Object.fromEntries(Object.keys(EMPTY_CHARACTER_DRAFT).map((field) => [field, draft[field as CharacterDraftField]])) as unknown as CharacterChatbotDraft}
    initialProfile={draft} />;

  return (
    <div className="page-stack">
      <PageHeader title="등장인물 챗봇 수정하기" description="저장한 인물의 이야기를 다시 살펴봐요." />
      <section className="draft-panel surface-card">
        {hasError ? (
          <>
            <p role="alert">챗봇을 불러오지 못했어요. 내 챗봇 목록을 확인하거나 다시 시도해 주세요.</p>
            <div className="draft-save__actions">
              <Link to="/chat" className="btn btn-secondary">내 챗봇 목록</Link>
              <button type="button" className="btn btn-primary" onClick={() => {
                setHasError(false);
                setAttempt((previous) => previous + 1);
              }}>다시 시도하기</button>
            </div>
          </>
        ) : <p role="status">저장한 챗봇을 불러오고 있어요…</p>}
      </section>
    </div>
  );
}

function ChatbotForm({ uid, chatbotId, initialDraft, initialBook, initialProfile = {} }: ChatbotEditorProps & {
  initialDraft: CharacterChatbotDraft;
  initialBook?: BookChoice;
  initialProfile?: CharacterProfile;
}) {
  const navigate = useNavigate();
  const saveInFlight = useRef(false);
  const active = useRef(true);
  const saved = useRef(false);
  const leaveDialog = useRef<HTMLDialogElement>(null);
  const [saving, setSaving] = useState(false);
  const [saveFailed, setSaveFailed] = useState('');
  const [book, setBook] = useState<BookChoice | undefined>(initialBook);
  const [picking, setPicking] = useState(false);
  const [step, setStep] = useState<DraftStep>(0);
  const [draft, setDraft] = useState<CharacterChatbotDraft>(initialDraft);
  const [errors, setErrors] = useState<DraftErrors>({});
  const headingRef = useRef<HTMLHeadingElement>(null);
  const nextFocus = useRef<CharacterDraftField | 'heading' | null>(null);
  const characterProfile = useCharacterProfile(draft, initialProfile, step === 2);
  const hasDraft = characterProfile.changed || book !== initialBook || Object.entries(draft).some(([name, value]) => value !== initialDraft[name as CharacterDraftField]);

  const blocker = useBlocker(() => !saved.current && (hasDraft || saveInFlight.current));

  useEffect(() => {
    const dialog = leaveDialog.current;
    if (blocker.state === 'blocked') {
      dialog?.showModal();
      return () => dialog?.close();
    }
  }, [blocker.state]);

  useEffect(() => {
    active.current = true;
    return () => { active.current = false; };
  }, []);

  useEffect(() => {
    const focus = nextFocus.current;
    nextFocus.current = null;
    if (!focus) return;

    window.scrollTo({ top: 0, behavior: 'instant' });
    const target = focus === 'heading' ? headingRef.current : document.getElementById(draftFieldId(focus));
    target?.focus({ preventScroll: true });
  }, [step]);

  useEffect(() => {
    if (!hasDraft) return;

    function warnBeforeUnload(event: BeforeUnloadEvent) {
      if (saved.current) return;
      event.preventDefault();
      event.returnValue = '';
    }

    window.addEventListener('beforeunload', warnBeforeUnload);
    return () => window.removeEventListener('beforeunload', warnBeforeUnload);
  }, [hasDraft]);

  function goToStep(target: DraftStep, focus: CharacterDraftField | 'heading' = 'heading') {
    if (saveInFlight.current) return;
    nextFocus.current = focus;
    setSaveFailed('');
    setErrors({});
    setStep(target);
  }

  function updateField(name: CharacterDraftField, value: string) {
    if (name === 'bookTitle') setBook(undefined);
    setDraft((previous) => ({ ...previous, [name]: value }));
    if (errors[name] && value.trim()) {
      setErrors((previous) => ({ ...previous, [name]: undefined }));
    }
  }

  function handleNext(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (step === 2) return;

    const missing = DRAFT_STEPS[step].fields.filter(({ name }) => !draft[name].trim());
    if (missing.length) {
      setErrors(Object.fromEntries(missing.map(({ name }) => [
        name,
        name === 'textualEvidence' ? '그렇게 생각한 책 속 근거를 적어 주세요.' : '이 칸을 채워 주세요.',
      ])));
      document.getElementById(draftFieldId(missing[0].name))?.focus();
      return;
    }

    goToStep(step === 0 ? 1 : 2);
  }

  async function save() {
    if (saveInFlight.current) return;
    saveInFlight.current = true;
    setSaving(true);
    setSaveFailed('');
    try {
      await saveOwnChatbot(uid, draft, chatbotId, book, {
        ...characterProfile.profile,
        openingMessage: characterProfile.profile.openingMessage.trim() || DEFAULT_OPENING_MESSAGE,
      });
      saved.current = true;
      if (active.current) navigate('/chat', { replace: true, state: { chatbotSaved: true } });
    } catch (error) {
      if (active.current) {
        setSaveFailed(error instanceof Error ? error.message : '작성한 내용을 저장하지 못했어요.');
        setSaving(false);
      }
    } finally {
      saveInFlight.current = false;
    }
  }

  function editField(name: CharacterDraftField) {
    goToStep(DRAFT_STEPS[0].fields.some((field) => field.name === name) ? 0 : 1, name);
  }

  return (
    <div className="page-stack">
      <PageHeader
        title={chatbotId ? '등장인물 챗봇 수정하기' : '나만의 등장인물 챗봇 만들기'}
        description="책에서 만난 인물을 떠올리고, 내가 이해한 모습과 그 이유를 내 말로 적어 보세요."
      />

      <ol className="draft-progress" aria-label="챗봇 만들기 진행 단계" role="list">
        {DRAFT_STEPS.map(({ label }, index) => {
          const Icon = index < step ? Check : STEP_ICONS[index];
          return (
            <li key={label} aria-current={index === step ? 'step' : undefined}>
              <span className="draft-progress__icon"><Icon size={20} aria-hidden="true" /></span>
              <span><small>{index + 1}단계</small><strong>{label}</strong></span>
            </li>
          );
        })}
      </ol>

      <section className="draft-panel surface-card" aria-labelledby="draft-heading">
        <header>
          <h2 id="draft-heading" ref={headingRef} tabIndex={-1} className="section-heading">
            {DRAFT_STEPS[step].title}
          </h2>
          <p className="draft-leave-note">
            다른 페이지로 이동하거나 새로고침하면 작성한 내용이 사라질 수 있어요.
          </p>
        </header>

        {step === 2 ? (
          <CharacterDraftReview
            draft={draft}
            characterProfile={characterProfile}
            onEdit={editField}
            onRevise={() => goToStep(1)}
            onSave={() => void save()}
            saving={saving}
            saveFailed={saveFailed}
          />
        ) : (
          <form onSubmit={handleNext} noValidate>
            <div className="draft-fields">
              {DRAFT_STEPS[step].fields.map((field) => (
                <CharacterDraftInput
                  key={field.name}
                  field={field}
                  value={draft[field.name]}
                  error={errors[field.name]}
                  action={field.name === 'bookTitle' && (
                    <button type="button" className="btn btn-soft-sage" onClick={() => setPicking(true)}>
                      <BookOpen size={17} aria-hidden="true" /> 책 검색 또는 나의 서재에서 선택
                    </button>
                  )}
                  onChange={updateField}
                />
              ))}
            </div>
            {Object.values(errors).some(Boolean) && (
              <p className="draft-error" role="alert">아직 비어 있는 필수 항목을 채워 주세요.</p>
            )}
            <div className="draft-actions">
              {step === 1 && (
                <button type="button" className="btn btn-secondary" onClick={() => goToStep(0)}>
                  <ArrowLeft size={17} aria-hidden="true" /> 이전 단계
                </button>
              )}
              <button type="submit" className="btn btn-primary">
                {step === 0 ? '다음 단계' : '인물 프로필 보기'} <ArrowRight size={17} aria-hidden="true" />
              </button>
            </div>
          </form>
        )}
      </section>
      {blocker.state === 'blocked' && (
        <dialog ref={leaveDialog} className="draft-leave-dialog surface-card" aria-labelledby="draft-leave-heading"
          onCancel={(event) => { event.preventDefault(); blocker.reset(); }}>
          <div className="page-stack">
            <h2 id="draft-leave-heading">챗봇 작성을 그만할까요?</h2>
            <p>저장하지 않은 내용은 사라져요.</p>
            <div className="draft-actions">
              <button type="button" className="btn btn-secondary" autoFocus onClick={() => blocker.reset()}>
                계속 작성하기
              </button>
              <button type="button" className="btn btn-primary" disabled={saving} onClick={() => blocker.proceed()}>
                저장 없이 나가기
              </button>
            </div>
          </div>
        </dialog>
      )}
      {picking && <BookPicker uid={uid} existing onClose={() => setPicking(false)}
        onPick={(choice, info) => {
          updateField('bookTitle', info.title);
          setBook(choice);
          setPicking(false);
        }} />}
    </div>
  );
}
