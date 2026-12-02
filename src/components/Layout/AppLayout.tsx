import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Link,
  NavLink,
  Outlet,
  useLocation,
  useNavigate,
} from 'react-router-dom';
import {
  BookOpen,
  GraduationCap,
  LogIn,
  Menu,
  Sprout,
  UserRound,
  X,
} from 'lucide-react';
import { NAV_ITEMS, TEACHER_NAV_ITEMS } from '../../constants/navigation';
import { useAuth } from '../../contexts/AuthContext';
import type { ViewMode } from '../../types/bookiverse';
import { AvatarBadge } from '../Auth/AvatarBadge';
import { BookiverseLogo } from '../BookiverseLogo';
import './AppLayout.css';

export function AppLayout() {
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState(false);
  const drawerRef = useRef<HTMLDialogElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const location = useLocation();
  const navigate = useNavigate();
  const {
    firebaseUser,
    userProfile,
    isTeacher,
    viewMode,
    setViewMode,
    authLoading,
    profileLoading,
    needsNicknameSetup,
  } = useAuth();

  const isTeacherRoute = location.pathname.startsWith('/teacher');
  const effectiveViewMode: ViewMode =
    isTeacher && (viewMode === 'teacher' || isTeacherRoute)
      ? 'teacher'
      : 'student';

  const activeNavItems =
    effectiveViewMode === 'teacher' ? TEACHER_NAV_ITEMS : NAV_ITEMS;

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [location.pathname]);

  const closeDrawer = useCallback(() => {
    drawerRef.current?.close();
    menuButtonRef.current?.focus();
    setIsMobileDrawerOpen(false);
  }, []);

  useEffect(() => {
    if (!isMobileDrawerOpen) return;

    const drawer = drawerRef.current;
    if (!drawer) return;
    drawer.showModal();
    const viewport = window.matchMedia('(max-width: 900px), (max-width: 1024px) and (orientation: portrait)');
    const closeOnDesktop = () => { if (!viewport.matches) closeDrawer(); };
    viewport.addEventListener('change', closeOnDesktop);
    return () => {
      viewport.removeEventListener('change', closeOnDesktop);
      drawer.close();
    };
  }, [closeDrawer, isMobileDrawerOpen]);

  const handleModeSwitch = (targetMode: ViewMode) => {
    if (!isTeacher) return;
    setViewMode(targetMode);
    if (isMobileDrawerOpen) closeDrawer();

    if (targetMode === 'teacher' && !isTeacherRoute) {
      navigate('/teacher');
    } else if (targetMode === 'student' && isTeacherRoute) {
      navigate('/');
    }
  };

  const renderModeSwitcher = (compact = false) => {
    if (!isTeacher) return null;

    return (
      <div
        className={`mode-switcher${compact ? ' mode-switcher--drawer' : ''}`}
        role="group"
        aria-label="화면 모드 전환"
      >
        <button
          type="button"
          className={`mode-switcher__btn${
            effectiveViewMode === 'student' ? ' mode-switcher__btn--active' : ''
          }`}
          aria-pressed={effectiveViewMode === 'student'}
          onClick={() => handleModeSwitch('student')}
        >
          <BookOpen size={15} aria-hidden="true" />
          <span>학생 모드</span>
        </button>
        <button
          type="button"
          className={`mode-switcher__btn${
            effectiveViewMode === 'teacher' ? ' mode-switcher__btn--active' : ''
          }`}
          aria-pressed={effectiveViewMode === 'teacher'}
          onClick={() => handleModeSwitch('teacher')}
        >
          <GraduationCap size={15} aria-hidden="true" />
          <span>교사 모드</span>
        </button>
      </div>
    );
  };

  const renderHeaderUserArea = () => {
    if (authLoading || (firebaseUser && profileLoading)) {
      return (
        <div className="profile-chip profile-chip--loading" aria-live="polite">
          <span className="profile-chip__avatar" aria-hidden="true">
            <UserRound size={18} />
          </span>
          <span className="profile-chip__info">
            <span className="profile-chip__name">확인 중...</span>
            <span className="profile-chip__status">잠시만요</span>
          </span>
        </div>
      );
    }

    if (firebaseUser && needsNicknameSetup) {
      return (
        <Link
          to="/onboarding"
          state={{ from: location }}
          className="btn btn-soft-sage header-auth-btn"
        >
          <span>닉네임 설정하기</span>
        </Link>
      );
    }

    if (firebaseUser && userProfile) {
      return (
        <div className="header-user-controls">
          {renderModeSwitcher()}
          <Link
            to="/mypage"
            className="profile-chip"
            aria-label={`${userProfile.nickname} 마이페이지로 이동`}
          >
            <AvatarBadge avatarId={userProfile.avatarId} size="sm" />
            <span className="profile-chip__info">
              <span className="profile-chip__name">{userProfile.nickname}</span>
              <span className="profile-chip__status">
                {isTeacher ? '교사 계정' : '마이페이지'}
              </span>
            </span>
          </Link>
        </div>
      );
    }

    return (
      <div className="header-guest-area">
        <div className="guest-label" aria-label="현재 게스트 상태">
          <span className="profile-chip__avatar" aria-hidden="true">
            <UserRound size={17} />
          </span>
          <span className="guest-label__text">게스트 독서가</span>
        </div>
        <Link
          to="/login"
          state={{ from: location }}
          className="btn btn-primary header-auth-btn"
        >
          <LogIn size={16} aria-hidden="true" />
          <span>로그인</span>
        </Link>
      </div>
    );
  };

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="app-header__left">
          <button
            type="button"
            ref={menuButtonRef}
            className="app-header__menu-btn touch-target"
            onClick={() => setIsMobileDrawerOpen(true)}
            aria-label="전체 메뉴 열기"
            aria-haspopup="dialog"
            aria-expanded={isMobileDrawerOpen}
          >
            <Menu size={22} aria-hidden="true" />
          </button>

          <Link
            to={effectiveViewMode === 'teacher' ? '/teacher' : '/'}
            className="app-header__logo-link"
            aria-label="Bookiverse 홈으로 이동"
          >
            <BookiverseLogo showTagline />
          </Link>
        </div>

        <div className="app-header__right">{renderHeaderUserArea()}</div>
      </header>

      <div className="app-body">
        <aside className="app-sidebar" aria-label="주 메뉴">
          <nav className="sidebar-nav">
            <p className="sidebar-nav__label">
              {effectiveViewMode === 'teacher' ? '교사용 메뉴' : '서재 메뉴'}
            </p>
            <ul className="sidebar-nav__list">
              {activeNavItems.map((item) => {
                const Icon = item.icon;
                const isExact = item.path === '/' || item.path === '/teacher';
                return (
                  <li key={item.id}>
                    <NavLink
                      to={item.path}
                      end={isExact}
                      className={({ isActive }) =>
                        `sidebar-nav__link touch-target${
                          isActive ? ' sidebar-nav__link--active' : ''
                        }`
                      }
                    >
                      <span className="sidebar-nav__icon" aria-hidden="true">
                        <Icon size={19} strokeWidth={2} />
                      </span>
                      <span className="sidebar-nav__text">{item.label}</span>
                    </NavLink>
                  </li>
                );
              })}
            </ul>
          </nav>

          <div className="sidebar-note">
            <div className="sidebar-note__header">
              <Sprout size={16} aria-hidden="true" />
              <span>
                {effectiveViewMode === 'teacher'
                  ? '교사 수업 공간'
                  : 'Bookiverse 서재'}
              </span>
            </div>
            <p className="sidebar-note__text">
              {effectiveViewMode === 'teacher'
                ? '학급과 학생들의 독서 활동을 관리하고 학생 모드로 직접 체험할 수 있어요.'
                : '책을 읽고 내가 해석한 등장인물을 직접 만들어 보세요.'}
            </p>
          </div>
        </aside>

        <main className="app-main" id="main-content">
          <div className="app-main__container">
            <Outlet />
          </div>
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="mobile-bottom-nav" aria-label="모바일 빠른 메뉴">
        {activeNavItems.map((item) => {
          const Icon = item.icon;
          const isExact = item.path === '/' || item.path === '/teacher';
          return (
            <NavLink
              key={item.id}
              to={item.path}
              end={isExact}
              className={({ isActive }) =>
                `mobile-bottom-nav__item${
                  isActive ? ' mobile-bottom-nav__item--active' : ''
                }`
              }
            >
              <Icon size={20} strokeWidth={2} aria-hidden="true" />
              <span className="mobile-bottom-nav__label">
                {item.mobileLabel}
              </span>
            </NavLink>
          );
        })}
      </nav>

      {/* Mobile Slide-Over Menu Drawer */}
      {isMobileDrawerOpen && (
        <dialog
          ref={drawerRef}
          className="mobile-drawer"
          aria-label="전체 메뉴"
          onCancel={(event) => {
            event.preventDefault();
            closeDrawer();
          }}
          onClick={(event) => { if (event.target === event.currentTarget) closeDrawer(); }}
        >
          <div className="mobile-drawer__content">
            <div className="mobile-drawer__header">
              <BookiverseLogo compact />
              <button
                type="button"
                className="mobile-drawer__close touch-target"
                onClick={closeDrawer}
                aria-label="메뉴 닫기"
                autoFocus
              >
                <X size={20} aria-hidden="true" />
              </button>
            </div>

            {isTeacher && (
              <div className="mobile-drawer__mode-box">
                {renderModeSwitcher(true)}
              </div>
            )}

            <nav className="mobile-drawer__nav" aria-label="모바일 전체 메뉴">
              <ul className="sidebar-nav__list">
                {activeNavItems.map((item) => {
                  const Icon = item.icon;
                  const isExact = item.path === '/' || item.path === '/teacher';
                  return (
                    <li key={item.id}>
                      <NavLink
                        to={item.path}
                        end={isExact}
                        onClick={closeDrawer}
                        className={({ isActive }) =>
                          `sidebar-nav__link touch-target${
                            isActive ? ' sidebar-nav__link--active' : ''
                          }`
                        }
                      >
                        <span className="sidebar-nav__icon" aria-hidden="true">
                          <Icon size={19} strokeWidth={2} />
                        </span>
                        <span className="sidebar-nav__text">{item.label}</span>
                      </NavLink>
                    </li>
                  );
                })}
              </ul>
            </nav>

            <div className="sidebar-note">
              <div className="sidebar-note__header">
                <Sprout size={16} aria-hidden="true" />
                <span>
                  {effectiveViewMode === 'teacher'
                    ? '교사 수업 공간'
                    : '나만의 독서 공간'}
                </span>
              </div>
              <p className="sidebar-note__text">
                {effectiveViewMode === 'teacher'
                  ? '학생 모드와 교사 모드를 오가며 수업을 준비할 수 있어요.'
                  : '책 속 인물과 만나고 친구들의 생각도 함께 나누어 보세요.'}
              </p>
            </div>
          </div>
        </dialog>
      )}
    </div>
  );
}
