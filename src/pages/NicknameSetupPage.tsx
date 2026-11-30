import { useState, type FormEvent } from 'react';
import { Navigate, useLocation, type Location } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Loader2,
  LogOut,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { AuthLoadingScreen } from '../components/Auth/AuthLoadingScreen';
import { AvatarBadge } from '../components/Auth/AvatarBadge';
import { BookiverseLogo } from '../components/BookiverseLogo';
import { AVATAR_OPTIONS } from '../constants/avatars';
import { useAuth } from '../contexts/AuthContext';
import {
  MAX_NICKNAME_LENGTH,
  normalizeNickname,
  validateNickname,
} from '../services/userService';
import { DEFAULT_AVATAR_ID, type AvatarId } from '../types/bookiverse';
import './NicknameSetupPage.css';

interface LocationState {
  from?: Location;
}

function resolveRedirectPath(from?: Location): string {
  if (
    !from ||
    !from.pathname ||
    from.pathname === '/login' ||
    from.pathname === '/onboarding'
  ) {
    return '/';
  }
  return `${from.pathname}${from.search ?? ''}`;
}

export function NicknameSetupPage() {
  const {
    firebaseUser,
    userProfile,
    authLoading,
    profileLoading,
    needsNicknameSetup,
    completeNicknameSetup,
    logout,
  } = useAuth();

  const [nickname, setNickname] = useState('');
  const [selectedAvatar, setSelectedAvatar] =
    useState<AvatarId>(DEFAULT_AVATAR_ID);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const location = useLocation();
  const state = location.state as LocationState | null;
  const targetPath = resolveRedirectPath(state?.from);

  if (authLoading || (firebaseUser && profileLoading)) {
    return <AuthLoadingScreen />;
  }

  if (!firebaseUser) {
    return <Navigate to="/login" state={{ from: state?.from }} replace />;
  }

  if (!needsNicknameSetup && userProfile) {
    return <Navigate to={targetPath} replace />;
  }

  const trimmedLength = normalizeNickname(nickname).length;

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const validationError = validateNickname(nickname);
    if (validationError) {
      setErrorMessage(validationError);
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      await completeNicknameSetup(nickname, selectedAvatar);
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : '닉네임을 저장하는 중 문제가 발생했습니다. 다시 시도해 주세요.',
      );
      setIsSubmitting(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-page__backdrop" aria-hidden="true">
        <span className="auth-page__blob auth-page__blob--sage" />
        <span className="auth-page__blob auth-page__blob--lavender" />
        <span className="auth-page__blob auth-page__blob--beige" />
      </div>

      <main className="onboarding-card surface-card">
        <div className="onboarding-card__brand">
          <BookiverseLogo compact />
          <span className="status-pill status-pill--sage">
            <Sparkles size={13} aria-hidden="true" />
            최초 로그인 설정
          </span>
        </div>

        <div className="onboarding-card__intro">
          <h1 className="onboarding-card__title">
            나만의 독서가 이름을 만들어 보세요!
          </h1>
          <p className="onboarding-card__description">
            Bookiverse에서 사용할 닉네임을 정해 주세요.
          </p>
        </div>

        <form className="onboarding-form" onSubmit={(e) => void handleSubmit(e)}>
          <div className="onboarding-field">
            <div className="onboarding-field__label-row">
              <label htmlFor="nickname-input" className="onboarding-field__label">
                닉네임
              </label>
              <span className="onboarding-field__counter">
                {trimmedLength}/{MAX_NICKNAME_LENGTH}자
              </span>
            </div>

            <input
              id="nickname-input"
              type="text"
              className="onboarding-input"
              value={nickname}
              onChange={(event) => {
                setNickname(event.target.value);
                if (errorMessage) setErrorMessage(null);
              }}
              placeholder="예: 책읽는새싹, 달빛독서가"
              maxLength={20}
              autoComplete="off"
              autoFocus
              disabled={isSubmitting}
            />

            <p className="onboarding-field__helper">
              2~12자 이내로 입력해 주세요. 앞뒤 공백은 자동으로 정리됩니다.
            </p>
          </div>

          <div className="onboarding-privacy-box">
            <ShieldAlert size={18} aria-hidden="true" />
            <p>
              본인의 <strong>실명(본명), 학교·반·번호, 전화번호</strong> 같은
              개인정보는 입력하지 말고, 안전한 별명을 사용해 주세요.
            </p>
          </div>

          <div className="onboarding-field">
            <span className="onboarding-field__label">
              기본 독서가 아바타 고르기
            </span>
            <div
              className="avatar-picker"
              role="radiogroup"
              aria-label="기본 독서가 아바타"
            >
              {AVATAR_OPTIONS.map((option) => {
                const isSelected = selectedAvatar === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    className={`avatar-picker__item touch-target${
                      isSelected ? ' avatar-picker__item--selected' : ''
                    }`}
                    onClick={() => setSelectedAvatar(option.id)}
                    disabled={isSubmitting}
                  >
                    <AvatarBadge avatarId={option.id} size="md" />
                    <span className="avatar-picker__label">{option.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {errorMessage && (
            <div className="auth-alert" role="alert">
              <AlertCircle size={18} aria-hidden="true" />
              <span>{errorMessage}</span>
            </div>
          )}

          <button
            type="submit"
            className="btn btn-primary onboarding-submit-btn"
            disabled={isSubmitting}
          >
            {isSubmitting ? (
              <>
                <Loader2
                  size={19}
                  className="auth-loading__spinner"
                  style={{ color: '#ffffff' }}
                  aria-hidden="true"
                />
                <span>저장하는 중...</span>
              </>
            ) : (
              <>
                <span>독서 여행 시작하기</span>
                <ArrowRight size={18} aria-hidden="true" />
              </>
            )}
          </button>
        </form>

        <footer className="onboarding-card__footer">
          <button
            type="button"
            className="onboarding-logout-link touch-target"
            onClick={() => void logout()}
            disabled={isSubmitting}
          >
            <LogOut size={15} aria-hidden="true" />
            <span>다른 Google 계정으로 로그인하기</span>
          </button>
        </footer>
      </main>
    </div>
  );
}
