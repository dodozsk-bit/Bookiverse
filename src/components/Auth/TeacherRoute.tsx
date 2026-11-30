import { useEffect, type ReactNode } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { Home, ShieldAlert } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { AuthLoadingScreen } from './AuthLoadingScreen';
import { ProfileErrorCard } from './ProfileErrorCard';

interface TeacherRouteProps {
  children: ReactNode;
}

export function TeacherRoute({ children }: TeacherRouteProps) {
  const {
    firebaseUser,
    userProfile,
    isTeacher,
    viewMode,
    setViewMode,
    authLoading,
    profileLoading,
    needsNicknameSetup,
    profileError,
    retryLoadProfile,
    logout,
  } = useAuth();
  const location = useLocation();

  // 교사가 교사용 URL로 직접 진입한 경우 화면 모드도 교사 모드로 동기화합니다.
  useEffect(() => {
    if (isTeacher && viewMode !== 'teacher') {
      setViewMode('teacher');
    }
  }, [isTeacher, viewMode, setViewMode]);

  if (authLoading || (firebaseUser && profileLoading)) {
    return <AuthLoadingScreen message="권한과 서재 정보를 확인하고 있어요..." />;
  }

  if (!firebaseUser) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (profileError) {
    return (
      <ProfileErrorCard
        message={profileError}
        onRetry={() => void retryLoadProfile()}
        onLogout={() => void logout()}
      />
    );
  }

  if (needsNicknameSetup || !userProfile) {
    return <Navigate to="/onboarding" state={{ from: location }} replace />;
  }

  if (!isTeacher) {
    return (
      <div className="auth-loading" role="alert">
        <div
          className="auth-loading__card surface-card"
          style={{ maxWidth: '480px' }}
        >
          <ShieldAlert
            size={36}
            style={{ color: 'var(--color-sage-strong)' }}
            aria-hidden="true"
          />
          <h1
            className="section-heading"
            style={{ fontSize: '1.3rem', marginTop: '4px' }}
          >
            교사 전용 화면입니다
          </h1>
          <p
            style={{
              fontSize: '0.94rem',
              color: 'var(--color-text-secondary)',
              lineHeight: 1.65,
            }}
          >
            이 페이지는 교사 권한이 있는 계정으로만 이용할 수 있어요. 학생
            계정으로는 학생용 독서 활동을 이용해 주세요.
          </p>
          <Link to="/" className="btn btn-primary">
            <Home size={17} aria-hidden="true" />
            <span>학생 홈으로 돌아가기</span>
          </Link>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
