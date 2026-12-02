import { useEffect, useState } from 'react';
import { getOwnChatSessionDetail, listOwnChatSessions } from '../../services/trialChatService';
import type { ChatSessionDetail, ChatSessionSummary } from '../../types/teacher';
import { CharacterEmoji } from './CharacterEmoji';
import { PersonalChatTranscript } from './CharacterTrialChat';

export function PersonalChatHistory() {
  const [sessions, setSessions] = useState<ChatSessionSummary[] | null>(null);
  const [detail, setDetail] = useState<ChatSessionDetail | null>(null);
  const [selected, setSelected] = useState<string>();
  const [error, setError] = useState<string>();
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const failed = (reason: unknown) => {
      if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : '지난 대화를 불러오지 못했어요.');
    };
    if (selected) {
      void getOwnChatSessionDetail(controller.signal, selected).then((value) => {
        if (!controller.signal.aborted) setDetail(value);
      }, failed);
    } else {
      void listOwnChatSessions(controller.signal).then((value) => {
        if (!controller.signal.aborted) setSessions(value);
      }, failed);
    }
    return () => controller.abort();
  }, [selected, attempt]);

  return (
    <section className="surface-card library-panel page-stack" aria-label="나의 지난 대화">
      {selected && <div><button className="btn btn-secondary" type="button" onClick={() => {
        setSelected(undefined);
        setDetail(null);
        setError(undefined);
      }}>목록으로</button></div>}
      {error ? (
        <div className="chat-gallery-actions">
          <p role="alert">{error}</p>
          <button className="btn btn-secondary" type="button" onClick={() => {
            setError(undefined);
            setAttempt((current) => current + 1);
          }}>다시 불러오기</button>
        </div>
      ) : selected ? (
        detail ? <PersonalChatTranscript detail={detail} /> : <p role="status">대화 내용을 불러오고 있어요…</p>
      ) : !sessions ? (
        <p role="status">대화 기록을 불러오고 있어요…</p>
      ) : sessions.length === 0 ? (
        <p>아직 저장된 대화가 없어요.</p>
      ) : (
        <ul className="library-simple-list">
          {sessions.map((session) => (
            <li key={session.id}>
              <button className="btn btn-secondary" type="button" onClick={() => setSelected(session.id)}>
                <CharacterEmoji character={session} className="character-emoji--small" />
                {session.characterName} · {new Date(session.lastMessageAt).toLocaleDateString('ko-KR', { timeZone: 'Asia/Seoul' })} · 질문 {session.turnCount}회
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
