import { useLibraryData } from './useLibraryData';
import { useState } from 'react';
import { LibraryBig, Search } from 'lucide-react';
import { Link } from 'react-router-dom';
import { EmptyState } from '../EmptyState';
import type { BookInfo, ClassBook, PersonalBook } from '../../types/library';
import { listClassBooks } from '../../services/libraryService';
import { BookCover } from './BookCover';

export function LoadLibrary({ error, reload }: { error: string; reload: () => void }) {
  return error ? (
    <div className="surface-card library-panel">
      <p role="alert">{error}</p>
      <button type="button" className="btn btn-secondary" onClick={reload}>다시 시도</button>
    </div>
  ) : <p role="status">서재를 불러오고 있어요…</p>;
}

const normalize = (text: string) => text.normalize('NFKC').trim().toLocaleLowerCase('ko');

export function BookList({ uid, books, to, showShared = false }: {
  uid: string;
  books: (ClassBook | PersonalBook)[];
  to: (id: string) => string;
  showShared?: boolean;
}) {
  const [search, setSearch] = useState('');
  if (!books.length) return (
    <EmptyState icon={LibraryBig} tone="beige"
      title={showShared ? '아직 학급에 공유된 책이 없어요' : '아직 등록한 책이 없어요'}
      description={showShared ? '학급 친구들이 책이나 등장인물 챗봇을 공유하면 여기에 나타나요.' : '책을 검색하거나 제목을 직접 적어서 서재에 모아 보세요.'} />
  );
  const term = normalize(search);
  const filtered = books.filter(({ title, author }) =>
    [title, author].some((value) => normalize(value).includes(term)));
  return (
    <div className="page-stack">
      <label className="chat-gallery-search">
        <span>서재에서 책 찾기</span>
        <span><Search size={17} aria-hidden="true" />
          <input type="search" placeholder="책 제목이나 작가 이름" value={search}
            onChange={(event) => setSearch(event.target.value)} />
        </span>
      </label>
      {filtered.length ? <ul className="library-grid">
        {filtered.map((book) => <li key={book.id}>
          <Link className="library-card surface-card" to={to(book.id)}>
            <BookCover title={book.title} isbn={book.isbn} uid={uid} />
            <strong>{book.title}</strong>
            {book.author && <p>{book.author}</p>}
            {'friendCount' in book ? <p>공유한 친구 {book.friendCount}명</p> : (
              <p>{book.sharedClassIds.length ? `책 공유 · ${book.sharedClassIds.length}개 학급` : '직접 공유한 학급 없음'}</p>
            )}
            <p>등장인물 챗봇 {book.chatbotCount}개</p>
          </Link>
        </li>)}
      </ul> : <EmptyState icon={Search} title="검색한 책을 찾지 못했어요" description="다른 검색어를 적어 보세요." />}
    </div>
  );
}

export function BookIdentity({ uid, book }: { uid: string; book: BookInfo }) {
  return (
    <div className="library-identity">
      <BookCover title={book.title} isbn={book.isbn} uid={uid} />
      <div><h1>{book.title}</h1>{book.author && <p>{book.author}</p>}</div>
    </div>
  );
}

export function ClassBookList({ uid, classId, base }: { uid: string; classId: string; base: string }) {
  const [load] = useState(() => () => listClassBooks(uid, classId));
  const { data, error, reload } = useLibraryData(load);
  return (
    <section aria-labelledby="class-library-heading" className="page-stack">
      <div>
        <h2 id="class-library-heading">우리들의 서재</h2>
        <p>친구들이 등록한 책과 다양한 생각을 만나 보세요.</p>
      </div>
      {data ? <BookList uid={uid} books={data} to={(id) => `${base}/${classId}/books/${id}`} showShared />
        : <LoadLibrary error={error} reload={reload} />}
    </section>
  );
}
