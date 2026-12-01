import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { updateSharing } from '../../services/classService';
import type { ChatbotSharingStatus } from '../../types/chatbot';

export function ChatbotSharing({ uid, id, name, status, onSave, onClose }: {
  uid: string;
  id: string;
  name: string;
  status: ChatbotSharingStatus;
  onSave: (classes: string[]) => void;
  onClose: () => void;
}) {
  return <ClassSharingDialog name={name} classes={status.classes} shared={status.byChatbot[id] ?? []}
    description="공유하면 학급 친구들이 이 챗봇과 대화하고 내가 작성한 해석을 읽을 수 있어요. 체크를 풀면 그 학급의 공유가 취소돼요."
    saveSharing={(add, remove) => updateSharing(uid, id, add, remove)} onSave={onSave} onClose={onClose} />;
}

export function ClassSharingDialog({ name, classes, shared, description, saveSharing, onSave, onClose }: {
  name: string;
  classes: ChatbotSharingStatus['classes'];
  shared: string[];
  description: string;
  saveSharing: (add: string[], remove: string[]) => Promise<unknown>;
  onSave: (classes: string[]) => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const busy = useRef(false);
  const [selection, setSelection] = useState(() => shared);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => { dialog.current?.showModal(); }, []);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    setError('');
    try {
      await saveSharing(selection.filter((item) => !shared.includes(item)),
        shared.filter((item) => !selection.includes(item)));
      onSave(selection);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : '공유 상태를 저장하지 못했어요.');
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  return (
    <dialog ref={dialog} className="chat-delete-dialog surface-card" aria-labelledby="chatbot-share-title"
      onCancel={(event) => { event.preventDefault(); if (!busy.current) onClose(); }}>
      <h2 id="chatbot-share-title">{name} · 학급에 공유</h2>
      <form onSubmit={save}>
        {classes.length ? (
          <>
            <p>{description}</p>
            <fieldset disabled={pending} className="chat-share-choices">
              <legend>공유할 학급</legend>
              {classes.map(({ id: classId, name: className }) => (
                <label key={classId}>
                  <input type="checkbox" checked={selection.includes(classId)}
                    onChange={(event) => {
                      const checked = event.target.checked;
                      setSelection((current) => checked ? [...current, classId] : current.filter((item) => item !== classId));
                    }} />
                  {className}{shared.includes(classId) ? ' (공유 중)' : ''}
                </label>
              ))}
            </fieldset>
          </>
        ) : <p>학급에 공유하려면 먼저 선생님께 받은 코드로 학급에 참여해 주세요.</p>}
        {error && <p role="alert">{error}</p>}
        <div className="chat-gallery-actions">
          <button type="button" className="btn btn-secondary" disabled={pending} onClick={onClose}>닫기</button>
          {classes.length
            ? <button type="submit" className="btn btn-primary" disabled={pending}>{pending ? '저장 중…' : '공유 상태 저장'}</button>
            : <Link className="btn btn-primary" to="/classes">학급 참여하러 가기</Link>}
        </div>
      </form>
    </dialog>
  );
}
