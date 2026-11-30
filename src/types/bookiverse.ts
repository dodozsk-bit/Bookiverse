import type { Timestamp } from 'firebase/firestore';

export type ActivityTone = 'sage' | 'lavender' | 'beige' | 'blue';

export type AvatarId = 'sprout' | 'book' | 'star' | 'owl';

export type UserRole = 'student' | 'teacher';

export type ViewMode = 'student' | 'teacher';

export const DEFAULT_AVATAR_ID: AvatarId = 'sprout';
export const DEFAULT_USER_ROLE: UserRole = 'student';

export interface ReadingStats {
  booksRead: number;
  chatbotsCreated: number;
  conversationsCount: number;
}

export interface TeacherDashboardStats {
  classroomCount: number;
  studentCount: number;
  studentChatbotsCount: number;
  studentRecordsCount: number;
}

/**
 * Firestore `users/{uid}` 문서 구조
 * - role은 최초 가입 시 'student'로 저장되며 클라이언트에서 임의로 수정할 수 없습니다.
 * - 교사 권한은 관리자가 Firebase Console에서 부여합니다.
 */
export interface UserDocument {
  uid: string;
  nickname: string;
  avatarId: AvatarId;
  role: UserRole;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
  lastLoginAt: Timestamp | null;
}

export interface FutureClassroomScopedFields {
  managedClassIds?: string[];
  enrolledClassIds?: string[];
}

export interface CharacterChatbotDraft {
  bookTitle: string;
  characterName: string;
  personality: string;
  speechStyle: string;
  situation: string;
  actionsAndThoughts: string;
  textualEvidence: string;
}

export interface CharacterChatbot extends CharacterChatbotDraft {
  id: string;
  creatorNickname: string;
  avatarUrl?: string;
  introduction: string;
  createdAt?: string;
}

export interface ReadingRecord {
  id: string;
  bookTitle: string;
  coverUrl?: string;
  readDate: string;
  rating: number;
  reflection: string;
  linkedChatbotId?: string;
  linkedChatbotName?: string;
  ownerNickname: string;
}

export interface HotSeatingRoom {
  id: string;
  title: string;
  bookTitle: string;
  characterName: string;
  hostNickname: string;
  participantCount: number;
  status: 'waiting' | 'active';
}
