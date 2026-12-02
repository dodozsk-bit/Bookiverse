import type { ChatbotSharingStatus, SharedChatbotCard, SharedChatbotInterpretation } from '../types/chatbot';
import type { ClassStudentMember } from '../types/teacher';
import { getAuthRequestHeaders } from './apiAuth';

export interface ClassSummary {
  id: string;
  name: string;
}

export interface ClassDetails extends ClassSummary {
  code?: string;
  students?: string[];
  studentMembers?: ClassStudentMember[];
}

async function request<T>(uid: string, path = '', body?: object): Promise<T> {
  const headers = await getAuthRequestHeaders(uid);
  const response = await fetch(`/api/classes${path}`, {
    headers,
    method: body ? 'POST' : 'GET',
    body: body ? JSON.stringify(body) : undefined,
    cache: 'no-store',
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || data === null) {
    throw new Error(data?.error ?? '학급 정보를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.');
  }
  return data as T;
}

export const listClasses = (uid: string) => request<ClassSummary[]>(uid);
export const getClassDetails = (uid: string, id: string) =>
  request<ClassDetails>(uid, `?id=${encodeURIComponent(id)}`);
export const createClass = (uid: string, name: string) =>
  request<{ id: string }>(uid, '', { action: 'create', name });
export const renameClass = (uid: string, id: string, name: string) =>
  request<{ id: string; name: string }>(uid, '', { action: 'rename', id, name });
export const removeStudentFromClass = (uid: string, id: string, studentUid: string) =>
  request<{ ok: true }>(uid, '', { action: 'removeStudent', id, studentUid });
export const joinClass = (uid: string, code: string) =>
  request<{ id: string; alreadyJoined: boolean }>(uid, '', { action: 'join', code });

export const getSharingStatus = (uid: string) =>
  request<ChatbotSharingStatus>(uid, '?shares=mine');

export const listSharedChatbots = (uid: string, id: string) =>
  request<SharedChatbotCard[]>(uid, `?${new URLSearchParams({ shares: 'list', id })}`);

export const getSharedChatbotCard = (uid: string, id: string, chatbotId: string) =>
  request<SharedChatbotCard>(uid, `?${new URLSearchParams({ shares: 'card', id, chatbotId })}`);

export const getSharedInterpretation = (uid: string, id: string, chatbotId: string) =>
  request<SharedChatbotInterpretation>(uid, `?${new URLSearchParams({ shares: 'interpretation', id, chatbotId })}`);

export const updateSharing = (uid: string, chatbotId: string, add: string[], remove: string[]) =>
  request<{ ok: true }>(uid, '', { action: 'updateSharing', chatbotId, add, remove });

export const removeSharedChatbot = (uid: string, id: string, chatbotId: string) =>
  request<{ ok: true }>(uid, '', { action: 'removeShare', id, chatbotId });
