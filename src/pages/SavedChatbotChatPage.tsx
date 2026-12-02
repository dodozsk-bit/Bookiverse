import { useEffect, useState } from 'react';
import { ArrowLeft, MessageCircle } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { CharacterInterpretation } from '../components/chatbot/CharacterInterpretation';
import { CharacterTrialChat } from '../components/chatbot/CharacterTrialChat';
import { EmptyState } from '../components/EmptyState';
import { PageHeader } from '../components/PageHeader';
import { useAuth } from '../contexts/AuthContext';
import { getOwnChatbot } from '../services/chatbotService';
import type { CharacterChatbotDraft } from '../types/chatbot';
import './CreateChatbotPage.css';

export function SavedChatbotChatPage() {
  const { firebaseUser } = useAuth();
  const { chatbotId } = useParams();
  if (!firebaseUser || !chatbotId) return null;
  return <SavedChatSession key={JSON.stringify([firebaseUser.uid, chatbotId])} uid={firebaseUser.uid} chatbotId={chatbotId} />;
}

function SavedChatSession({ uid, chatbotId }: { uid: string; chatbotId: string }) {
  const { userProfile } = useAuth();
  const [draft, setDraft] = useState<CharacterChatbotDraft | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const isTeacher = userProfile?.role === 'teacher';

  useEffect(() => {
    let active = true;
    void getOwnChatbot(uid, chatbotId).then(
      (saved) => { if (active) setDraft(saved); },
      () => { if (active) setFailed(true); },
    );
    return () => { active = false; };
  }, [uid, chatbotId, attempt]);

  return (
    <div className="page-stack">
      <PageHeader
        title={draft?.characterName ?? '등장인물과 대화하기'}
        description={draft ? `『${draft.bookTitle}』` : '내가 만든 등장인물과 이야기해 보세요.'}
        badgeText={draft ? '내가 만든 챗봇' : undefined}
        actions={<Link to="/chat" className="btn btn-secondary"><ArrowLeft size={17} aria-hidden="true" /> 목록으로 돌아가기</Link>}
      />
      {draft ? (
        <div className="draft-review">
          <CharacterInterpretation draft={draft} />
          <p className="draft-leave-note">
            {isTeacher
              ? '교사 계정 테스트 대화는 학생 활동 통계에 기록되지 않아요.'
              : '대화 내용은 나의 대화 기록에 저장되며, 내가 속한 학급의 선생님도 확인할 수 있어요.'}
          </p>
          <CharacterTrialChat draft={draft} chatbotId={chatbotId} teacherPreview={isTeacher} />
        </div>
      ) : failed ? (
        <EmptyState
          icon={MessageCircle}
          title="챗봇을 불러오지 못했어요"
          description="내 챗봇 목록을 확인하거나 다시 시도해 주세요."
          action={<button type="button" className="btn btn-secondary" onClick={() => {
            setFailed(false);
            setAttempt((previous) => previous + 1);
          }}>다시 시도하기</button>}
        />
      ) : <p className="draft-panel surface-card" role="status">챗봇을 불러오고 있어요…</p>}
    </div>
  );
}
