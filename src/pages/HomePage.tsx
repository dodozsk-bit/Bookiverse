import { ReadingStatsGrid } from '../components/ReadingStatsGrid';
import { listPersonalBooks, readPersonalBook } from '../services/libraryService';
import { listOwnChatSessions } from '../services/trialChatService';
import type { ReadingStats } from '../types/bookiverse';
import { useEffect, useState } from 'react';
import { CharacterEmoji } from '../components/chatbot/CharacterEmoji';
import { useAuth } from '../contexts/AuthContext';
import { listOwnChatbots } from '../services/chatbotService';
import type { SavedCharacterChatbot } from '../types/chatbot';
import { Link } from 'react-router-dom';
import { ArrowRight, Sparkles, WandSparkles } from 'lucide-react';
import { HOME_ACTIVITIES } from '../constants/navigation';
import { HomeBannerIllustration } from '../components/HomeBannerIllustration';
import './HomePage.css';

export function HomePage() {
  const { firebaseUser, userProfile, authLoading, profileLoading } = useAuth();
  return (
    <div className="page-stack">
      {/* 5-1. 환영 배너 */}
      <section className="home-banner surface-card" aria-label="환영 배너">
        <div className="home-banner__content">
          <span className="status-pill status-pill--sage">
            <Sparkles size={14} aria-hidden="true" />
            나만의 독서 서재
          </span>
          <h1 className="home-banner__title">책 속 세상이 펼쳐지는 곳</h1>
          <p className="home-banner__description">
            나만의 등장인물 챗봇을 만들고, 친구들과 새로운 이야기를 만나 보세요.
          </p>
          <div className="home-banner__actions">
            <Link to="/create" className="btn btn-primary home-banner__cta">
              <WandSparkles size={18} aria-hidden="true" />
              <span>챗봇 만들기</span>
              <ArrowRight size={17} aria-hidden="true" />
            </Link>
          </div>
        </div>

        <div className="home-banner__visual">
          <HomeBannerIllustration />
        </div>
      </section>

      {/* 5-2. 주요 활동 카드 */}
      <section className="home-section" aria-labelledby="activities-heading">
        <div className="home-section__header">
          <div>
            <h2 id="activities-heading" className="section-heading">
              오늘은 어떤 활동을 할까요?
            </h2>
            <p className="home-section__subtext">
              원하는 활동 카드를 눌러 바로 이동해 보세요.
            </p>
          </div>
        </div>

        <div className="activity-grid">
          {HOME_ACTIVITIES.map((activity) => {
            const Icon = activity.icon;
            return (
              <Link
                key={activity.id}
                to={activity.path}
                className={`activity-card activity-card--${activity.tone}`}
              >
                <div className="activity-card__top">
                  <span
                    className={`activity-card__icon activity-card__icon--${activity.tone}`}
                    aria-hidden="true"
                  >
                    <Icon size={24} strokeWidth={2} />
                  </span>
                  <span className="activity-card__arrow" aria-hidden="true">
                    <ArrowRight size={20} />
                  </span>
                </div>

                <div className="activity-card__body">
                  <h3 className="activity-card__title">{activity.title}</h3>
                  <p className="activity-card__description">
                    {activity.description}
                  </p>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {(!firebaseUser || userProfile?.role === 'student') && <section className="home-section" aria-labelledby="home-footprint-heading">
        <h2 id="home-footprint-heading" className="section-heading">나의 독서 발자취</h2>
        {firebaseUser && userProfile?.role === 'student'
          ? <StudentFootprint key={firebaseUser.uid} uid={firebaseUser.uid} />
          : authLoading || profileLoading ? <p role="status">독서 활동을 불러오고 있어요…</p>
          : <p>로그인하면 나의 독서 활동을 확인할 수 있어요.</p>}
      </section>}
    </div>
  );
}

type FootprintStats = Partial<Record<keyof ReadingStats, number | null>>;

async function countRecordedBooks(uid: string, signal: AbortSignal) {
  const books = await listPersonalBooks(uid, signal);
  const recorded = new Set<string>();
  const batchSize = 6;
  for (let start = 0; start < books.length; start += batchSize) {
    signal.throwIfAborted();
    const details = await Promise.all(books.slice(start, start + batchSize).map(({ id }) => readPersonalBook(uid, id, signal)));
    for (const book of details) {
      if (book.records.some(({ kind }) => kind === 'reading')) recorded.add(book.isbn ? `isbn:${book.isbn}` : `id:${book.id}`);
    }
  }
  return recorded.size;
}

function StudentFootprint({ uid }: { uid: string }) {
  const [stats, setStats] = useState<FootprintStats>({});
  const [character, setCharacter] = useState<SavedCharacterChatbot>();
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    function track(field: keyof ReadingStats, read: Promise<number>) {
      void read.then(
        (value) => { if (!controller.signal.aborted) setStats((current) => ({ ...current, [field]: value })); },
        () => { if (!controller.signal.aborted) setStats((current) => ({ ...current, [field]: null })); },
      );
    }
    track('booksRead', countRecordedBooks(uid, controller.signal));
    track('chatbotsCreated', listOwnChatbots(uid).then((chatbots) => {
      if (!controller.signal.aborted) setCharacter(chatbots[0]);
      return chatbots.length;
    }));
    track('conversationsCount', listOwnChatSessions(controller.signal).then((sessions) =>
      sessions.filter(({ participantUid, turnCount }) => participantUid === uid && turnCount > 0).length));
    return () => controller.abort();
  }, [uid, attempt]);

  return (
    <>
      <ReadingStatsGrid home stats={stats} />
      {Object.values(stats).includes(null) && (
        <div className="chat-gallery-actions">
          <p role="status">일부 활동을 불러오지 못했어요.</p>
          <button className="btn btn-secondary" type="button" onClick={() => {
            setStats({});
            setAttempt((current) => current + 1);
          }}>다시 불러오기</button>
        </div>
      )}
      {character && <RecentCharacter character={character} />}
    </>
  );
}

function RecentCharacter({ character }: { character: SavedCharacterChatbot }) {
  return (
    <section className="home-section" aria-labelledby="home-character-heading">
      <h2 id="home-character-heading" className="section-heading">최근에 작업한 챗봇</h2>
      <Link className="character-card surface-card shared-character-card" to={`/chat/${encodeURIComponent(character.id)}`}>
        <div className="character-card__top">
          <CharacterEmoji character={character} />
          <div><h3>{character.characterName}</h3><p>『{character.bookTitle}』</p></div>
        </div>
        <span className="btn btn-soft-sage">대화하기 <ArrowRight size={16} aria-hidden="true" /></span>
      </Link>
    </section>
  );
}
