import type { ChatRequest } from '../types/chatbot';
import type { ChatSessionDetail, ChatSessionSummary } from '../types/teacher';
import { getAuthRequestHeaders } from './apiAuth';
import { firebaseAuth } from './firebase';

export class TrialChatRequestError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function requestTrialChat<T = { allowed?: boolean; reply?: string; error?: string }>(
  signal: AbortSignal,
  payload?: ChatRequest,
  chatbotId?: string,
  classId?: string,
  options?: { teacherPreview?: boolean; extraParams?: Record<string, string> },
): Promise<T> {
  if (!firebaseAuth?.currentUser) throw new TrialChatRequestError(401, '로그인한 뒤 다시 시도해 주세요.');
  const headers = await getAuthRequestHeaders().catch((error: unknown) => {
    const code = error && typeof error === 'object' && 'code' in error ? error.code : null;
    if (code === 'auth/user-token-expired' || code === 'auth/invalid-user-token' || code === 'auth/user-disabled') {
      throw new TrialChatRequestError(401, '로그인 시간이 끝났어요. 다시 로그인해 주세요.');
    }
    throw error;
  });
  const params = new URLSearchParams(options?.extraParams);
  if (chatbotId !== undefined) params.set('chatbotId', chatbotId);
  if (classId !== undefined) params.set('classId', classId);
  if (options?.teacherPreview) params.set('mode', 'teacherPreview');
  const url = params.size ? `/api/chat?${params}` : '/api/chat';
  const response = await fetch(url, {
    method: payload ? 'POST' : 'GET',
    headers,
    body: payload ? JSON.stringify(payload) : undefined,
    signal,
    cache: 'no-store',
  });

  const data = (await response.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!response.ok || !data) {
    throw new TrialChatRequestError(
      response.status,
      data?.error ?? '시험 대화에 연결할 수 없어요. 잠시 후 다시 시도해 주세요.',
    );
  }
  return data;
}

export async function checkTrialChatAccess(
  signal: AbortSignal,
  chatbotId?: string,
  classId?: string,
  teacherPreview = false,
) {
  const data = await requestTrialChat<{ allowed?: boolean }>(
    signal,
    undefined,
    chatbotId,
    classId,
    { teacherPreview },
  );
  if (data.allowed !== true) {
    throw new TrialChatRequestError(503, '시험 대화에 연결할 수 없어요. 잠시 후 다시 시도해 주세요.');
  }
}

export async function sendTrialQuestion(
  payload: ChatRequest,
  signal: AbortSignal,
  classId?: string,
  teacherPreview = false,
) {
  const data = await requestTrialChat<{ reply?: string }>(
    signal,
    payload,
    (classId || teacherPreview) && 'chatbotId' in payload ? payload.chatbotId : undefined,
    classId,
    { teacherPreview },
  );
  if (typeof data.reply !== 'string' || !data.reply.trim()) {
    throw new TrialChatRequestError(502, '답변을 받지 못했어요. 다시 시도해 주세요.');
  }
  return data.reply;
}

export async function listOwnChatSessions(
  signal: AbortSignal,
  chatbotId?: string,
  classId?: string,
): Promise<ChatSessionSummary[]> {
  return requestTrialChat<ChatSessionSummary[]>(signal, undefined, undefined, undefined, {
    extraParams: {
      action: 'sessions',
      ...(chatbotId ? { chatbotId } : {}),
      ...(classId ? { classId } : {}),
    },
  });
}

export async function getOwnChatSessionDetail(
  signal: AbortSignal,
  sessionId: string,
): Promise<ChatSessionDetail> {
  return requestTrialChat<ChatSessionDetail>(signal, undefined, undefined, undefined, {
    extraParams: {
      action: 'session',
      sessionId,
    },
  });
}
