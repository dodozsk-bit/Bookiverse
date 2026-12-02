import { readCharacterProfile, type CharacterProfile } from '../src/types/characterProfile.ts';
import { FieldValue, Timestamp, type DocumentSnapshot, type Firestore } from 'firebase-admin/firestore';
import type { ChatMessageItem, ChatSessionDetail, ChatSessionSummary } from '../src/types/teacher.ts';
import { CLASS_ID, ClassError, getRole } from './classes.ts';

const VALID_ID = /^[a-zA-Z0-9_-]{1,128}$/;

export function chatSessionsRef(db: Firestore, uid: string) {
  return db.collection('users').doc(uid).collection('chatSessions');
}

export function validChatEntityId(value: unknown, label: string): string {
  if (typeof value !== 'string' || !VALID_ID.test(value) || /^__.*__$/.test(value)) {
    throw new ClassError(400, `${label} 형식을 다시 확인해 주세요.`);
  }
  return value;
}

export interface RecordChatTurnParams extends CharacterProfile {
  participantUid: string;
  sessionId: string;
  turnId: string;
  chatbotId: string;
  chatbotOwnerUid: string;
  classId: string | null;
  bookTitle: string;
  characterName: string;
  question: string;
  reply: string;
}

type SessionIdentity = Pick<RecordChatTurnParams, 'participantUid' | 'sessionId' | 'chatbotId' | 'chatbotOwnerUid' | 'classId'>;

function sessionMatches(doc: DocumentSnapshot, identity: SessionIdentity) {
  return doc.get('participantUid') === identity.participantUid
    && doc.get('chatbotId') === identity.chatbotId
    && doc.get('chatbotOwnerUid') === identity.chatbotOwnerUid
    && (doc.get('classId') ?? null) === identity.classId;
}

export async function readChatSessionProfile(db: Firestore, identity: SessionIdentity): Promise<CharacterProfile | null> {
  const session = await chatSessionsRef(db, identity.participantUid).doc(validChatEntityId(identity.sessionId, '대화 세션')).get();
  if (!session.exists) return null;
  if (!sessionMatches(session, identity)) throw new ClassError(409, '대화 세션 정보가 일치하지 않아요.');
  return readCharacterProfile(session.data() ?? {});
}

/**
 * 학생이 실제 AI 챗봇 응답을 성공적으로 받은 뒤에만 대화 세션과 메시지를 저장합니다.
 * - `turnId` 기반 멱등성 체크로 재시도나 중복 요청 시에도 메시지가 중복 저장되지 않습니다.
 * - 교사 체험/테스트 대화는 호출 측에서 제외합니다.
 */
export async function recordStudentChatTurn(db: Firestore, params: RecordChatTurnParams): Promise<CharacterProfile> {
  const sessionId = validChatEntityId(params.sessionId, '대화 세션');
  const turnId = validChatEntityId(params.turnId, '대화 턴');
  const chatbotId = validChatEntityId(params.chatbotId, '챗봇');
  if (params.classId !== null && !CLASS_ID.test(params.classId)) {
    throw new ClassError(400, '학급 정보를 확인할 수 없어요.');
  }

  const sessionRef = chatSessionsRef(db, params.participantUid).doc(sessionId);
  const messagesRef = sessionRef.collection('messages');
  const userMessageRef = messagesRef.doc(`${turnId}_u`);
  const assistantMessageRef = messagesRef.doc(`${turnId}_a`);

  return db.runTransaction(async (tx) => {
    const [existingSession, existingUserMessage] = await tx.getAll(sessionRef, userMessageRef);
    if (existingSession.exists) {
      if (!sessionMatches(existingSession, params)) {
        throw new ClassError(409, '대화 세션 정보가 일치하지 않아요.');
      }
      const snapshot = readCharacterProfile(existingSession.data() ?? {});
      if (existingUserMessage.exists) return snapshot;
      const currentTurns = Number(existingSession.get('turnCount') ?? 0);
      const nextTurnIndex = currentTurns + 1;
      tx.update(sessionRef, {
        bookTitle: params.bookTitle,
        characterName: params.characterName,
        turnCount: FieldValue.increment(1),
        updatedAt: FieldValue.serverTimestamp(),
        lastMessageAt: FieldValue.serverTimestamp(),
      });
      tx.create(userMessageRef, {
        turnId,
        turnIndex: nextTurnIndex,
        role: 'user',
        content: params.question,
        createdAt: FieldValue.serverTimestamp(),
      });
      tx.create(assistantMessageRef, {
        turnId,
        turnIndex: nextTurnIndex,
        role: 'assistant',
        content: params.reply,
        createdAt: FieldValue.serverTimestamp(),
      });
      return snapshot;
    }

    const snapshot = readCharacterProfile(params);
    tx.create(sessionRef, {
      ...snapshot,
      sessionId,
      participantUid: params.participantUid,
      chatbotId,
      chatbotOwnerUid: params.chatbotOwnerUid,
      classId: params.classId,
      bookTitle: params.bookTitle,
      characterName: params.characterName,
      sourceType: params.participantUid === params.chatbotOwnerUid ? 'own' : 'shared',
      turnCount: 1,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
      lastMessageAt: FieldValue.serverTimestamp(),
    });
    tx.create(userMessageRef, {
      turnId,
      turnIndex: 1,
      role: 'user',
      content: params.question,
      createdAt: FieldValue.serverTimestamp(),
    });
    tx.create(assistantMessageRef, {
      turnId,
      turnIndex: 1,
      role: 'assistant',
      content: params.reply,
      createdAt: FieldValue.serverTimestamp(),
    });
    return snapshot;
  });
}

function millisOf(value: unknown): number {
  return value instanceof Timestamp ? value.toMillis() : 0;
}

export function mapSessionSummary(
  doc: DocumentSnapshot,
  nicknames: Map<string, string>,
  existingChatbots?: Set<string>,
): ChatSessionSummary {
  const ownerUid = (doc.get('chatbotOwnerUid') as string) ?? '';
  const participantUid = (doc.get('participantUid') as string) ?? '';
  const chatbotId = (doc.get('chatbotId') as string) ?? '';
  const createdAt = millisOf(doc.get('createdAt'));
  const updatedAt = millisOf(doc.get('updatedAt')) || createdAt;
  const lastMessageAt = millisOf(doc.get('lastMessageAt')) || updatedAt;

  return {
    id: doc.id,
    ...readCharacterProfile(doc.data() ?? {}),
    participantUid,
    participantNickname: nicknames.get(participantUid) ?? '학생',
    chatbotId,
    chatbotOwnerUid: ownerUid,
    chatbotOwnerNickname: nicknames.get(ownerUid) ?? (ownerUid === participantUid ? '나' : '학급 친구'),
    classId: (doc.get('classId') as string | null) ?? null,
    bookTitle: (doc.get('bookTitle') as string) ?? '',
    characterName: (doc.get('characterName') as string) ?? '',
    sourceType: doc.get('sourceType') === 'shared' ? 'shared' : 'own',
    turnCount: Number(doc.get('turnCount') ?? 0),
    createdAt,
    updatedAt,
    lastMessageAt,
    chatbotExists: existingChatbots ? existingChatbots.has(chatbotId) : true,
  };
}

export function mapSessionMessages(docs: DocumentSnapshot[]): ChatMessageItem[] {
  return docs
    .map((doc) => ({
      id: doc.id,
      turnId: (doc.get('turnId') as string) ?? '',
      turnIndex: Number(doc.get('turnIndex') ?? 0),
      role: (doc.get('role') === 'assistant' ? 'assistant' : 'user') as 'user' | 'assistant',
      content: (doc.get('content') as string) ?? '',
      createdAt: millisOf(doc.get('createdAt')),
    }))
    .sort((a, b) => {
      if (a.turnIndex !== b.turnIndex) return a.turnIndex - b.turnIndex;
      if (a.role !== b.role) return a.role === 'user' ? -1 : 1;
      return a.createdAt - b.createdAt || a.id.localeCompare(b.id);
    });
}

export async function listOwnChatSessions(
  db: Firestore,
  uid: string,
  chatbotId?: string | null,
  classId?: string | null,
): Promise<ChatSessionSummary[]> {
  await getRole(db, uid);
  let queryRef: FirebaseFirestore.Query = chatSessionsRef(db, uid);
  if (chatbotId) {
    queryRef = queryRef.where('chatbotId', '==', validChatEntityId(chatbotId, '챗봇'));
  }
  const snapshot = await queryRef.get();
  const docs = snapshot.docs.filter((doc) => {
    if (classId !== undefined && classId !== null) {
      return doc.get('classId') === classId;
    }
    return true;
  });

  const ownerIds = [...new Set(docs.map((doc) => doc.get('chatbotOwnerUid') as string).filter(Boolean))];
  const profileSnaps = ownerIds.length
    ? await db.getAll(...ownerIds.map((ownerUid) => db.collection('users').doc(ownerUid)))
    : [];
  const nicknames = new Map<string, string>();
  for (const snap of profileSnaps) {
    if (snap.exists) {
      const nick = snap.get('nickname');
      if (typeof nick === 'string' && nick.trim()) nicknames.set(snap.id, nick);
    }
  }

  return docs
    .map((doc) => mapSessionSummary(doc, nicknames))
    .sort((a, b) => b.lastMessageAt - a.lastMessageAt || a.id.localeCompare(b.id));
}

export async function getOwnChatSessionDetail(
  db: Firestore,
  uid: string,
  sessionId: string,
): Promise<ChatSessionDetail> {
  await getRole(db, uid);
  const validSessionId = validChatEntityId(sessionId, '대화 세션');
  const sessionRef = chatSessionsRef(db, uid).doc(validSessionId);
  const [sessionSnap, messagesSnap] = await Promise.all([
    sessionRef.get(),
    sessionRef.collection('messages').get(),
  ]);

  if (!sessionSnap.exists || sessionSnap.get('participantUid') !== uid) {
    throw new ClassError(404, '대화 기록을 찾지 못했어요.');
  }

  const ownerUid = (sessionSnap.get('chatbotOwnerUid') as string) ?? '';
  const profileSnaps = ownerUid
    ? await db.getAll(db.collection('users').doc(uid), db.collection('users').doc(ownerUid))
    : [await db.collection('users').doc(uid).get()];
  const nicknames = new Map<string, string>();
  for (const snap of profileSnaps) {
    if (snap.exists) {
      const nick = snap.get('nickname');
      if (typeof nick === 'string' && nick.trim()) nicknames.set(snap.id, nick);
    }
  }

  return {
    session: mapSessionSummary(sessionSnap, nicknames),
    messages: mapSessionMessages(messagesSnap.docs),
  };
}

