import type {
  ChatSessionDetail,
  DashboardPeriod,
  TeacherChatbotDetailData,
  TeacherClassChatbotsData,
  TeacherClassRecordsData,
  TeacherDashboardData,
  TeacherStudentDetailData,
} from '../types/teacher';
import { getAuthRequestHeaders } from './apiAuth';

async function teacherRequest<T>(
  uid: string,
  params: Record<string, string> = {},
  body?: object,
): Promise<T> {
  const query = new URLSearchParams(params);
  const response = await fetch(`/api/teacher${query.size ? `?${query}` : ''}`, {
    method: body ? 'POST' : 'GET',
    headers: await getAuthRequestHeaders(uid),
    body: body ? JSON.stringify(body) : undefined,
    cache: 'no-store',
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || data === null) {
    throw new Error(data?.error ?? '교사 데이터를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.');
  }
  return data as T;
}

export function fetchTeacherDashboard(
  uid: string,
  classId: string | undefined,
  period: DashboardPeriod,
) {
  return teacherRequest<TeacherDashboardData>(uid, {
    action: 'dashboard',
    period,
    ...(classId ? { classId } : {}),
  });
}

export function fetchTeacherStudentDetail(uid: string, classId: string, studentUid: string) {
  return teacherRequest<TeacherStudentDetailData>(uid, {
    action: 'studentDetail',
    classId,
    studentUid,
  });
}

export function fetchTeacherStudentChatSession(
  uid: string,
  classId: string,
  studentUid: string,
  sessionId: string,
) {
  return teacherRequest<ChatSessionDetail>(uid, {
    action: 'studentChatSession',
    classId,
    studentUid,
    sessionId,
  });
}

export function fetchTeacherClassChatbots(uid: string, classId?: string) {
  return teacherRequest<TeacherClassChatbotsData>(uid, {
    action: 'classChatbots',
    ...(classId ? { classId } : {}),
  });
}

export function fetchTeacherChatbotDetail(uid: string, classId: string, chatbotId: string) {
  return teacherRequest<TeacherChatbotDetailData>(uid, {
    action: 'chatbotDetail',
    classId,
    chatbotId,
  });
}

export function fetchTeacherClassRecords(uid: string, classId?: string) {
  return teacherRequest<TeacherClassRecordsData>(uid, {
    action: 'classRecords',
    ...(classId ? { classId } : {}),
  });
}

export function unshareTeacherChatbot(uid: string, classId: string, chatbotId: string) {
  return teacherRequest<{ ok: true }>(uid, {}, {
    action: 'unshareChatbot',
    classId,
    chatbotId,
  });
}

