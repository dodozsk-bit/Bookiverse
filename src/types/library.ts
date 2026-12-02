import type { OwnReadingRecord, SharedReadingRecord } from './records.ts';
import type { SharedChatbotCard } from './chatbot.ts';

export interface BookInfo {
  title: string;
  author: string;
  isbn?: string;
}

export interface BookSearchResult extends BookInfo {
  publisher: string;
  cover: string;
  selection: string;
}

export interface BookSearchPage {
  books: BookSearchResult[];
  nextPage: number | null;
}

export type BookChoice =
  | { kind: 'manual'; title: string; author: string; separate?: boolean }
  | { kind: 'existing'; id: string }
  | { kind: 'search'; selection: string };

export interface PersonalBook extends BookInfo {
  id: string;
  source: 'manual' | 'search' | 'legacy';
  addedAt: number;
  sharedClassIds: string[];
  chatbotCount: number;
}

export interface PersonalBookDetail extends PersonalBook {
  records: OwnReadingRecord[];
  chatbots: Pick<SharedChatbotCard, 'id' | 'characterName' | 'avatarEmoji'>[];
}

export interface ClassBook extends BookInfo {
  id: string;
  friendCount: number;
  chatbotCount: number;
}

export interface ClassBookDetail extends ClassBook {
  friends: string[];
  records: SharedReadingRecord[];
  chatbots: SharedChatbotCard[];
  removableShares?: { id: string; nickname: string }[];
}

export const BOOK_COVER_BATCH_SIZE = 8;
export type BookCoverResults = Partial<Record<string, string | null>>;
