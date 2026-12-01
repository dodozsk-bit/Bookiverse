import type { ChatRequest } from '../types/chatbot';
import { getAuthRequestHeaders } from './apiAuth';
import { firebaseAuth } from './firebase';

export class TrialChatRequestError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function requestTrialChat(signal: AbortSignal, payload?: ChatRequest, chatbotId?: string, classId?: string) {
  if (!firebaseAuth?.currentUser) throw new TrialChatRequestError(401, '로그인한 뒤 다시 시도해 주세요.');
  const headers = await getAuthRequestHeaders().catch((error: unknown) => {
    const code = error && typeof error === 'object' && 'code' in error ? error.code : null;
    if (code === 'auth/user-token-expired' || code === 'auth/invalid-user-token' || code === 'auth/user-disabled') {
      throw new TrialChatRequestError(401, '로그인 시간이 끝났어요. 다시 로그인해 주세요.');
    }
    throw error;
  });
  const params = new URLSearchParams();
  if (chatbotId !== undefined) params.set('chatbotId', chatbotId);
  if (classId !== undefined) params.set('classId', classId);
  const url = params.size ? `/api/chat?${params}` : '/api/chat';
  const response = await fetch(url, {
    method: payload ? 'POST' : 'GET',
    headers,
    body: payload ? JSON.stringify(payload) : undefined,
    signal,
    cache: 'no-store',
  });

  const data: { allowed?: boolean; reply?: string; error?: string } | null =
    await response.json().catch(() => null);
  if (!response.ok || !data) {
    throw new TrialChatRequestError(response.status, data?.error ?? '시험 대화에 연결할 수 없어요. 잠시 후 다시 시도해 주세요.');
  }
  return data;
}

export async function checkTrialChatAccess(signal: AbortSignal, chatbotId?: string, classId?: string) {
  const data = await requestTrialChat(signal, undefined, chatbotId, classId);
  if (data.allowed !== true) throw new TrialChatRequestError(503, '시험 대화에 연결할 수 없어요. 잠시 후 다시 시도해 주세요.');
}

export async function sendTrialQuestion(payload: ChatRequest, signal: AbortSignal, classId?: string) {
  const data = await requestTrialChat(signal, payload, classId && 'chatbotId' in payload ? payload.chatbotId : undefined, classId);
  if (typeof data.reply !== 'string' || !data.reply.trim()) {
    throw new TrialChatRequestError(502, '답변을 받지 못했어요. 다시 시도해 주세요.');
  }
  return data.reply;
}
