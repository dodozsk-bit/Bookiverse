import { CharacterEmoji } from '../components/chatbot/CharacterEmoji';
import { PersonalRecords } from '../components/library/RecordCards';
import { TabBar } from '../components/TabBar';
import { useLibraryData } from '../components/library/useLibraryData';
import { useRef, useState } from 'react';
import { ArrowLeft, BookPlus, Bot } from 'lucide-react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { PageHeader } from '../components/PageHeader';
import { EmptyState } from '../components/EmptyState';
import { BookPicker } from '../components/library/BookPicker';
import { BookIdentity, BookList, LoadLibrary } from '../components/library/BookLists';
import { ChatbotSharing, ClassSharingDialog } from '../components/chatbot/ChatbotSharing';
import { useAuth } from '../contexts/AuthContext';
import { getSharingStatus, listClasses } from '../services/classService';
import { deletePersonalBook, listPersonalBooks, readPersonalBook, refinePersonalBook, registerPersonalBook, sharePersonalBook } from '../services/libraryService';
import type { ChatbotSharingStatus } from '../types/chatbot';

const BOOK_SHARE_MESSAGE = '책을 공유하면 같은 학급 친구들이 내가 등록한 책을 볼 수 있어요. 아직 공유하지 않은 챗봇과 기록은 학급 친구에게 공개되지 않아요. 책 공유를 취소해도 공유한 챗봇이나 기록이 있으면 책이 계속 표시될 수 있어요.';

function LibraryList({ uid }: { uid: string }) {
  const [load] = useState(() => () => listPersonalBooks(uid));
  const { data, error, reload } = useLibraryData(load);
  const [register, setRegister] = useState(false);
  const [status, setStatus] = useState('');
  return (
    <div className="page-stack">
      <PageHeader title="나의 서재" description="책 속에서 만난 인물과 나의 생각을 모아 보세요."
        actions={<button type="button" className="btn btn-primary" onClick={() => setRegister(true)}>
          <BookPlus size={17} aria-hidden="true" /> 책 등록하기
        </button>} />
      {status && <p role="status" className="chat-gallery-status">{status}</p>}
      {data ? <>
        <div className="library-stats">
          <p className="status-pill status-pill--beige">등록한 책 {data.length}권</p>
          <p className="status-pill status-pill--sage">내가 만든 챗봇 {data.reduce((sum, book) => sum + book.chatbotCount, 0)}개</p>
          <Link className="btn btn-secondary" to="/classes?view=library">학급의 우리들의 서재 보기</Link>
        </div>
        <BookList uid={uid} books={data} to={(id) => `/library/${id}`} />
      </> : <LoadLibrary error={error} reload={reload} />}
      {register && <BookPicker uid={uid} onClose={() => setRegister(false)} onPick={async (choice) => {
        const result = await registerPersonalBook(uid, choice);
        setStatus(result.duplicate ? '이미 나의 서재에 있는 책이에요.' : '나의 서재에 책을 등록했어요.');
        setRegister(false);
        reload();
      }} />}
    </div>
  );
}

function BookDetail({ uid, id, student }: { uid: string; id: string; student: boolean }) {
  const navigate = useNavigate();
  const [load] = useState(() => () => readPersonalBook(uid, id));
  const { data, error, reload } = useLibraryData(load);
  const [classes, setClasses] = useState<{ id: string; name: string }[] | null>(null);
  const [refining, setRefining] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [busy, setBusy] = useState(false);
  const locked = useRef(false);
  const [actionError, setActionError] = useState('');
  const [chatShare, setChatShare] = useState<{ id: string; name: string; status: ChatbotSharingStatus } | null>(null);
  const [params] = useSearchParams();
  const [tab, setTab] = useState<'chatbots' | 'reading' | 'reflection'>(
    () => params.get('tab') === 'reflection' ? 'reflection' : 'chatbots',
  );
  const [recordEditor, setRecordEditor] = useState(false);
  const [recordStatus, setRecordStatus] = useState('');
  const records = data?.records ?? [];
  const reading = records.filter((record) => record.kind === 'reading');
  const reflections = records.filter((record) => record.kind === 'reflection');
  const create = `/create?book=${encodeURIComponent(id)}`;

  async function action(run: () => Promise<void>) {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setActionError('');
    try { await run(); }
    catch (failure) { setActionError(failure instanceof Error ? failure.message : '잠시 후 다시 시도해 주세요.'); }
    finally { locked.current = false; setBusy(false); }
  }

  return (
    <div className="page-stack">
      <div><Link className="btn btn-secondary" to="/library"><ArrowLeft size={16} aria-hidden="true" /> 나의 서재</Link></div>
      {!data ? <LoadLibrary error={error} reload={reload} /> : (
        <>
          <section className="library-panel surface-card page-stack">
            <BookIdentity uid={uid} book={data} />
            <p>{data.sharedClassIds.length ? `책을 ${data.sharedClassIds.length}개 학급에 공유 중이에요.` : '책을 직접 공유한 학급이 없어요.'}</p>
            {data.source === 'legacy' && <p>기존 챗봇의 제목에서 가져온 책이에요. 정확한 판본을 선택해 연결할 수 있어요.</p>}
            <div className="chat-gallery-actions">
              {student && <button className="btn btn-primary" type="button" disabled={busy || recordEditor}
                onClick={() => void action(async () => setClasses(await listClasses(uid)))}>학급에 책 공유하기</button>}
              {data.source !== 'search' && <button className="btn btn-secondary" type="button" disabled={busy || recordEditor}
                onClick={() => setRefining(true)}>검색 도서 정보 연결</button>}
              <button className="btn btn-secondary" type="button" disabled={busy || recordEditor || data.chatbotCount > 0 || records.length > 0}
                onClick={() => setRemoving(true)}>서재에서 책 삭제</button>
            </div>
            {records.length > 0 && <p>독서 기록이나 해석 탐색 기록이 있는 책은 삭제할 수 없어요.</p>}
            {data.chatbotCount > 0 && <p>책에 연결된 챗봇이 있으면 삭제할 수 없어요.</p>}
            {removing && <div className="page-stack">
              <p>나의 서재에서 이 책을 삭제할까요? 이 책을 직접 공유한 학급에서도 책이 사라져요.</p>
              <div className="chat-gallery-actions">
                <button type="button" className="btn btn-primary" disabled={busy}
                  onClick={() => void action(async () => { await deletePersonalBook(uid, id); navigate('/library'); })}>책 삭제하기</button>
                <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => setRemoving(false)}>취소</button>
              </div>
            </div>}
            {actionError && <p role="alert">{actionError}</p>}
          </section>
          {recordStatus && <p role="status" className="chat-gallery-status">{recordStatus}</p>}
          <TabBar disabled={recordEditor} tabs={[
            { id: 'chatbots', label: `제작 챗봇 (${data.chatbotCount})` },
            { id: 'reading', label: `독서 기록 (${reading.length})` },
            { id: 'reflection', label: `해석 탐색 기록 (${reflections.length})` },
          ]} activeTab={tab} onChange={(value) => { setRecordStatus(''); setRemoving(false); setTab(value); }} ariaLabel="나의 책 활동" />
          {tab === 'chatbots' ? <section className="page-stack" aria-labelledby="book-chatbots">
            <h2 id="book-chatbots">내가 만든 등장인물 챗봇</h2>
            {data.chatbots.length ? <div className="chat-gallery-grid">
              {data.chatbots.map((bot) => <article className="character-card surface-card" key={bot.id}>
                <div className="character-card__top">
                  <CharacterEmoji character={{ ...bot, bookTitle: data.title }} />
                  <h3>{bot.characterName}</h3>
                </div>
                <div className="chat-gallery-actions">
                  <Link className="btn btn-primary" to={`/chat/${bot.id}`}>대화하기</Link>
                  <Link className="btn btn-secondary" to={`/create?edit=${bot.id}`}>해석 수정하기</Link>
                  {student && <button className="btn btn-soft-sage" type="button" disabled={busy}
                    onClick={() => void action(async () => {
                      setChatShare({ id: bot.id, name: bot.characterName, status: await getSharingStatus(uid) });
                    })}>챗봇 공유</button>}
                </div>
              </article>)}
            </div> : <EmptyState icon={Bot} title="이 책으로 만든 챗봇이 아직 없어요"
              description="기억에 남는 등장인물을 골라 챗봇을 만들어 보세요." />}
            <div><Link className="btn btn-soft-sage" to={create}>이 책으로 챗봇 만들기</Link></div>
          </section> : <PersonalRecords key={tab} uid={uid} bookId={id} kind={tab}
            records={tab === 'reading' ? reading : reflections} canEdit={student} onEditorChange={setRecordEditor}
            onChange={(message) => { setRecordStatus(message); reload(); }} />}
          {classes && <ClassSharingDialog name={data.title} classes={classes} shared={data.sharedClassIds}
            description={BOOK_SHARE_MESSAGE} saveSharing={(add, remove) => sharePersonalBook(uid, id, add, remove)}
            onSave={() => { setClasses(null); reload(); }} onClose={() => setClasses(null)} />}
          {refining && <BookPicker uid={uid} searchOnly onClose={() => setRefining(false)} onPick={async (choice) => {
            if (choice.kind !== 'search') return;
            await refinePersonalBook(uid, id, choice.selection);
            setRefining(false);
            reload();
          }} />}
          {chatShare && <ChatbotSharing uid={uid} id={chatShare.id} name={chatShare.name} status={chatShare.status}
            onSave={() => setChatShare(null)} onClose={() => setChatShare(null)} />}
        </>
      )}
    </div>
  );
}

export function LibraryPage() {
  const { userProfile } = useAuth();
  const { bookId } = useParams();
  if (!userProfile) return null;
  return bookId ? <BookDetail key={`${userProfile.uid}:${bookId}`} uid={userProfile.uid} id={bookId}
    student={userProfile.role === 'student'} /> : <LibraryList key={userProfile.uid} uid={userProfile.uid} />;
}
