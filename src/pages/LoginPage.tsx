import { useEffect } from 'react';
import {
  Link,
  Navigate,
  useLocation,
  type Location,
} from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Loader2,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { AuthLoadingScreen } from '../components/Auth/AuthLoadingScreen';
import { BookiverseLogo } from '../components/BookiverseLogo';
import { useAuth } from '../contexts/AuthContext';
import './LoginPage.css';

interface LocationState {
  from?: Location;
}

function resolveRedirectPath(from?: Location): string {
  if (!from || !from.pathname || from.pathname === '/login') {
    return '/';
  }
  return `${from.pathname}${from.search ?? ''}`;
}

export function LoginPage() {
  const {
    firebaseUser,
    userProfile,
    authLoading,
    profileLoading,
    isSigningIn,
    needsNicknameSetup,
    authError,
    profileError,
    isConfigured,
    signInWithGoogle,
    clearAuthError,
    retryLoadProfile,
    logout,
  } = useAuth();

  const location = useLocation();
  const state = location.state as LocationState | null;
  const targetPath = resolveRedirectPath(state?.from);

  useEffect(() => {
    return () => {
      clearAuthError();
    };
  }, [clearAuthError]);

  if (authLoading || (firebaseUser && profileLoading)) {
    return <AuthLoadingScreen />;
  }

  if (firebaseUser && needsNicknameSetup) {
    return (
      <Navigate to="/onboarding" state={{ from: state?.from }} replace />
    );
  }

  if (firebaseUser && userProfile) {
    return <Navigate to={targetPath} replace />;
  }

  const displayedError = authError ?? profileError;

  return (
    <div className="auth-page">
      <div className="auth-page__backdrop" aria-hidden="true">
        <span className="auth-page__blob auth-page__blob--sage" />
        <span className="auth-page__blob auth-page__blob--lavender" />
        <span className="auth-page__blob auth-page__blob--beige" />
      </div>

      <main className="auth-card surface-card">
        <div className="auth-card__brand">
          <BookiverseLogo showTagline />
        </div>

        <div className="auth-card__body">
          <span className="status-pill status-pill--sage">
            <Sparkles size={14} aria-hidden="true" />
            <span>책 속 인물과 만나는 나만의 독서 공간</span>
          </span>

          <h1 className="auth-card__title">독서 여행을 시작해 볼까요?</h1>
          <p className="auth-card__description">
            로그인하고 나만의 등장인물 챗봇과 서재를 만들어 보세요.
          </p>

          {!isConfigured && (
            <div className="auth-alert" role="alert">
              <AlertCircle size={18} aria-hidden="true" />
              <span>
                Firebase 환경변수가 설정되지 않았습니다. 관리자에게 설정을
                요청해 주세요.
              </span>
            </div>
          )}

          {displayedError && (
            <div className="auth-alert" role="alert">
              <AlertCircle size={18} aria-hidden="true" />
              <span>{displayedError}</span>
            </div>
          )}

          <div className="auth-card__actions">
            {firebaseUser && profileError ? (
              <div className="auth-card__recovery">
                <button
                  type="button"
                  className="btn btn-primary auth-google-btn"
                  onClick={() => void retryLoadProfile()}
                >
                  사용자 정보 다시 불러오기
                </button>
                <button
                  type="button"
                  className="btn btn-secondary auth-google-btn"
                  onClick={() => void logout()}
                >
                  다른 Google 계정으로 로그인하기
                </button>
              </div>
            ) : (
              <button
                type="button"
                className="btn btn-primary auth-google-btn"
                onClick={() => void signInWithGoogle()}
                disabled={isSigningIn || !isConfigured}
              >
                {isSigningIn ? (
                  <>
                    <Loader2
                      size={19}
                      className="auth-loading__spinner"
                      style={{ color: '#ffffff' }}
                      aria-hidden="true"
                    />
                    <span>Google 계정 확인 중...</span>
                  </>
                ) : (
                  <>
                    <span className="google-mark" aria-hidden="true">
                      <svg viewBox="0 0 24 24" width="18" height="18">
                        <path
                          fill="#4285F4"
                          d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.44a5.5 5.5 0 0 1-2.39 3.61v3h3.87c2.26-2.08 3.57-5.15 3.57-8.85Z"
                        />
                        <path
                          fill="#34A853"
                          d="M12 24c3.24 0 5.95-1.07 7.93-2.9l-3.87-3c-1.07.72-2.44 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.96H1.28v3.09A12 12 0 0 0 12 24Z"
                        />
                        <path
                          fill="#FBBC05"
                          d="M5.28 14.29A7.18 7.18 0 0 1 4.9 12c0-.79.14-1.56.38-2.29V6.62H1.28a12 12 0 0 0 0 10.76l4-3.09Z"
                        />
                        <path
                          fill="#EA4335"
                          d="M12 4.75c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0 7.31 0 3.25 2.69 1.28 6.62l4 3.09C6.23 6.86 8.88 4.75 12 4.75Z"
                        />
                      </svg>
                    </span>
                    <span>Google 계정으로 시작하기</span>
                  </>
                )}
              </button>
            )}

            <div className="auth-privacy-note">
              <ShieldCheck size={16} aria-hidden="true" />
              <span>
                Google 계정의 실명과 프로필 사진은 다른 학생에게 공개되지
                않습니다.
              </span>
            </div>
          </div>
        </div>

        <footer className="auth-card__footer">
          <p className="auth-card__motto">Read · Imagine · Connect</p>
          <Link to="/" className="auth-card__home-link touch-target">
            <ArrowLeft size={16} aria-hidden="true" />
            <span>홈 화면 둘러보기</span>
          </Link>
        </footer>
      </main>
    </div>
  );
}

