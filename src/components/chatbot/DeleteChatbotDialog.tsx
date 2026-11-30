import { useEffect, useRef, useState } from 'react';

interface DeleteChatbotDialogProps {
  characterName: string;
  onDelete: () => Promise<void>;
  onCancel: () => void;
}

export function DeleteChatbotDialog({ characterName, onDelete, onCancel }: DeleteChatbotDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const inFlight = useRef(false);
  const [deleting, setDeleting] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  async function confirm() {
    if (inFlight.current) return;
    inFlight.current = true;
    setDeleting(true);
    setFailed(false);
    try {
      await onDelete();
    } catch {
      setFailed(true);
      setDeleting(false);
    } finally {
      inFlight.current = false;
    }
  }

  return (
    <dialog
      ref={dialog}
      className="chat-delete-dialog surface-card"
      aria-labelledby="chat-delete-heading"
      aria-describedby="chat-delete-note"
      onCancel={(event) => {
        event.preventDefault();
        if (!inFlight.current) onCancel();
      }}
    >
      <h2 id="chat-delete-heading" className="section-heading">챗봇을 삭제할까요?</h2>
      <p id="chat-delete-note">‘{characterName}’ 챗봇을 삭제하면 다시 되돌릴 수 없어요.</p>
      {failed && <p role="alert">삭제하지 못했어요. 다시 시도해 주세요.</p>}
      <div className="chat-gallery-actions">
        <button type="button" className="btn btn-secondary" onClick={onCancel} disabled={deleting}>취소</button>
        <button type="button" className="btn btn-primary" onClick={() => void confirm()} disabled={deleting}>
          {deleting ? '삭제 중…' : '챗봇 삭제하기'}
        </button>
      </div>
    </dialog>
  );
}
