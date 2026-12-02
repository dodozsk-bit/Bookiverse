import type { CharacterProfile } from '../types/characterProfile';
import type { RecordAnswers } from '../types/records';
import type { BookChoice, BookCoverResults, BookSearchPage, ClassBook, ClassBookDetail, PersonalBook, PersonalBookDetail } from '../types/library';
import type { CharacterChatbotDraft } from '../types/chatbot';
import { getAuthRequestHeaders } from './apiAuth';

async function libraryRequest<T>(uid: string, params: Record<string, string> = {}, body?: object, signal?: AbortSignal): Promise<T> {
  const query = new URLSearchParams(params);
  const response = await fetch(`/api/library${query.size ? `?${query}` : ''}`, {
    method: body ? 'POST' : 'GET', headers: await getAuthRequestHeaders(uid),
    body: body ? JSON.stringify(body) : undefined, cache: 'no-store', signal,
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result) throw new Error(result?.error ?? '서재에 연결할 수 없어요. 다시 시도해 주세요.');
  return result;
}

export const searchLibraryBooks = (uid: string, q: string, target: string, page: number) =>
  libraryRequest<BookSearchPage>(uid, { action: 'search', q, target, page: String(page) });
export const listPersonalBooks = (uid: string, signal?: AbortSignal) => libraryRequest<PersonalBook[]>(uid, {}, undefined, signal);
export const readPersonalBook = (uid: string, bookId: string, signal?: AbortSignal) => libraryRequest<PersonalBookDetail>(uid, { bookId }, undefined, signal);
export const registerPersonalBook = (uid: string, book: BookChoice) =>
  libraryRequest<{ id: string; duplicate: boolean }>(uid, {}, { action: 'register', book });
export const saveLibraryChatbot = (uid: string, draft: CharacterChatbotDraft, id?: string, book?: BookChoice, profile?: CharacterProfile) =>
  libraryRequest<{ id: string; bookId: string }>(uid, {}, { action: 'saveChatbot', draft, id, book, profile });
export const deletePersonalBook = (uid: string, bookId: string) =>
  libraryRequest(uid, {}, { action: 'delete', bookId });
export const refinePersonalBook = (uid: string, bookId: string, selection: string) =>
  libraryRequest(uid, {}, { action: 'refine', bookId, selection });
export const sharePersonalBook = (uid: string, bookId: string, add: string[], remove: string[]) =>
  libraryRequest(uid, {}, { action: 'share', bookId, add, remove });
export const listClassBooks = (uid: string, classId: string) => libraryRequest<ClassBook[]>(uid, { classId });
export const readClassBook = (uid: string, classId: string, bookId: string) =>
  libraryRequest<ClassBookDetail>(uid, { classId, bookId });
export const removeClassBookShare = (uid: string, classId: string, shareId: string) =>
  libraryRequest(uid, {}, { action: 'removeShare', classId, shareId });

export const readBookCovers = (uid: string, isbns: string[]) =>
  libraryRequest<BookCoverResults>(uid, { action: 'covers', isbns: isbns.join(',') });

export const readReflectionContext = (uid: string, classId: string, chatbotId: string) =>
  libraryRequest<{ bookTitle: string; needsBook: boolean; className: string }>(uid, {
    action: 'reflectionContext', classId, chatbotId,
  });

export interface RecordDraft {
  answers: RecordAnswers;
  rating?: number;
  sharedClassIds: string[];
  confirmBook?: boolean;
}

export type RecordSource =
  | { kind: 'reading'; bookId: string }
  | { kind: 'reflection'; classId: string; chatbotId: string };

export const saveLibraryRecord = (uid: string, recordId: string, draft: RecordDraft,
  source: RecordSource | undefined) =>
  libraryRequest<{ id: string; bookId: string }>(uid, {}, {
    action: source ? 'createRecord' : 'updateRecord', recordId, ...draft, ...source,
  });

export const deleteLibraryRecord = (uid: string, recordId: string) =>
  libraryRequest(uid, {}, { action: 'deleteRecord', recordId });
