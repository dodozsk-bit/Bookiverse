import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowLeft, ArrowRight, BookOpen, Check, Lightbulb, MessageCircle } from 'lucide-react';
import { CharacterDraftInput } from '../components/chatbot/CharacterDraftInput';
import { CharacterDraftReview } from '../components/chatbot/CharacterDraftReview';
import {
  DRAFT_STEPS,
  EMPTY_CHARACTER_DRAFT,
  draftFieldId,
} from '../components/chatbot/characterDraftFields';
import { PageHeader } from '../components/PageHeader';
import type { CharacterChatbotDraft, CharacterDraftField } from '../types/chatbot';
import './CreateChatbotPage.css';

type DraftStep = 0 | 1 | 2;
type DraftErrors = Partial<Record<CharacterDraftField, string>>;

const STEP_ICONS = [BookOpen, Lightbulb, MessageCircle];

export function CreateChatbotPage() {
  const [step, setStep] = useState<DraftStep>(0);
  const [draft, setDraft] = useState<CharacterChatbotDraft>(EMPTY_CHARACTER_DRAFT);
  const [errors, setErrors] = useState<DraftErrors>({});
  const headingRef = useRef<HTMLHeadingElement>(null);
  const nextFocus = useRef<CharacterDraftField | 'heading' | null>(null);
  const hasDraft = Object.values(draft).some(Boolean);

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
      event.preventDefault();
      event.returnValue = '';
    }

    window.addEventListener('beforeunload', warnBeforeUnload);
    return () => window.removeEventListener('beforeunload', warnBeforeUnload);
  }, [hasDraft]);

  function goToStep(target: DraftStep, focus: CharacterDraftField | 'heading' = 'heading') {
    nextFocus.current = focus;
    setErrors({});
    setStep(target);
  }

  function updateField(name: CharacterDraftField, value: string) {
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

  function editField(name: CharacterDraftField) {
    goToStep(DRAFT_STEPS[0].fields.some((field) => field.name === name) ? 0 : 1, name);
  }

  return (
    <div className="page-stack">
      <PageHeader
        title="나만의 등장인물 챗봇 만들기"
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
          <>
            <CharacterDraftReview draft={draft} onEdit={editField} onRevise={() => goToStep(1)} />
            <div className="draft-actions">
              <button type="button" className="btn btn-secondary" onClick={() => goToStep(1)}>
                <ArrowLeft size={17} aria-hidden="true" /> 이전 단계
              </button>
            </div>
          </>
        ) : (
          <form onSubmit={handleNext} noValidate>
            <div className="draft-fields">
              {DRAFT_STEPS[step].fields.map((field) => (
                <CharacterDraftInput
                  key={field.name}
                  field={field}
                  value={draft[field.name]}
                  error={errors[field.name]}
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
    </div>
  );
}
