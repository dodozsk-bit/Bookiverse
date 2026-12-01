import { useEffect, useRef, useState, type FormEvent } from 'react';
import { TabBar, type TabOption } from '../TabBar';
import { listPersonalBooks } from '../../services/libraryService';
import type { BookChoice, BookInfo, PersonalBook } from '../../types/library';
import { BookSearch } from './BookSearch';

type PickerTab = 'search' | 'manual' | 'existing';
const TABS: TabOption<PickerTab>[] = [
  { id: 'search', label: '책 검색하기' }, { id: 'manual', label: '직접 입력하기' }, { id: 'existing', label: '나의 서재에서 선택' },
];

export function BookPicker({ uid, existing = false, searchOnly = false, onPick, onClose }: {
  uid: string;
  existing?: boolean;
  searchOnly?: boolean;
  onPick: (choice: BookChoice, info: BookInfo) => Promise<void> | void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const busy = useRef(false);
  const [tab, setTab] = useState<PickerTab>(existing ? 'existing' : 'search');
  const [books, setBooks] = useState<PersonalBook[] | null>(null);
  const [listError, setListError] = useState('');
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [separate, setSeparate] = useState(false);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => { dialog.current?.showModal(); }, []);
  useEffect(() => {
    if (!existing) return;
    let active = true;
    void listPersonalBooks(uid).then(
      (value) => { if (active) setBooks(value); },
      () => { if (active) setListError('나의 서재를 불러오지 못했어요.'); },
    );
    return () => { active = false; };
  }, [uid, existing, attempt]);

  async function select(choice: BookChoice, info: BookInfo) {
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    setError('');
    try { await onPick(choice, info); }
    catch (failure) { setError(failure instanceof Error ? failure.message : '책을 선택하지 못했어요.'); }
    finally { setPending(false); busy.current = false; }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const info = { title: title.trim(), author: author.trim() };
    if (info.title) void select({ kind: 'manual', ...info, separate }, info);
  }

  return (
    <dialog ref={dialog} className="chat-delete-dialog library-dialog surface-card" aria-labelledby="book-picker-title"
      onCancel={(event) => { event.preventDefault(); if (!busy.current) onClose(); }}>
      <div className="page-stack">
        <h2 id="book-picker-title">{searchOnly ? '정확한 판본 찾기' : '책 고르기'}</h2>
        {!searchOnly && <TabBar tabs={existing ? TABS : TABS.filter(({ id }) => id !== 'existing')}
          activeTab={tab} onChange={(value) => { if (!busy.current) { setTab(value); setError(''); } }} ariaLabel="책 등록 방식" />}
        {tab === 'search' && <BookSearch uid={uid}
          onSelect={(book) => void select({ kind: 'search', selection: book.selection }, book)} />}
        {tab === 'manual' && (
          <form onSubmit={submit} className="library-form">
            <label>책 제목<input maxLength={200} required value={title} onChange={(event) => setTitle(event.target.value)} /></label>
            <label>작가 이름 (선택)<input maxLength={200} value={author} onChange={(event) => setAuthor(event.target.value)} /></label>
            <label className="library-check">
              <input type="checkbox" checked={separate} onChange={(event) => setSeparate(event.target.checked)} />
              같은 제목의 다른 판본으로 등록
            </label>
            <button type="submit" className="btn btn-primary" disabled={pending || !title.trim()}>이 책 선택</button>
          </form>
        )}
        {tab === 'existing' && (
          listError ? <div><p role="alert">{listError}</p><button type="button" className="btn btn-secondary"
            onClick={() => { setListError(''); setAttempt((value) => value + 1); }}>다시 시도</button></div>
            : !books ? <p role="status">나의 서재를 불러오고 있어요…</p>
              : books.length ? <ul className="library-simple-list">{books.map((book) => (
                <li key={book.id}><button type="button" className="btn btn-secondary" disabled={pending}
                  onClick={() => void select({ kind: 'existing', id: book.id }, book)}>
                  {book.title}{book.author && ` · ${book.author}`}
                </button></li>
              ))}</ul> : <p>아직 등록한 책이 없어요. 책을 검색하거나 직접 입력해 주세요.</p>
        )}
        {error && <p role="alert">{error}</p>}
        <div><button type="button" className="btn btn-secondary" disabled={pending} onClick={onClose}>닫기</button></div>
      </div>
    </dialog>
  );
}
