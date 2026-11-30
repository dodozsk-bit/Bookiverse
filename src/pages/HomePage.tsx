import { Link } from 'react-router-dom';
import { ArrowRight, Sparkles, WandSparkles } from 'lucide-react';
import { HOME_ACTIVITIES } from '../constants/navigation';
import type { ReadingStats } from '../types/bookiverse';
import { HomeBannerIllustration } from '../components/HomeBannerIllustration';
import { ReadingStatsGrid } from '../components/ReadingStatsGrid';
import './HomePage.css';

const INITIAL_STATS: ReadingStats = {
  booksRead: 0,
  chatbotsCreated: 0,
  conversationsCount: 0,
};

export function HomePage() {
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

      {/* 5-2. 주요 활동 카드 (2x2) */}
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

      {/* 5-3. 나의 독서 발자취 */}
      <section className="home-section" aria-labelledby="footprint-heading">
        <div className="home-section__header">
          <div>
            <h2 id="footprint-heading" className="section-heading">
              나의 독서 발자취
            </h2>
            <p className="home-section__subtext">
              책 기록과 챗봇 활동 기능이 연결되면 나의 독서 발자취가 자동으로 모여요.
            </p>
          </div>
          <span className="status-pill status-pill--beige">활동 기록 준비 중</span>
        </div>

        <ReadingStatsGrid stats={INITIAL_STATS} />
      </section>
    </div>
  );
}
