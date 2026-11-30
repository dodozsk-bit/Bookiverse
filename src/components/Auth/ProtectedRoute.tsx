import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { AuthLoadingScreen } from './AuthLoadingScreen';
import { ProfileErrorCard } from './ProfileErrorCard';

interface ProtectedRouteProps {
  children: ReactNode;
}

export function ProtectedRoute({ children }: ProtectedRouteProps) {
  const {
    firebaseUser,
    userProfile,
    authLoading,
    profileLoading,
    needsNicknameSetup,
    profileError,
    retryLoadProfile,
    logout,
  } = useAuth();
  const location = useLocation();

  if (authLoading || (firebaseUser && profileLoading)) {
    return <AuthLoadingScreen />;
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

  return <>{children}</>;
}
