import { CharacterEmoji } from './CharacterEmoji';
import { useEffect, useState } from 'react';
import { BookOpen, Bot, Search } from 'lucide-react';
import { Link } from 'react-router-dom';
import { EmptyState } from '../EmptyState';
import { listSharedChatbots } from '../../services/classService';
import type { SharedChatbotCard } from '../../types/chatbot';
import '../../pages/ChatWithCharactersPage.css';

function normalize(value: string) {
  return value.trim().normalize('NFC').toLocaleLowerCase();
}

export function ClassChatbotGallery({ uid, classId, base, teacher }: {
  uid: string;
  classId: string;
  base: string;
  teacher: boolean;
}) {
  const [cards, setCards] = useState<SharedChatbotCard[] | null>(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [search, setSearch] = useState('');
  useEffect(() => {
    let active = true;
    void listSharedChatbots(uid, classId).then(
      (result) => { if (active) setCards(result); },
      () => { if (active) setError(true); },
    );
    return () => { active = false; };
  }, [uid, classId, attempt]);

  const term = normalize(search);
  const filtered = cards?.filter(({ bookTitle, characterName, creatorNickname }) =>
    [bookTitle, characterName, creatorNickname].some((value) => normalize(value).includes(term)));

  return (
    <section className="page-stack" aria-labelledby="class-chatbots-heading">
      <div>
        <h2 id="class-chatbots-heading">친구들의 챗봇</h2>
        <p>친구들이 만든 등장인물과 대화하며 다양한 관점을 발견해 보세요.</p>
      </div>
      {error ? (
        <EmptyState icon={Bot} title="챗봇을 불러오지 못했어요" description="연결 상태를 확인하고 다시 시도해 주세요."
          action={<button className="btn btn-secondary" type="button" onClick={() => {
            setError(false);
            setAttempt((previous) => previous + 1);
          }}>다시 시도</button>} />
      ) : !cards ? <p role="status">친구들의 챗봇을 불러오고 있어요…</p> : !cards.length ? (
        <EmptyState icon={Bot} title="아직 공유된 챗봇이 없어요"
          description="학급에 챗봇을 공유하면 여기에 나타나요." />
      ) : (
        <>
          <label className="chat-gallery-search">
            <span>친구들의 챗봇 찾기</span>
            <span><Search size={17} aria-hidden="true" />
              <input type="search" value={search} onChange={(event) => setSearch(event.target.value)}
                placeholder="책 제목, 등장인물 이름, 닉네임" />
            </span>
          </label>
          {filtered?.length ? (
            <SharedChatbotCards cards={filtered} classId={classId} base={base} teacher={teacher} />
          ) : <EmptyState icon={Search} title="검색한 챗봇을 찾지 못했어요" description="다른 검색어를 적어 보세요." />}
        </>
      )}
    </section>
  );
}

export function SharedChatbotCards({ cards, classId, base, teacher, hideBook = false }: {
  cards: SharedChatbotCard[];
  classId: string;
  base: string;
  teacher: boolean;
  hideBook?: boolean;
}) {
  return (
    <div className="chat-gallery-grid">
      {cards.map(({ id, characterName, bookTitle, creatorNickname, avatarEmoji }) => (
        <Link key={id} className="character-card surface-card shared-character-card"
          to={`${base}/${classId}/chatbots/${encodeURIComponent(id)}`}>
          <div className="character-card__top">
            <CharacterEmoji character={{ characterName, bookTitle, avatarEmoji }} />
            <div>
              <h3>{characterName}</h3>
              {!hideBook && <p className="character-card__book"><BookOpen size={15} aria-hidden="true" /> {bookTitle}</p>}
              <p>만든 친구 · {creatorNickname}</p>
            </div>
          </div>
          <span className="btn btn-primary">{teacher ? '해석 보기' : '대화하기'}</span>
        </Link>
      ))}
    </div>
  );
}
