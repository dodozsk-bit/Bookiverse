import {
  doc,
  getDocFromServer,
  runTransaction,
  serverTimestamp,
  updateDoc,
  type Timestamp,
} from 'firebase/firestore';
import {
  DEFAULT_AVATAR_ID,
  DEFAULT_USER_ROLE,
  type AvatarId,
  type UserDocument,
  type UserRole,
} from '../types/bookiverse';
import { firestoreDb } from './firebase';

const USERS_COLLECTION = 'users';

export const MIN_NICKNAME_LENGTH = 2;
export const MAX_NICKNAME_LENGTH = 12;

export function normalizeNickname(raw: string): string {
  return raw.trim();
}

export function validateNickname(raw: string): string | null {
  const trimmed = normalizeNickname(raw);
  if (trimmed.length < MIN_NICKNAME_LENGTH) {
    return `닉네임은 ${MIN_NICKNAME_LENGTH}자 이상 입력해 주세요.`;
  }
  if (trimmed.length > MAX_NICKNAME_LENGTH) {
    return `닉네임은 ${MAX_NICKNAME_LENGTH}자 이하로 입력해 주세요.`;
  }
  return null;
}

function getDbOrThrow() {
  if (!firestoreDb) {
    throw new Error('Firebase 설정이 완료되지 않았습니다.');
  }
  return firestoreDb;
}

function isAvatarId(value: unknown): value is AvatarId {
  return (
    value === 'sprout' ||
    value === 'book' ||
    value === 'star' ||
    value === 'owl'
  );
}

function parseUserRole(value: unknown): UserRole {
  return value === 'teacher' ? 'teacher' : 'student';
}

function mapSnapshotToUserDocument(
  uid: string,
  data: Record<string, unknown>,
): UserDocument {
  return {
    uid: typeof data.uid === 'string' ? data.uid : uid,
    nickname: typeof data.nickname === 'string' ? data.nickname : '',
    avatarId: isAvatarId(data.avatarId) ? data.avatarId : DEFAULT_AVATAR_ID,
    role: parseUserRole(data.role),
    createdAt: (data.createdAt as Timestamp | null) ?? null,
    updatedAt: (data.updatedAt as Timestamp | null) ?? null,
    lastLoginAt: (data.lastLoginAt as Timestamp | null) ?? null,
  };
}

export async function getUserDocument(
  uid: string,
): Promise<UserDocument | null> {
  const db = getDbOrThrow();
  const userRef = doc(db, USERS_COLLECTION, uid);
  const snapshot = await getDocFromServer(userRef);

  if (!snapshot.exists()) {
    return null;
  }

  return mapSnapshotToUserDocument(uid, snapshot.data());
}

/**
 * 최초 가입자 문서 생성:
 * - role은 항상 'student'로만 생성됩니다.
 * - 교사 권한은 관리자가 Firebase Console에서 부여합니다.
 */
export async function createUserDocument(params: {
  uid: string;
  nickname: string;
  avatarId?: AvatarId;
}): Promise<UserDocument> {
  const db = getDbOrThrow();
  const validationError = validateNickname(params.nickname);
  if (validationError) {
    throw new Error(validationError);
  }

  const trimmedNickname = normalizeNickname(params.nickname);
  const avatarId = params.avatarId ?? DEFAULT_AVATAR_ID;
  const userRef = doc(db, USERS_COLLECTION, params.uid);

  await runTransaction(db, async (transaction) => {
    const existing = await transaction.get(userRef);
    if (!existing.exists()) {
      transaction.set(userRef, {
        uid: params.uid,
        nickname: trimmedNickname,
        avatarId,
        role: DEFAULT_USER_ROLE,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        lastLoginAt: serverTimestamp(),
      });
    } else if (!existing.data().nickname) {
      transaction.update(userRef, {
        nickname: trimmedNickname,
        avatarId,
        updatedAt: serverTimestamp(),
        lastLoginAt: serverTimestamp(),
      });
    }
  });

  const profile = await getUserDocument(params.uid);
  if (!profile) {
    throw new Error('저장된 사용자 정보를 불러오지 못했습니다.');
  }
  return profile;
}

/**
 * 기존 사용자 로그인 시 lastLoginAt만 갱신하며 role과 nickname은 보존합니다.
 */
export async function updateLastLoginAt(uid: string): Promise<void> {
  const db = getDbOrThrow();
  const userRef = doc(db, USERS_COLLECTION, uid);
  await updateDoc(userRef, {
    lastLoginAt: serverTimestamp(),
  });
}

/**
 * 사용자 프로필 수정 (role 필드는 포함하지 않아 권한 변경이 불가능합니다.)
 */
export async function updateUserNickname(params: {
  uid: string;
  nickname: string;
  avatarId?: AvatarId;
}): Promise<UserDocument> {
  const db = getDbOrThrow();
  const validationError = validateNickname(params.nickname);
  if (validationError) {
    throw new Error(validationError);
  }

  const trimmedNickname = normalizeNickname(params.nickname);
  const userRef = doc(db, USERS_COLLECTION, params.uid);

  const payload: {
    nickname: string;
    updatedAt: ReturnType<typeof serverTimestamp>;
    avatarId?: AvatarId;
  } = {
    nickname: trimmedNickname,
    updatedAt: serverTimestamp(),
  };

  if (params.avatarId) {
    payload.avatarId = params.avatarId;
  }

  await updateDoc(userRef, payload);

  const updated = await getUserDocument(params.uid);
  if (!updated) {
    throw new Error('수정된 사용자 정보를 불러오지 못했습니다.');
  }

  return updated;
}
