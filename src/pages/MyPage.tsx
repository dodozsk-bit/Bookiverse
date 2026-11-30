import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  Bot,
  Check,
  CheckCircle2,
  LibraryBig,
  Loader2,
  LogOut,
  Pencil,
  X,
} from 'lucide-react';
import { AvatarBadge } from '../components/Auth/AvatarBadge';
import { EmptyState } from '../components/EmptyState';
import { PageHeader } from '../components/PageHeader';
import { ReadingStatsGrid } from '../components/ReadingStatsGrid';
import { AVATAR_OPTIONS } from '../constants/avatars';
import { useAuth } from '../contexts/AuthContext';
import {
  MAX_NICKNAME_LENGTH,
  normalizeNickname,
  validateNickname,
} from '../services/userService';
import { DEFAULT_AVATAR_ID, type AvatarId, type ReadingStats } from '../types/bookiverse';
import './MyPage.css';

const INITIAL_STATS: ReadingStats = {
  booksRead: 0,
  chatbotsCreated: 0,
  conversationsCount: 0,
};

export function MyPage() {
  const { userProfile, updateNickname, logout } = useAuth();
  const navigate = useNavigate();

  const [isEditing, setIsEditing] = useState(false);
  const [draftNickname, setDraftNickname] = useState(
    userProfile?.nickname ?? '',
  );
  const [draftAvatar, setDraftAvatar] = useState<AvatarId>(
    userProfile?.avatarId ?? DEFAULT_AVATAR_ID,
  );
  const [editError, setEditError] = useState<string | null>(null);
  const [editSuccess, setEditSuccess] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const currentNickname = userProfile?.nickname ?? '독서가';
  const currentAvatarId = userProfile?.avatarId ?? DEFAULT_AVATAR_ID;
  const isTeacherAccount = userProfile?.role === 'teacher';

  const startEditing = () => {
    setDraftNickname(currentNickname);
    setDraftAvatar(currentAvatarId);
    setEditError(null);
    setEditSuccess(null);
    setIsEditing(true);
  };

  const cancelEditing = () => {
    setIsEditing(false);
    setEditError(null);
  };

  const handleSaveProfile = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const validationError = validateNickname(draftNickname);
    if (validationError) {
      setEditError(validationError);
      return;
    }

    setIsSaving(true);
    setEditError(null);

    try {
      await updateNickname(draftNickname, draftAvatar);
      setIsEditing(false);
      setEditSuccess('닉네임과 아바타 정보가 저장되었습니다.');
    } catch (error) {
      setEditError(
        error instanceof Error
          ? error.message
          : '닉네임을 수정하지 못했습니다. 다시 시도해 주세요.',
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleLogout = async () => {
    setIsLoggingOut(true);
    try {
      await logout();
      navigate('/', { replace: true });
    } finally {
      setIsLoggingOut(false);
    }
  };

  return (
    <div className="page-stack">
      <PageHeader
        title="마이페이지"
        description="나의 독서가 프로필을 관리하고 독서 발자취와 활동 기록을 확인해 보세요."
      />

      {/* Profile Card & Logout Area */}
      <section className="mypage-profile surface-card" aria-label="프로필 정보">
        <div className="mypage-profile__top">
          <div className="mypage-profile__main">
            <AvatarBadge avatarId={currentAvatarId} size="lg" />

            <div className="mypage-profile__details">
              <div className="mypage-profile__name-row">
                <h2 className="mypage-profile__name">{currentNickname}</h2>
                <span
                  className={`status-pill ${
                    isTeacherAccount
                      ? 'status-pill--lavender'
                      : 'status-pill--sage'
                  }`}
                >
                  {isTeacherAccount ? '교사 계정' : '학생 계정'}
                </span>
              </div>
              <p className="mypage-profile__subtext">
                안전한 독서 활동을 위해 실명 대신 나만의 닉네임을 사용하고 있어요.
              </p>
            </div>
          </div>

          <div className="mypage-profile__actions">
            {!isEditing && (
              <button
                type="button"
                className="btn btn-soft-sage"
                onClick={startEditing}
              >
                <Pencil size={16} aria-hidden="true" />
                <span>닉네임 수정</span>
              </button>
            )}
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => void handleLogout()}
              disabled={isLoggingOut}
            >
              {isLoggingOut ? (
                <>
                  <Loader2
                    size={16}
                    className="auth-loading__spinner"
                    aria-hidden="true"
                  />
                  <span>로그아웃 중...</span>
                </>
              ) : (
                <>
                  <LogOut size={16} aria-hidden="true" />
                  <span>로그아웃</span>
                </>
              )}
            </button>
          </div>
        </div>

        {editSuccess && !isEditing && (
          <div className="mypage-feedback mypage-feedback--success" role="status">
            <CheckCircle2 size={17} aria-hidden="true" />
            <span>{editSuccess}</span>
          </div>
        )}

        {isEditing && (
          <form
            className="mypage-edit-form"
            onSubmit={(e) => void handleSaveProfile(e)}
          >
            <div className="mypage-edit-form__row">
              <div className="mypage-edit-form__field">
                <div className="mypage-edit-form__label-row">
                  <label
                    htmlFor="mypage-nickname-input"
                    className="mypage-edit-form__label"
                  >
                    새 닉네임
                  </label>
                  <span className="mypage-edit-form__counter">
                    {normalizeNickname(draftNickname).length}/
                    {MAX_NICKNAME_LENGTH}자
                  </span>
                </div>
                <input
                  id="mypage-nickname-input"
                  type="text"
                  className="mypage-edit-form__input"
                  value={draftNickname}
                  onChange={(event) => {
                    setDraftNickname(event.target.value);
                    if (editError) setEditError(null);
                  }}
                  maxLength={20}
                  placeholder="2~12자 닉네임 입력"
                  autoComplete="off"
                  disabled={isSaving}
                />
                <p className="mypage-edit-form__helper">
                  실명이나 개인정보는 입력하지 말아 주세요. (2~12자)
                </p>
              </div>

              <div className="mypage-edit-form__avatars">
                <span className="mypage-edit-form__label">기본 아바타</span>
                <div
                  className="mypage-avatar-options"
                  role="radiogroup"
                  aria-label="기본 아바타 선택"
                >
                  {AVATAR_OPTIONS.map((option) => {
                    const isSelected = draftAvatar === option.id;
                    return (
                      <button
                        key={option.id}
                        type="button"
                        role="radio"
                        aria-checked={isSelected}
                        className={`mypage-avatar-option touch-target${
                          isSelected ? ' mypage-avatar-option--selected' : ''
                        }`}
                        onClick={() => setDraftAvatar(option.id)}
                        disabled={isSaving}
                      >
                        <AvatarBadge avatarId={option.id} size="sm" />
                        <span>{option.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {editError && (
              <div className="mypage-feedback mypage-feedback--error" role="alert">
                <AlertCircle size={17} aria-hidden="true" />
                <span>{editError}</span>
              </div>
            )}

            <div className="mypage-edit-form__actions">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={cancelEditing}
                disabled={isSaving}
              >
                <X size={16} aria-hidden="true" />
                <span>취소</span>
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={isSaving}
              >
                {isSaving ? (
                  <>
                    <Loader2
                      size={16}
                      className="auth-loading__spinner"
                      style={{ color: '#ffffff' }}
                      aria-hidden="true"
                    />
                    <span>저장 중...</span>
                  </>
                ) : (
                  <>
                    <Check size={16} aria-hidden="true" />
                    <span>저장하기</span>
                  </>
                )}
              </button>
            </div>
          </form>
        )}
      </section>

      {/* 나의 독서 발자취 */}
      <section
        className="mypage-section"
        aria-labelledby="mypage-stats-heading"
      >
        <div className="mypage-section__header">
          <h2 id="mypage-stats-heading" className="section-heading">
            나의 독서 발자취
          </h2>
          <span className="status-pill status-pill--beige">활동 기록 준비 중</span>
        </div>

        <ReadingStatsGrid stats={INITIAL_STATS} />
      </section>

      {/* My Chatbots & Reading Records */}
      <div className="mypage-collections">
        <section
          className="mypage-section"
          aria-labelledby="my-chatbots-heading"
        >
          <div className="mypage-section__header">
            <h2 id="my-chatbots-heading" className="section-heading">
              내가 만든 챗봇
            </h2>
            <span className="status-pill status-pill--lavender">준비 중</span>
          </div>
          <EmptyState
            icon={Bot}
            tone="sage"
            title="내가 만든 챗봇이 아직 없어요"
            description="챗봇 만들기 기능이 연결되면 내가 해석해 만든 등장인물 챗봇 목록을 이곳에서 관리할 수 있어요."
          />
        </section>

        <section
          className="mypage-section"
          aria-labelledby="my-records-heading"
        >
          <div className="mypage-section__header">
            <h2 id="my-records-heading" className="section-heading">
              나의 독서 기록
            </h2>
            <span className="status-pill status-pill--beige">준비 중</span>
          </div>
          <EmptyState
            icon={LibraryBig}
            tone="beige"
            title="아직 저장된 독서 기록이 없어요"
            description="우리들의 서재에 책을 기록하면 읽은 날짜와 별점, 인상 깊었던 감상이 이곳에 차곡차곡 모입니다."
          />
        </section>
      </div>
    </div>
  );
}
