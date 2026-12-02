import { PersonalChatHistory } from '../components/chatbot/PersonalChatHistory';
import { CharacterEmoji } from '../components/chatbot/CharacterEmoji';
import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { BookOpen, MessageCircle, MessagesSquare, Pencil, Search, Trash2, WandSparkles } from 'lucide-react';
import { ChatbotSharing } from '../components/chatbot/ChatbotSharing';
import { DeleteChatbotDialog } from '../components/chatbot/DeleteChatbotDialog';
import { EmptyState } from '../components/EmptyState';
import { PageHeader } from '../components/PageHeader';
import { TabBar, type TabOption } from '../components/TabBar';
import { useAuth } from '../contexts/AuthContext';
import { deleteOwnChatbot, listOwnChatbots } from '../services/chatbotService';
import { getSharingStatus } from '../services/classService';
import type { ChatbotSharingStatus, SavedCharacterChatbot } from '../types/chatbot';
import './ChatWithCharactersPage.css';

type ChatGalleryTab = 'mine' | 'friends' | 'history';
type GalleryResult =
  | { status: 'loading' | 'error' }
  | { status: 'ready'; chatbots: SavedCharacterChatbot[] };

const CHAT_TABS: TabOption<ChatGalleryTab>[] = [
  { id: 'mine', label: '내가 만든 챗봇' },
  { id: 'friends', label: '친구들이 만든 챗봇' },
];

function normalizeSearch(text: string) {
  return text.trim().normalize('NFC').toLocaleLowerCase();
}

export function ChatWithCharactersPage() {
  const { firebaseUser, userProfile } = useAuth();
  if (!firebaseUser) return null;
  return <ChatbotGallery key={`${firebaseUser.uid}:${userProfile?.role}`} uid={firebaseUser.uid} student={userProfile?.role === 'student'} />;
}

function ChatbotGallery({ uid, student }: { uid: string; student: boolean }) {
  const location = useLocation();
  const [activeTab, setActiveTab] = useState<ChatGalleryTab>('mine');
  const [search, setSearch] = useState('');
  const [result, setResult] = useState<GalleryResult>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [selected, setSelected] = useState<SavedCharacterChatbot | null>(null);
  const [deleted, setDeleted] = useState(false);
  const [sharing, setSharing] = useState<ChatbotSharingStatus | 'error' | null>(null);
  const [shareAttempt, setShareAttempt] = useState(0);
  const [shareTarget, setShareTarget] = useState<SavedCharacterChatbot | null>(null);

  useEffect(() => {
    if (!student) return;
    let active = true;
    void getSharingStatus(uid).then(
      (status) => { if (active) setSharing(status); },
      () => { if (active) setSharing('error'); },
    );
    return () => { active = false; };
  }, [uid, student, shareAttempt]);

  useEffect(() => {
    let active = true;
    void listOwnChatbots(uid).then(
      (chatbots) => { if (active) setResult({ status: 'ready', chatbots }); },
      () => { if (active) setResult({ status: 'error' }); },
    );
    return () => { active = false; };
  }, [uid, attempt]);

  async function confirmDelete(chatbot: SavedCharacterChatbot) {
    await deleteOwnChatbot(uid, chatbot.id);
    setResult((previous) => previous.status === 'ready'
      ? { status: 'ready', chatbots: previous.chatbots.filter(({ id }) => id !== chatbot.id) }
      : previous);
    setSelected(null);
    setDeleted(true);
  }

  const searchTerm = normalizeSearch(search);
  const filtered = result.status === 'ready' ? result.chatbots.filter(({ bookTitle, characterName }) =>
    normalizeSearch(bookTitle).includes(searchTerm) || normalizeSearch(characterName).includes(searchTerm),
  ) : [];
  const saved = location.state?.chatbotSaved === true;

  return (
    <div className="page-stack">
      <PageHeader
        title="책 속 등장인물 만나기"
        description="내가 만든 등장인물 챗봇을 찾아보고, 인물에 대한 생각을 더 적어 보세요."
        actions={
          <Link to="/create" className="btn btn-soft-sage">
            <WandSparkles size={18} aria-hidden="true" /> 챗봇 만들기
          </Link>
        }
      />

      {(deleted || saved) && <p className="chat-gallery-status" role="status">
        {deleted ? '챗봇을 삭제했어요.' : '챗봇을 저장했어요!'}
      </p>}

      {student && (
        <p className="chat-gallery-status">
          내가 만든 챗봇과 챗봇과 나눈 대화는 학급에 공유하지 않아도 내가 속한 학급의 선생님이 함께 살펴볼 수 있어요.
        </p>
      )}

      <div className="chat-gallery-controls">
        <TabBar tabs={student ? [...CHAT_TABS, { id: 'history', label: '지난 대화 기록' }] : CHAT_TABS} activeTab={activeTab} onChange={setActiveTab} ariaLabel="챗봇 목록 분류" />
        {activeTab === 'mine' && (
          <label className="chat-gallery-search">
            <span>내 챗봇 찾기</span>
            <span>
              <Search size={17} aria-hidden="true" />
              <input
                type="search"
                placeholder="책 제목이나 등장인물 이름"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </span>
          </label>
        )}
      </div>

      {activeTab === 'history' ? <PersonalChatHistory /> : activeTab === 'friends' ? (
        <EmptyState icon={MessagesSquare} tone="lavender"
          title="학급 친구들의 챗봇을 만나 보세요"
          description="나의 학급에서 친구들이 만든 등장인물을 찾아 대화할 수 있어요."
          action={<Link className="btn btn-primary" to="/classes">나의 학급 보기</Link>}
        />
      ) : (
        <section aria-label="내가 만든 챗봇 목록">
          {result.status === 'loading' && <p className="chat-gallery-status" role="status">내 챗봇을 불러오고 있어요…</p>}
          {result.status === 'error' && (
            <EmptyState icon={MessagesSquare} title="챗봇을 불러오지 못했어요" description="연결 상태를 확인하고 다시 시도해 주세요."
              action={<button type="button" className="btn btn-secondary" onClick={() => {
                setResult({ status: 'loading' });
                setAttempt((previous) => previous + 1);
              }}>다시 시도하기</button>} />
          )}
          {student && sharing === 'error' && (
            <p role="alert">공유 상태를 불러오지 못했어요.{' '}
              <button type="button" className="btn btn-secondary" onClick={() => {
                setSharing(null);
                setShareAttempt((previous) => previous + 1);
              }}>다시 시도</button>
            </p>
          )}
          {result.status === 'ready' && (
            result.chatbots.length === 0 ? (
              <EmptyState icon={MessagesSquare} tone="lavender" title="아직 만든 챗봇이 없어요"
                description="기억에 남는 책 속 인물을 골라 나만의 챗봇을 만들어 보세요."
                action={<Link to="/create" className="btn btn-primary"><WandSparkles size={17} aria-hidden="true" /> 챗봇 만들기</Link>} />
            ) : filtered.length === 0 ? (
              <EmptyState icon={Search} tone="lavender" title="검색한 챗봇을 찾지 못했어요"
                description="책 제목이나 등장인물 이름의 일부를 적어 보세요." />
            ) : (
              <div className="chat-gallery-grid">
                {filtered.map((chatbot) => (
                  <article className="character-card surface-card" key={chatbot.id}>
                    <div className="character-card__top">
                      <CharacterEmoji character={chatbot} />
                      <div>
                        <h3>{chatbot.characterName}</h3>
                        <p className="character-card__book"><BookOpen size={15} aria-hidden="true" /> {chatbot.bookTitle}</p>
                      </div>
                    </div>
                    <p className="character-card__intro">{chatbot.personality}</p>
                    {student && sharing && sharing !== 'error' && (
                      <p className="status-pill status-pill--sage">
                        {sharing.byChatbot[chatbot.id]?.length
                          ? `${sharing.byChatbot[chatbot.id].length}개 학급에 공유 중` : '비공개'}
                      </p>
                    )}
                    <div className="chat-gallery-actions">
                      <Link className="btn btn-primary" to={`/chat/${encodeURIComponent(chatbot.id)}`} aria-label={`${chatbot.characterName}와 대화하기`}>
                        <MessageCircle size={16} aria-hidden="true" /> 대화하기
                      </Link>
                      <Link className="btn btn-secondary" to={`/create?edit=${encodeURIComponent(chatbot.id)}`} aria-label={`${chatbot.characterName} 챗봇 수정하기`}>
                        <Pencil size={16} aria-hidden="true" /> 수정하기
                      </Link>
                      {student && <button type="button" className="btn btn-soft-sage"
                        disabled={!sharing || sharing === 'error'} onClick={() => setShareTarget(chatbot)}>
                        학급에 공유
                      </button>}
                      <button type="button" className="btn btn-secondary" onClick={() => { setSelected(chatbot); setDeleted(false); }}
                        aria-label={`${chatbot.characterName} 챗봇 삭제하기`}>
                        <Trash2 size={16} aria-hidden="true" /> 삭제하기
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )
          )}
        </section>
      )}

      {shareTarget && sharing && sharing !== 'error' && (
        <ChatbotSharing uid={uid} id={shareTarget.id} name={shareTarget.characterName} status={sharing}
          onClose={() => setShareTarget(null)}
          onSave={(classes) => {
            setSharing({ ...sharing, byChatbot: { ...sharing.byChatbot, [shareTarget.id]: classes } });
            setShareTarget(null);
          }}
        />
      )}

      {selected && <DeleteChatbotDialog
        characterName={selected.characterName}
        onCancel={() => setSelected(null)}
        onDelete={() => confirmDelete(selected)}
      />}
    </div>
  );
}
