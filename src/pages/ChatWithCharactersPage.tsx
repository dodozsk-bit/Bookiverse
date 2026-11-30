import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { BookOpen, Bot, MessageCircle, MessagesSquare, Pencil, Search, Trash2, WandSparkles } from 'lucide-react';
import { DeleteChatbotDialog } from '../components/chatbot/DeleteChatbotDialog';
import { EmptyState } from '../components/EmptyState';
import { PageHeader } from '../components/PageHeader';
import { TabBar, type TabOption } from '../components/TabBar';
import { UpcomingNotice } from '../components/UpcomingNotice';
import { useAuth } from '../contexts/AuthContext';
import { deleteOwnChatbot, listOwnChatbots } from '../services/chatbotService';
import type { SavedCharacterChatbot } from '../types/chatbot';
import './ChatWithCharactersPage.css';

type ChatGalleryTab = 'mine' | 'friends';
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
  const { firebaseUser } = useAuth();
  if (!firebaseUser) return null;
  return <ChatbotGallery key={firebaseUser.uid} uid={firebaseUser.uid} />;
}

function ChatbotGallery({ uid }: { uid: string }) {
  const location = useLocation();
  const [activeTab, setActiveTab] = useState<ChatGalleryTab>('mine');
  const [search, setSearch] = useState('');
  const [result, setResult] = useState<GalleryResult>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [selected, setSelected] = useState<SavedCharacterChatbot | null>(null);
  const [deleted, setDeleted] = useState(false);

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

      <div className="chat-gallery-controls">
        <TabBar tabs={CHAT_TABS} activeTab={activeTab} onChange={setActiveTab} ariaLabel="챗봇 목록 분류" />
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

      {activeTab === 'friends' ? (
        <UpcomingNotice
          tone="lavender"
          title="친구들이 만든 챗봇은 준비 중이에요"
          description="공유 기능이 열리면 친구들이 책 속 인물을 어떻게 이해했는지 살펴볼 수 있어요."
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
                      <span className="character-card__avatar"><Bot size={26} aria-hidden="true" /></span>
                      <div>
                        <h3>{chatbot.characterName}</h3>
                        <p className="character-card__book"><BookOpen size={15} aria-hidden="true" /> {chatbot.bookTitle}</p>
                      </div>
                    </div>
                    <p className="character-card__intro">{chatbot.personality}</p>
                    <div className="chat-gallery-actions">
                      <Link className="btn btn-primary" to={`/chat/${encodeURIComponent(chatbot.id)}`} aria-label={`${chatbot.characterName}와 대화하기`}>
                        <MessageCircle size={16} aria-hidden="true" /> 대화하기
                      </Link>
                      <Link className="btn btn-secondary" to={`/create?edit=${encodeURIComponent(chatbot.id)}`} aria-label={`${chatbot.characterName} 챗봇 수정하기`}>
                        <Pencil size={16} aria-hidden="true" /> 수정하기
                      </Link>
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

      {selected && <DeleteChatbotDialog
        characterName={selected.characterName}
        onCancel={() => setSelected(null)}
        onDelete={() => confirmDelete(selected)}
      />}
    </div>
  );
}
