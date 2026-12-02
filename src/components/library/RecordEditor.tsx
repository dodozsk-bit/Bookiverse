import { Star } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useBlocker } from 'react-router-dom';
import { listClasses } from '../../services/classService';
import { saveLibraryRecord, type RecordSource } from '../../services/libraryService';
import { RECORD_FIELDS, RECORD_TEXT_LIMIT, type OwnReadingRecord, type RecordAnswers } from '../../types/records';

const RECORD_VISIBILITY_NOTE = '친구에게 공개하지 않아도 내가 속한 학급의 선생님은 독서 기록을 볼 수 있어요.';

export function RecordEditor({ uid, source, existing, bookToAdd, onClose, onSaved }: {
  uid: string;
  source?: RecordSource;
  existing?: OwnReadingRecord;
  bookToAdd?: string;
  onClose: () => void;
  onSaved: (bookId: string) => void;
}) {
  const kind = existing?.kind ?? source?.kind ?? 'reading';
  const [recordId] = useState(() => existing?.id ?? crypto.randomUUID());
  const [answers, setAnswers] = useState<RecordAnswers>(existing?.answers ?? {});
  const [rating, setRating] = useState<number | undefined>(existing?.rating);
  const [selection, setSelection] = useState<string[]>(existing?.sharedClassIds ?? []);
  const [share, setShare] = useState(Boolean(existing?.sharedClassIds.length));
  const [confirmBook, setConfirmBook] = useState(false);
  const [discard, setDiscard] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [classes, setClasses] = useState<Awaited<ReturnType<typeof listClasses>> | null>(null);
  const [classError, setClassError] = useState(false);
  const [classAttempt, setClassAttempt] = useState(0);
  const busy = useRef(false);
  const dirty = RECORD_FIELDS[kind].some(({ name }) => (answers[name] ?? '') !== (existing?.answers[name] ?? ''))
    || rating !== existing?.rating || share !== Boolean(existing?.sharedClassIds.length)
    || selection.join() !== (existing?.sharedClassIds ?? []).join() || confirmBook;
  const blocker = useBlocker(dirty || saving);

  useEffect(() => {
    if (!dirty && !saving) return;
    const alert = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', alert);
    return () => window.removeEventListener('beforeunload', alert);
  }, [dirty, saving]);

  useEffect(() => {
    let active = true;
    void listClasses(uid).then(
      (items) => { if (active) setClasses(items); },
      () => { if (active) setClassError(true); },
    );
    return () => { active = false; };
  }, [uid, classAttempt]);

  const allowedSelection = selection.filter((id) => classes?.some((item) => item.id === id));
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current) return;
    if (!Object.values(answers).some((value) => value.trim())) {
      setError('생각을 한 가지 이상 적어 주세요.');
      return;
    }
    if (share && !allowedSelection.length) {
      setError('함께 볼 학급을 하나 이상 골라 주세요.');
      return;
    }
    if (bookToAdd && !confirmBook) {
      setError('이 책을 나의 서재에 함께 등록하는 데 동의해 주세요.');
      return;
    }
    busy.current = true;
    setSaving(true);
    setError('');
    try {
      const saved = await saveLibraryRecord(uid, recordId, {
        answers, rating, sharedClassIds: share ? allowedSelection : [], confirmBook,
      }, source);
      if (blocker.state === 'blocked') blocker.reset();
      onSaved(saved.bookId);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : '기록을 저장하지 못했어요.');
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }

  return (
    <form className="surface-card library-panel page-stack record-editor" aria-label={kind === 'reading' ? '독서 기록 작성' : '해석 탐색 기록 작성'}
      onSubmit={(event) => void submit(event)}>
      <h3>{existing ? '기록 고치기' : kind === 'reading' ? '독서 기록 쓰기' : '나의 생각 돌아보기'}</h3>
      <fieldset className="page-stack" disabled={saving}>
        {kind === 'reading' && (
          <fieldset className="record-rating">
            <legend>이 책은 어땠나요? (별점 선택)</legend>
            <div className="record-rating__options">
              {[1, 2, 3, 4, 5].map((number) => (
                <label key={number} className="record-rating__star">
                  <input type="radio" name="record-rating" aria-label={`별 ${number}개`}
                    checked={rating === number} onChange={() => setRating(number)} />
                  <Star size={24} fill={number <= (rating ?? 0) ? 'currentColor' : 'none'} aria-hidden="true" />
                </label>
              ))}
              <label className="record-rating__none">
                <input type="radio" name="record-rating" checked={rating === undefined} onChange={() => setRating(undefined)} />
                <span>별점 남기지 않기</span>
              </label>
            </div>
          </fieldset>
        )}
        <p>아래 질문 중 하나 이상에 답하면 저장할 수 있어요.</p>
        {RECORD_FIELDS[kind].map(({ name, label, hint }) => (
          <label key={name} className="record-input">
            <span>{label}</span>
            {hint && <small>{hint}</small>}
            <textarea rows={3} maxLength={RECORD_TEXT_LIMIT} value={answers[name] ?? ''}
              onChange={(event) => setAnswers((previous) => ({ ...previous, [name]: event.target.value }))} />
          </label>
        ))}
        {bookToAdd && <label className="record-check">
          <input type="checkbox" checked={confirmBook} onChange={(event) => setConfirmBook(event.target.checked)} />
          기록을 저장할 때 『{bookToAdd}』을(를) 나의 서재에 함께 등록할게요.
        </label>}
        <fieldset className="page-stack">
          <legend>누가 볼 수 있나요?</legend>
          <p>{RECORD_VISIBILITY_NOTE}</p>
          <p>해석 탐색 기록도 내가 속한 학급의 선생님이 볼 수 있어요.</p>
          <label className="record-check"><input type="radio" name="record-visibility" checked={!share}
            onChange={() => setShare(false)} /> 나와 선생님만 보기</label>
          <label className="record-check"><input type="radio" name="record-visibility" checked={share}
            disabled={!classes?.length} onChange={() => setShare(true)} /> 학급 친구들과 함께 보기</label>
          {classError ? <p role="alert">학급을 불러오지 못했어요.{' '}
            <button type="button" className="btn btn-secondary" onClick={() => {
              setClassError(false); setClassAttempt((value) => value + 1);
            }}>다시 시도</button>
          </p> : !classes ? <p role="status">학급을 불러오고 있어요…</p>
            : !classes.length && <p>학급에 참여하면 친구들에게 기록을 공유할 수 있어요.</p>}
          {share && classes?.map(({ id, name }) => (
            <label className="record-check" key={id}>
              <input type="checkbox" checked={selection.includes(id)} onChange={(event) => {
                const checked = event.target.checked;
                setSelection((previous) => checked ? [...previous, id] : previous.filter((item) => item !== id));
              }} /> {name}
            </label>
          ))}
        </fieldset>
      </fieldset>
      {error && <p role="alert" className="draft-error">{error}</p>}
      <div className="chat-gallery-actions">
        <button className="btn btn-primary" disabled={saving}>{saving ? '저장 중…' : '기록 저장하기'}</button>
        <button type="button" className="btn btn-secondary" disabled={saving} onClick={() => dirty ? setDiscard(true) : onClose()}>
          작성 닫기
        </button>
      </div>
      {(discard || blocker.state === 'blocked') && (
        <div role="alert" className="chat-gallery-status">
          <p>아직 저장하지 않은 내용이 있어요. 작성을 그만할까요?</p>
          <div className="chat-gallery-actions">
            <button type="button" className="btn btn-secondary" onClick={() => {
              if (blocker.state === 'blocked') blocker.reset();
              setDiscard(false);
            }}>계속 작성하기</button>
            <button type="button" className="btn btn-secondary" disabled={saving} onClick={() => {
              if (blocker.state === 'blocked') blocker.proceed();
              else onClose();
            }}>저장 없이 나가기</button>
          </div>
        </div>
      )}
    </form>
  );
}
