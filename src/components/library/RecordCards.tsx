import { useEffect, useRef, useState } from 'react';
import { LibraryBig } from 'lucide-react';
import { Link } from 'react-router-dom';
import { EmptyState } from '../EmptyState';
import { listClasses } from '../../services/classService';
import { deleteLibraryRecord } from '../../services/libraryService';
import { RECORD_FIELDS, type OwnReadingRecord, type ReadingRecord, type RecordKind } from '../../types/records';
import { RecordEditor } from './RecordEditor';

const date = new Intl.DateTimeFormat('ko-KR', { dateStyle: 'medium', timeZone: 'Asia/Seoul' });
const label = { reading: '독서 기록', reflection: '해석 탐색 기록' };

export function RecordCard({ record, nickname, visibility, actions }: {
  record: ReadingRecord;
  nickname?: string;
  visibility?: string;
  actions?: React.ReactNode;
}) {
  return (
    <article className="surface-card library-panel record-card">
      <div>
        <h3>{record.characterName ?? label[record.kind]}</h3>
        <p>{nickname ? `${nickname} · ` : ''}작성일 {date.format(record.createdAt)}</p>
        {record.updatedAt !== record.createdAt && <p>수정일 {date.format(record.updatedAt)}</p>}
        {record.creatorNickname && <p>챗봇 제작 · {record.creatorNickname}{record.className && !nickname && ` · ${record.className}`}</p>}
        {record.rating && <p aria-label={`별점 ${record.rating}점`}>{'★'.repeat(record.rating)} {record.rating}점</p>}
        {visibility && <p>{visibility}</p>}
      </div>
      <details>
        <summary>기록 읽기</summary>
        <dl className="record-answers">
          {RECORD_FIELDS[record.kind].map(({ name, label }) => record.answers[name] && (
            <div key={name}><dt>{label}</dt><dd>{record.answers[name]}</dd></div>
          ))}
        </dl>
      </details>
      {actions}
    </article>
  );
}

export function PersonalRecords({ uid, bookId, kind, records, canEdit, onChange, onEditorChange }: {
  uid: string; bookId: string; kind: RecordKind; records: OwnReadingRecord[];
  canEdit: boolean; onChange: (status: string) => void; onEditorChange: (open: boolean) => void;
}) {
  const [editing, setEditing] = useState<OwnReadingRecord | 'new' | null>(null);
  const [confirm, setConfirm] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [names, setNames] = useState<Record<string, string> | null>(null);
  const busy = useRef(false);

  const hasShares = records.some((record) => record.sharedClassIds.length);
  useEffect(() => {
    if (!hasShares) return;
    let active = true;
    void listClasses(uid).then(
      (items) => { if (active) setNames(Object.fromEntries(items.map(({ id, name }) => [id, name]))); },
      () => {},
    );
    return () => { active = false; };
  }, [uid, hasShares]);

  function edit(value: OwnReadingRecord | 'new' | null) {
    setEditing(value);
    onEditorChange(value !== null);
  }

  async function remove(id: string) {
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    setError('');
    try {
      await deleteLibraryRecord(uid, id);
      setConfirm('');
      onChange('기록을 삭제했어요.');
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : '기록을 삭제하지 못했어요.');
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  return (
    <section className="page-stack">
      <div className="chat-gallery-actions">
        <h2>{label[kind]}</h2>
        {canEdit && kind === 'reading' && !editing && <button type="button" className="btn btn-primary"
          onClick={() => { setConfirm(''); edit('new'); }}>독서 기록 쓰기</button>}
      </div>
      {error && <p role="alert">{error}</p>}
      {editing && (
        <RecordEditor uid={uid} source={editing === 'new' ? { kind: 'reading', bookId } : undefined}
          existing={editing === 'new' ? undefined : editing} onClose={() => edit(null)}
          onSaved={() => { edit(null); onChange('기록을 저장했어요.'); }} />
      )}
      {!records.length && !editing && (
        <EmptyState icon={LibraryBig} title={`아직 ${label[kind]}이 없어요`}
          description={kind === 'reading' ? '기억에 남은 장면이나 내 생각을 짧게 적어 보세요.' : '학급 친구의 챗봇에서 해석을 읽고 내 생각을 돌아보세요.'}
          action={kind === 'reflection' ? <Link className="btn btn-soft-sage" to="/classes">학급 챗봇 만나기</Link> : undefined} />
      )}
      {records.map((record) => {
        const active = record.sharedClassIds.map((id) => names?.[id]).filter(Boolean);
        const visibility = active.length ? `공유 중 · ${active.join(', ')}`
          : record.sharedClassIds.length && !names ? '학급 친구들과 공유하도록 설정됨' : '나와 선생님만 보기';
        return (
          <RecordCard record={record} key={record.id} visibility={visibility}
            actions={canEdit && !editing && (confirm === record.id ? (
              <div className="page-stack">
                <p>이 기록을 삭제할까요?</p>
                <div className="chat-gallery-actions">
                  <button type="button" className="btn btn-primary" disabled={pending}
                    onClick={() => void remove(record.id)}>기록 삭제하기</button>
                  <button type="button" className="btn btn-secondary" disabled={pending} onClick={() => setConfirm('')}>취소</button>
                </div>
              </div>
            ) : (
              <div className="chat-gallery-actions">
                <button type="button" className="btn btn-secondary" disabled={pending}
                  onClick={() => { setConfirm(''); edit(record); }}>수정 및 공개 범위 변경</button>
                <button type="button" className="btn btn-secondary" disabled={pending} onClick={() => setConfirm(record.id)}>삭제</button>
              </div>
            ))} />
        );
      })}
    </section>
  );
}
