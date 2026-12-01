import { useRef, useState, type FormEvent } from 'react';
import { Search } from 'lucide-react';
import { searchLibraryBooks } from '../../services/libraryService';
import type { BookSearchResult } from '../../types/library';
import { BookCover } from './BookCover';

export function BookSearch({ uid, onSelect }: { uid: string; onSelect: (book: BookSearchResult) => void }) {
  const [query, setQuery] = useState('');
  const [target, setTarget] = useState('title');
  const [results, setResults] = useState<BookSearchResult[] | null>(null);
  const [next, setNext] = useState<number | null>(null);
  const [submitted, setSubmitted] = useState({ query: '', target: 'title' });
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const [error, setError] = useState('');

  async function load(queryValue: string, field: string, page: number) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError('');
    if (page === 1) {
      setResults(null);
      setNext(null);
      setSubmitted({ query: queryValue, target: field });
    }
    try {
      const response = await searchLibraryBooks(uid, queryValue, field, page);
      setResults((previous) => page === 1 ? response.books : [...(previous ?? []), ...response.books]);
      setNext(response.nextPage);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : '책 검색에 연결하지 못했어요.');
    } finally {
      setBusy(false);
      pending.current = false;
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (query.trim()) void load(query.trim(), target, 1);
  }

  return (
    <div className="page-stack">
      <form className="library-form" onSubmit={submit}>
        <label>검색 기준
          <select value={target} onChange={(event) => setTarget(event.target.value)}>
            <option value="title">책 제목</option>
            <option value="person">작가 이름</option>
          </select>
        </label>
        <label>검색어
          <input type="search" value={query} maxLength={100} placeholder="책 제목이나 작가 이름"
            onChange={(event) => setQuery(event.target.value)} required />
        </label>
        <button type="submit" className="btn btn-primary" disabled={busy || !query.trim()}>
          <Search size={16} aria-hidden="true" /> 검색하기
        </button>
      </form>
      <p className="library-attribution">도서 검색 정보 제공 · 카카오 Daum 검색. 이름이나 연락처 등 개인정보는 검색창에 입력하지 마세요.</p>
      {busy && <p role="status">책을 찾고 있어요…</p>}
      {error && <p role="alert">{error}</p>}
      {results?.length === 0 && !busy && <p>검색한 책을 찾지 못했어요. 다른 검색어로 찾거나 직접 입력해 주세요.</p>}
      {!!results?.length && (
        <ul className="library-grid">
          {results.map((book, index) => (
            <li className="library-card surface-card" key={`${book.isbn ?? book.title}-${index}`}>
              <BookCover url={book.cover} title={book.title} />
              <strong>{book.title}</strong>
              {book.author && <p>{book.author}</p>}
              {book.publisher && <p>{book.publisher}</p>}
              <button type="button" className="btn btn-soft-sage" onClick={() => onSelect(book)}>이 책 선택</button>
            </li>
          ))}
        </ul>
      )}
      {next !== null && <div><button type="button" className="btn btn-secondary" disabled={busy}
        onClick={() => void load(submitted.query, submitted.target, next)}>더 보기</button></div>}
    </div>
  );
}
