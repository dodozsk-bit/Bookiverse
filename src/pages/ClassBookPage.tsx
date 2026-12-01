import { RecordCard } from '../components/library/RecordCards';
import { useLibraryData } from '../components/library/useLibraryData';
import { useRef, useState } from 'react';
import { ArrowLeft, Bot } from 'lucide-react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { BookIdentity, LoadLibrary } from '../components/library/BookLists';
import { SharedChatbotCards } from '../components/chatbot/ClassChatbotGallery';
import { EmptyState } from '../components/EmptyState';
import { readClassBook, removeClassBookShare } from '../services/libraryService';

function ClassBookSession({ uid, id, classId, base, teacher }: {
  uid: string; id: string; classId: string; base: string; teacher: boolean;
}) {
  const [load] = useState(() => () => readClassBook(uid, classId, id));
  const { data, error, reload } = useLibraryData(load);
  const [selected, setSelected] = useState('');
  const busy = useRef(false);
  const [removing, setRemoving] = useState(false);
  const [failure, setFailure] = useState('');
  async function remove() {
    if (busy.current || !selected) return;
    busy.current = true;
    setRemoving(true);
    setFailure('');
    try {
      await removeClassBookShare(uid, classId, selected);
      setSelected('');
      reload();
    } catch (error) {
      setFailure(error instanceof Error ? error.message : '공유를 해제하지 못했어요.');
    } finally { busy.current = false; setRemoving(false); }
  }

  return (
    <div className="page-stack">
      <div><Link className="btn btn-secondary" to={`${base}/${classId}?view=library`}>
        <ArrowLeft size={16} aria-hidden="true" /> 우리들의 서재
      </Link></div>
      {!data ? <LoadLibrary error={error} reload={reload} /> : (
        <>
          <section className="library-panel surface-card page-stack">
            <BookIdentity uid={uid} book={data} />
            <h2>공유한 친구 {data.friendCount}명</h2>
            <ul>{data.friends.map((name, index) => <li key={index}>{name}</li>)}</ul>
            {teacher && data.removableShares && data.removableShares.length > 0 && (
              <div className="page-stack">
                <h3>이 학급의 책 공유 관리</h3>
                <p>책 공유를 해제해도 별도로 공유한 챗봇이나 기록이 있으면 이 책이 계속 표시돼요.</p>
                {data.removableShares.map(({ id, nickname }) => <div className="chat-gallery-actions" key={id}>
                  <span>{nickname}</span>
                  {selected === id ? <>
                    <button type="button" className="btn btn-primary" disabled={removing}
                      onClick={() => void remove()}>이 학급에서 책 공유 해제</button>
                    <button type="button" className="btn btn-secondary" disabled={removing} onClick={() => setSelected('')}>취소</button>
                  </> : <button type="button" className="btn btn-secondary" disabled={removing}
                    onClick={() => { setFailure(''); setSelected(id); }}>공유 해제</button>}
                </div>)}
                {failure && <p role="alert">{failure}</p>}
              </div>
            )}
          </section>
          <section className="page-stack" aria-labelledby="class-book-chatbots">
            <h2 id="class-book-chatbots">친구들이 만든 등장인물 챗봇</h2>
            {data.chatbots.length ? <SharedChatbotCards cards={data.chatbots} classId={classId} base={base} teacher={teacher} hideBook />
              : <EmptyState icon={Bot} title="이 책으로 공유한 챗봇이 아직 없어요"
                description="학급 친구들이 등장인물 챗봇을 공유하면 여기에 나타나요." />}
          </section>
          {(['reading', 'reflection'] as const).map((kind) => {
            const records = (data.records ?? []).filter((record) => record.kind === kind);
            const title = kind === 'reading' ? '친구들의 독서 기록' : '친구들의 해석 탐색 기록';
            return <section key={kind} className="page-stack" aria-label={title}>
              <h2>{title}</h2>
              {records.length ? records.map((record) => <RecordCard key={record.id} record={record} nickname={record.nickname} />)
                : <p>아직 이 학급에 공유한 기록이 없어요.</p>}
            </section>;
          })}
        </>
      )}
    </div>
  );
}

export function ClassBookPage() {
  const { userProfile } = useAuth();
  const { classId, bookId } = useParams();
  const { pathname } = useLocation();
  if (!userProfile || !classId || !bookId) return null;
  const base = pathname.startsWith('/teacher/') ? '/teacher/classes' : '/classes';
  return <ClassBookSession key={`${userProfile.uid}:${userProfile.role}:${classId}:${bookId}`}
    uid={userProfile.uid} classId={classId} id={bookId} base={base} teacher={userProfile.role === 'teacher'} />;
}
