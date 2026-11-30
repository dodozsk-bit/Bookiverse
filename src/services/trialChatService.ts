import type { TrialChatRequest } from '../types/chatbot';
import { getAuthRequestHeaders } from './apiAuth';

export class TrialChatRequestError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function requestTrialChat(signal: AbortSignal, payload?: TrialChatRequest) {
  const headers = await getAuthRequestHeaders();
  const response = await fetch('/api/chat', {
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

export async function checkTrialChatAccess(signal: AbortSignal) {
  const data = await requestTrialChat(signal);
  if (data.allowed !== true) throw new TrialChatRequestError(503, '시험 대화에 연결할 수 없어요. 잠시 후 다시 시도해 주세요.');
}

export async function sendTrialQuestion(payload: TrialChatRequest, signal: AbortSignal) {
  const data = await requestTrialChat(signal, payload);
  if (typeof data.reply !== 'string' || !data.reply.trim()) {
    throw new TrialChatRequestError(502, '답변을 받지 못했어요. 다시 시도해 주세요.');
  }
  return data.reply;
}
