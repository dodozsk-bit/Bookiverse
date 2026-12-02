import type { CharacterProfile } from './characterProfile.ts';
import type { AvatarId } from './bookiverse.ts';
import type { CharacterChatbotDraft } from './chatbot.ts';
import type { OwnReadingRecord } from './records.ts';

export type DashboardPeriod = 'all' | '7d' | '30d';

export interface TeacherClassSummary {
  id: string;
  name: string;
  code: string;
}

export interface ClassStudentMember {
  uid: string;
  nickname: string;
  avatarId: AvatarId;
  joinedAt: number;
}

export type TeacherActivityType =
  | 'reading_record'
  | 'reflection_record'
  | 'chatbot_create'
  | 'chatbot_share'
  | 'chat_session';

export interface TeacherActivityItem {
  id: string;
  type: TeacherActivityType;
  studentUid: string;
  studentNickname: string;
  bookTitle: string;
  characterName?: string;
  chatbotId?: string;
  sessionId?: string;
  occurredAt: number;
}

export interface TeacherStudentRow {
  uid: string;
  nickname: string;
  avatarId: AvatarId;
  joinedAt: number;
  recordCount: number;
  chatbotCount: number;
  sessionCount: number;
  lastActivityAt: number | null;
}

export interface TeacherDashboardData {
  classes: TeacherClassSummary[];
  selectedClass: TeacherClassSummary | null;
  period: DashboardPeriod;
  cumulativeSummary: {
    studentCount: number;
    recordCount: number;
    chatbotCount: number;
    sessionCount: number;
  };
  periodSummary: {
    recordCount: number;
    chatbotCount: number;
    sessionCount: number;
  };
  recentActivities: TeacherActivityItem[];
  students: TeacherStudentRow[];
}

export interface TeacherStudentRecordItem extends OwnReadingRecord {
  bookTitle: string;
  bookAuthor: string;
  bookIsbn?: string;
  isSharedInClass: boolean;
  sharedClassCount: number;
  chatbotExists?: boolean;
}

export interface TeacherStudentChatbotItem extends CharacterProfile {
  id: string;
  bookTitle: string;
  characterName: string;
  libraryBookId?: string;
  draft: CharacterChatbotDraft;
  createdAt: number;
  updatedAt: number;
  isSharedInClass: boolean;
  sharedClassCount: number;
  sessionCount: number;
}

export interface ChatSessionSummary extends CharacterProfile {
  id: string;
  participantUid: string;
  participantNickname?: string;
  chatbotId: string;
  chatbotOwnerUid: string;
  chatbotOwnerNickname: string;
  classId: string | null;
  bookTitle: string;
  characterName: string;
  sourceType: 'own' | 'shared';
  turnCount: number;
  createdAt: number;
  updatedAt: number;
  lastMessageAt: number;
  chatbotExists: boolean;
}

export interface ChatMessageItem {
  id: string;
  turnId: string;
  turnIndex: number;
  role: 'user' | 'assistant';
  content: string;
  createdAt: number;
}

export interface ChatSessionDetail {
  session: ChatSessionSummary;
  messages: ChatMessageItem[];
}

export interface TeacherStudentDetailData {
  classInfo: TeacherClassSummary;
  student: ClassStudentMember;
  stats: {
    recordCount: number;
    chatbotCount: number;
    sessionCount: number;
  };
  records: TeacherStudentRecordItem[];
  chatbots: TeacherStudentChatbotItem[];
  chatSessions: ChatSessionSummary[];
  timeline: TeacherActivityItem[];
}

export interface TeacherChatbotListItem extends CharacterProfile {
  id: string;
  characterName: string;
  bookTitle: string;
  ownerUid: string;
  ownerNickname: string;
  createdAt: number;
  updatedAt: number;
  isSharedInClass: boolean;
  sessionCount: number;
  personality: string;
}

export interface TeacherClassChatbotsData {
  classes: TeacherClassSummary[];
  selectedClass: TeacherClassSummary | null;
  chatbots: TeacherChatbotListItem[];
}

export interface TeacherChatbotDetailData {
  classInfo: TeacherClassSummary;
  chatbot: CharacterProfile & {
    id: string;
    ownerUid: string;
    ownerNickname: string;
    bookTitle: string;
    characterName: string;
    libraryBookId?: string;
    draft: CharacterChatbotDraft;
    createdAt: number;
    updatedAt: number;
    isSharedInClass: boolean;
  };
  relatedBookId?: string;
  relatedRecords: TeacherStudentRecordItem[];
  sessions: ChatSessionSummary[];
}

export interface TeacherClassRecordListItem extends TeacherStudentRecordItem {
  studentUid: string;
  studentNickname: string;
}

export interface TeacherClassRecordsData {
  classes: TeacherClassSummary[];
  selectedClass: TeacherClassSummary | null;
  records: TeacherClassRecordListItem[];
}
