import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  getFirebaseAuthErrorMessage,
  getFirestoreErrorMessage,
} from '../services/authErrorMessages';
import {
  firebaseAuth,
  googleAuthProvider,
  isFirebaseConfigured,
} from '../services/firebase';
import {
  createUserDocument,
  getUserDocument,
  updateLastLoginAt,
  updateUserNickname,
} from '../services/userService';
import type { AvatarId, UserDocument, ViewMode } from '../types/bookiverse';

const VIEW_MODE_STORAGE_KEY = 'bookiverse_view_mode';

function readStoredViewMode(): ViewMode {
  try {
    const saved = sessionStorage.getItem(VIEW_MODE_STORAGE_KEY);
    return saved === 'teacher' ? 'teacher' : 'student';
  } catch {
    return 'student';
  }
}

function writeStoredViewMode(mode: ViewMode) {
  try {
    sessionStorage.setItem(VIEW_MODE_STORAGE_KEY, mode);
  } catch {
    // sessionStorage를 사용할 수 없는 환경에서는 무시합니다.
  }
}

interface AuthContextValue {
  firebaseUser: User | null;
  userProfile: UserDocument | null;
  isTeacher: boolean;
  viewMode: ViewMode;
  setViewMode: (mode: ViewMode) => void;
  authLoading: boolean;
  profileLoading: boolean;
  isSigningIn: boolean;
  needsNicknameSetup: boolean;
  authError: string | null;
  profileError: string | null;
  isConfigured: boolean;
  signInWithGoogle: () => Promise<boolean>;
  completeNicknameSetup: (nickname: string, avatarId?: AvatarId) => Promise<void>;
  updateNickname: (nickname: string, avatarId?: AvatarId) => Promise<void>;
  logout: () => Promise<void>;
  clearAuthError: () => void;
  retryLoadProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserDocument | null>(null);
  const [preferredViewMode, setPreferredViewMode] = useState<ViewMode>(
    readStoredViewMode,
  );
  const [authLoading, setAuthLoading] = useState<boolean>(isFirebaseConfigured);
  const [profileLoading, setProfileLoading] = useState<boolean>(false);
  const [isSigningIn, setIsSigningIn] = useState<boolean>(false);
  const [needsNicknameSetup, setNeedsNicknameSetup] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);

  const profileLoadVersion = useRef(0);
  const lastLoginSyncedUidRef = useRef<string | null>(null);

  const loadUserProfile = useCallback(async (user: User) => {
    const version = ++profileLoadVersion.current;
    const isCurrent = () =>
      profileLoadVersion.current === version && firebaseAuth?.currentUser === user;
    setProfileLoading(true);
    setProfileError(null);

    try {
      const existingProfile = await getUserDocument(user.uid);
      if (!isCurrent()) return;

      if (!existingProfile || !existingProfile.nickname) {
        setUserProfile(null);
        setNeedsNicknameSetup(true);
        return;
      }

      if (lastLoginSyncedUidRef.current !== user.uid) {
        await updateLastLoginAt(user.uid);
        if (!isCurrent()) return;
        lastLoginSyncedUidRef.current = user.uid;
      }

      setUserProfile(existingProfile);
      setNeedsNicknameSetup(false);
    } catch (error) {
      if (!isCurrent()) return;
      setUserProfile(null);
      setNeedsNicknameSetup(false);
      setProfileError(getFirestoreErrorMessage(error));
    } finally {
      if (isCurrent()) setProfileLoading(false);
    }
  }, []);

  const invalidateProfileLoad = useCallback(() => {
    profileLoadVersion.current++;
  }, []);

  useEffect(() => {
    if (!isFirebaseConfigured || !firebaseAuth) {
      return;
    }

    const unsubscribe = onAuthStateChanged(
      firebaseAuth,
      (user) => {
        setUserProfile(null);
        setFirebaseUser(user);
        setAuthLoading(false);

        if (!user) {
          invalidateProfileLoad();
          lastLoginSyncedUidRef.current = null;
          setNeedsNicknameSetup(false);
          setProfileError(null);
          setProfileLoading(false);
          writeStoredViewMode('student');
          setPreferredViewMode('student');
          return;
        }

        void loadUserProfile(user);
      },
      (error) => {
        setAuthLoading(false);
        setAuthError(getFirebaseAuthErrorMessage(error));
      },
    );

    return () => {
      invalidateProfileLoad();
      unsubscribe();
    };
  }, [invalidateProfileLoad, loadUserProfile]);

  const isTeacher =
    !!firebaseUser &&
    userProfile?.uid === firebaseUser.uid &&
    userProfile.role === 'teacher';

  // 실제 권한이 teacher가 아니면 화면 모드는 항상 student로 강제됩니다.
  const viewMode: ViewMode = isTeacher ? preferredViewMode : 'student';

  const setViewMode = useCallback(
    (mode: ViewMode) => {
      if (!isTeacher) {
        writeStoredViewMode('student');
        setPreferredViewMode('student');
        return;
      }
      writeStoredViewMode(mode);
      setPreferredViewMode(mode);
    },
    [isTeacher],
  );

  const signInWithGoogle = useCallback(async (): Promise<boolean> => {
    if (!isFirebaseConfigured || !firebaseAuth || !googleAuthProvider) {
      setAuthError(
        'Firebase 환경변수가 설정되지 않아 로그인할 수 없습니다. 설정을 확인해 주세요.',
      );
      return false;
    }

    setIsSigningIn(true);
    setAuthError(null);

    try {
      lastLoginSyncedUidRef.current = null;
      await signInWithPopup(firebaseAuth, googleAuthProvider);
      return true;
    } catch (error) {
      setAuthError(getFirebaseAuthErrorMessage(error));
      return false;
    } finally {
      setIsSigningIn(false);
    }
  }, []);

  const completeNicknameSetup = useCallback(
    async (nickname: string, avatarId?: AvatarId) => {
      if (!firebaseUser) {
        throw new Error('로그인 상태를 확인할 수 없습니다. 다시 로그인해 주세요.');
      }

      try {
        const created = await createUserDocument({
          uid: firebaseUser.uid,
          nickname,
          avatarId,
        });
        if (firebaseAuth?.currentUser !== firebaseUser) return;
        lastLoginSyncedUidRef.current = firebaseUser.uid;
        setUserProfile(created);
        setNeedsNicknameSetup(false);
        setProfileError(null);
      } catch (error) {
        throw new Error(getFirestoreErrorMessage(error), { cause: error });
      }
    },
    [firebaseUser],
  );

  const updateNickname = useCallback(
    async (nickname: string, avatarId?: AvatarId) => {
      if (!firebaseUser) {
        throw new Error('로그인 상태를 확인할 수 없습니다. 다시 로그인해 주세요.');
      }

      try {
        const updated = await updateUserNickname({
          uid: firebaseUser.uid,
          nickname,
          avatarId,
        });
        if (firebaseAuth?.currentUser !== firebaseUser) return;
        setUserProfile(updated);
        setProfileError(null);
      } catch (error) {
        throw new Error(getFirestoreErrorMessage(error), { cause: error });
      }
    },
    [firebaseUser],
  );

  const logout = useCallback(async () => {
    if (!firebaseAuth) return;

    setAuthError(null);
    try {
      await signOut(firebaseAuth);
      lastLoginSyncedUidRef.current = null;
      setUserProfile(null);
      setNeedsNicknameSetup(false);
      setProfileError(null);
      writeStoredViewMode('student');
      setPreferredViewMode('student');
    } catch (error) {
      setAuthError(getFirebaseAuthErrorMessage(error));
    }
  }, []);

  const clearAuthError = useCallback(() => {
    setAuthError(null);
  }, []);

  const retryLoadProfile = useCallback(async () => {
    if (!firebaseUser) return;
    await loadUserProfile(firebaseUser);
  }, [firebaseUser, loadUserProfile]);

  const value = useMemo<AuthContextValue>(
    () => ({
      firebaseUser,
      userProfile,
      isTeacher,
      viewMode,
      setViewMode,
      authLoading,
      profileLoading,
      isSigningIn,
      needsNicknameSetup,
      authError,
      profileError,
      isConfigured: isFirebaseConfigured,
      signInWithGoogle,
      completeNicknameSetup,
      updateNickname,
      logout,
      clearAuthError,
      retryLoadProfile,
    }),
    [
      firebaseUser,
      userProfile,
      isTeacher,
      viewMode,
      setViewMode,
      authLoading,
      profileLoading,
      isSigningIn,
      needsNicknameSetup,
      authError,
      profileError,
      signInWithGoogle,
      completeNicknameSetup,
      updateNickname,
      logout,
      clearAuthError,
      retryLoadProfile,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth는 AuthProvider 내부에서 사용해야 합니다.');
  }
  return context;
}
