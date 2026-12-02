import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FieldValue, Timestamp, type Firestore } from 'firebase-admin/firestore';
import { recordStudentChatTurn } from '../server/chatSessions.ts';
import { removeStudentFromClass, renameClass } from '../server/classes.ts';
import {
  getTeacherChatbotDetail,
  getTeacherClassChatbots,
  getTeacherClassRecords,
  getTeacherDashboard,
  getTeacherStudentChatSession,
  getTeacherStudentDetail,
  unshareClassChatbotForTeacher,
} from '../server/teacher.ts';
import { createTrialChatHandler } from '../server/trialChat.ts';

class FakeDocSnapshot {
  readonly id: string;
  readonly ref: FakeDocRef;
  private readonly raw: Record<string, unknown> | undefined;

  constructor(ref: FakeDocRef, raw: Record<string, unknown> | undefined) {
    this.ref = ref;
    this.id = ref.id;
    this.raw = raw;
  }

  get exists() {
    return this.raw !== undefined;
  }

  data() {
    return this.raw ? { ...this.raw } : undefined;
  }

  get(field: string) {
    return this.raw ? this.raw[field] : undefined;
  }
}

class FakeQuerySnapshot {
  readonly docs: FakeDocSnapshot[];
  constructor(docs: FakeDocSnapshot[]) {
    this.docs = docs;
  }
  get empty() {
    return this.docs.length === 0;
  }
  get size() {
    return this.docs.length;
  }
}

class FakeCollectionRef {
  readonly path: string;
  private readonly store: Map<string, Record<string, unknown>>;
  private readonly filters: Array<{ field: string; op: string; value: unknown }>;
  readonly parent: FakeDocRef | null;

  constructor(
    store: Map<string, Record<string, unknown>>,
    path: string,
    parent: FakeDocRef | null = null,
    filters: Array<{ field: string; op: string; value: unknown }> = [],
  ) {
    this.store = store;
    this.path = path;
    this.parent = parent;
    this.filters = filters;
  }

  doc(id: string): FakeDocRef {
    return new FakeDocRef(this.store, `${this.path}/${id}`, this);
  }

  where(field: string, op: string, value: unknown): FakeCollectionRef {
    return new FakeCollectionRef(this.store, this.path, this.parent, [...this.filters, { field, op, value }]);
  }

  async get(): Promise<FakeQuerySnapshot> {
    const prefix = `${this.path}/`;
    const matches: FakeDocSnapshot[] = [];
    for (const [docPath, data] of this.store.entries()) {
      if (!docPath.startsWith(prefix)) continue;
      const rest = docPath.slice(prefix.length);
      if (rest.includes('/')) continue;
      if (this.matchesFilters(data)) {
        matches.push(new FakeDocSnapshot(this.doc(rest), data));
      }
    }
    return new FakeQuerySnapshot(matches);
  }

  protected matchesFilters(data: Record<string, unknown>) {
    return this.filters.every(({ field, op, value }) => {
      if (op === '==') return data[field] === value;
      if (op === 'array-contains') return Array.isArray(data[field]) && data[field].includes(value);
      return false;
    });
  }
}

class FakeCollectionGroup {
  private readonly store: Map<string, Record<string, unknown>>;
  private readonly groupName: string;
  private readonly filters: Array<{ field: string; op: string; value: unknown }>;

  constructor(
    store: Map<string, Record<string, unknown>>,
    groupName: string,
    filters: Array<{ field: string; op: string; value: unknown }> = [],
  ) {
    this.store = store;
    this.groupName = groupName;
    this.filters = filters;
  }

  where(field: string, op: string, value: unknown) {
    return new FakeCollectionGroup(this.store, this.groupName, [...this.filters, { field, op, value }]);
  }

  async get(): Promise<FakeQuerySnapshot> {
    const matches: FakeDocSnapshot[] = [];
    for (const [docPath, data] of this.store.entries()) {
      const parts = docPath.split('/');
      if (parts.length < 2 || parts[parts.length - 2] !== this.groupName) continue;
      if (this.filters.every(({ field, op, value }) => op === '==' && data[field] === value)) {
        const ref = new FakeDocRef(this.store, docPath, null);
        matches.push(new FakeDocSnapshot(ref, data));
      }
    }
    return new FakeQuerySnapshot(matches);
  }
}

class FakeDocRef {
  readonly path: string;
  readonly id: string;
  readonly parent: FakeCollectionRef;
  private readonly store: Map<string, Record<string, unknown>>;

  constructor(store: Map<string, Record<string, unknown>>, path: string, parent: FakeCollectionRef | null) {
    this.store = store;
    this.path = path;
    const parts = path.split('/');
    this.id = parts[parts.length - 1];
    this.parent = parent ?? new FakeCollectionRef(store, parts.slice(0, -1).join('/'));
  }

  collection(name: string): FakeCollectionRef {
    return new FakeCollectionRef(this.store, `${this.path}/${name}`, this);
  }

  async get(): Promise<FakeDocSnapshot> {
    return new FakeDocSnapshot(this, this.store.get(this.path));
  }
}

function applyFieldTransform(current: Record<string, unknown> | undefined, patch: Record<string, unknown>) {
  const next: Record<string, unknown> = { ...(current ?? {}) };
  const serverNow = Timestamp.fromMillis(1_733_000_000_000);
  const serverSentinel = JSON.stringify(FieldValue.serverTimestamp());

  for (const [key, value] of Object.entries(patch)) {
    if (value && typeof value === 'object') {
      const serialized = JSON.stringify(value);
      if (serialized === serverSentinel) {
        next[key] = serverNow;
        continue;
      }
      if ('operand' in value && typeof (value as { operand?: unknown }).operand === 'number') {
        const prev = typeof next[key] === 'number' ? (next[key] as number) : 0;
        next[key] = prev + ((value as { operand: number }).operand);
        continue;
      }
      if ('elements' in value && Array.isArray((value as { elements?: unknown }).elements)) {
        const prev = Array.isArray(next[key]) ? [...(next[key] as unknown[])] : [];
        const removeSet = new Set((value as { elements: unknown[] }).elements);
        next[key] = prev.filter((item) => !removeSet.has(item));
        continue;
      }
    }
    next[key] = value;
  }
  return next;
}

function createFakeFirestore(initial: Record<string, Record<string, unknown>> = {}): Firestore {
  const store = new Map<string, Record<string, unknown>>(Object.entries(initial));

  const tx = {
    get: async (target: FakeDocRef | FakeCollectionRef) => target.get(),
    getAll: async (...refs: FakeDocRef[]) => Promise.all(refs.map((ref) => ref.get())),
    create: (ref: FakeDocRef, data: Record<string, unknown>) => {
      if (store.has(ref.path)) throw new Error(`Already exists: ${ref.path}`);
      store.set(ref.path, applyFieldTransform(undefined, data));
    },
    set: (ref: FakeDocRef, data: Record<string, unknown>) => {
      store.set(ref.path, applyFieldTransform(undefined, data));
    },
    update: (ref: FakeDocRef, patch: Record<string, unknown>) => {
      const current = store.get(ref.path);
      if (!current) throw new Error(`Missing: ${ref.path}`);
      store.set(ref.path, applyFieldTransform(current, patch));
    },
    delete: (ref: FakeDocRef) => {
      store.delete(ref.path);
    },
  };

  return {
    collection: (name: string) => new FakeCollectionRef(store, name),
    collectionGroup: (name: string) => new FakeCollectionGroup(store, name),
    getAll: async (...refs: FakeDocRef[]) => Promise.all(refs.map((ref) => ref.get())),
    runTransaction: async <T>(fn: (transaction: typeof tx) => Promise<T>) => fn(tx),
  } as unknown as Firestore;
}

const CLASS_A = 'classAAAAAAAAAAAAAAA';
const CLASS_B = 'classBBBBBBBBBBBBBBB';

function seedDatabase() {
  const now = Date.now();
  const tsRecent = Timestamp.fromMillis(now - 2 * 24 * 60 * 60 * 1000);
  const tsOld = Timestamp.fromMillis(now - 45 * 24 * 60 * 60 * 1000);

  return createFakeFirestore({
    'users/teacherA': { uid: 'teacherA', nickname: '김선생님', avatarId: 'sprout', role: 'teacher' },
    'users/teacherB': { uid: 'teacherB', nickname: '박선생님', avatarId: 'owl', role: 'teacher' },
    'users/student1': { uid: 'student1', nickname: '민지', avatarId: 'book', role: 'student' },
    'users/student2': { uid: 'student2', nickname: '준호', avatarId: 'star', role: 'student' },

    [`classes/${CLASS_A}`]: { name: '4학년 1반', teacherUid: 'teacherA', code: 'ABC123', createdAt: tsOld },
    [`classes/${CLASS_B}`]: { name: '4학년 2반', teacherUid: 'teacherB', code: 'XYZ789', createdAt: tsOld },

    [`classes/${CLASS_A}/classMemberships/student1`]: { classId: CLASS_A, studentUid: 'student1', joinedAt: tsOld },
    [`classes/${CLASS_A}/classMemberships/student2`]: { classId: CLASS_A, studentUid: 'student2', joinedAt: tsRecent },
    [`classes/${CLASS_B}/classMemberships/student1`]: { classId: CLASS_B, studentUid: 'student1', joinedAt: tsRecent },

    // student1 개인 서재 책 & 비공개/공개 기록
    'users/student1/libraryBooks/book1': { title: '어린 왕자', author: '생텍쥐페리', isbn: '9780156012195', sharedClassIds: [] },
    'users/student1/libraryRecords/rec1': {
      bookId: 'book1',
      kind: 'reading',
      answers: { scene: '사막에서 여우를 만난 장면', thoughts: '친구의 의미가 깊었어요.' },
      rating: 5,
      sharedClassIds: [],
      createdAt: tsRecent,
      updatedAt: tsRecent,
    },
    'users/student1/libraryRecords/rec2': {
      bookId: 'book1',
      kind: 'reflection',
      answers: { after: '친구의 해석도 공감되었어요.' },
      sharedClassIds: [CLASS_A],
      chatbotId: 'bot2',
      classId: CLASS_A,
      characterName: '장미',
      creatorNickname: '준호',
      createdAt: tsOld,
      updatedAt: tsOld,
    },

    // student1 비공개 챗봇 + student2 학급 공유 챗봇
    'chatbots/bot1': {
      ownerId: 'student1',
      visibility: 'private',
      bookTitle: '어린 왕자',
      characterName: '여우',
      selectionReason: '지혜로운 말이 인상 깊었어요.',
      personality: '차분하고 다정해요.',
      speechStyle: '조용히 이야기해요.',
      situation: '어린 왕자를 기다려요.',
      actionsAndThoughts: '길들여지는 것을 소중히 여겨요.',
      textualEvidence: '네 시에 온다면 세 시부터 행복할 거야.',
      libraryBookId: 'book1',
      createdAt: tsRecent,
      updatedAt: tsRecent,
    },
    'chatbots/bot2': {
      ownerId: 'student2',
      visibility: 'private',
      bookTitle: '어린 왕자',
      characterName: '장미',
      selectionReason: '도도하지만 마음이 약해요.',
      personality: '자존심이 강해요.',
      speechStyle: '새침하게 말해요.',
      situation: '왕자를 배웅해요.',
      actionsAndThoughts: '사실은 왕자를 아꼈어요.',
      textualEvidence: '바보 같으니, 사랑했으면서.',
      createdAt: tsOld,
      updatedAt: tsOld,
    },
    [`classes/${CLASS_A}/classChatbotShares/bot2`]: {
      ownerUid: 'student2',
      chatbotCreatedAt: tsOld,
      sharedAt: tsRecent,
    },

    // student1이 student2의 bot2와 CLASS_A에서 나눈 대화 + CLASS_B에서 나눈 별도 대화
    'users/student1/chatSessions/sessA': {
      sessionId: 'sessA',
      participantUid: 'student1',
      chatbotId: 'bot2',
      chatbotOwnerUid: 'student2',
      classId: CLASS_A,
      bookTitle: '어린 왕자',
      characterName: '장미',
      sourceType: 'shared',
      turnCount: 2,
      createdAt: tsRecent,
      updatedAt: tsRecent,
      lastMessageAt: tsRecent,
    },
    'users/student1/chatSessions/sessA/messages/t1_u': {
      turnId: 't1', turnIndex: 1, role: 'user', content: '왜 왕자에게 쌀쌀맞게 굴었어?', createdAt: tsRecent,
    },
    'users/student1/chatSessions/sessA/messages/t1_a': {
      turnId: 't1', turnIndex: 1, role: 'assistant', content: '부끄러워서 진심을 말하기 어려웠어.', createdAt: tsRecent,
    },
    'users/student1/chatSessions/sessB': {
      sessionId: 'sessB',
      participantUid: 'student1',
      chatbotId: 'bot2',
      chatbotOwnerUid: 'student2',
      classId: CLASS_B,
      bookTitle: '어린 왕자',
      characterName: '장미',
      sourceType: 'shared',
      turnCount: 1,
      createdAt: tsRecent,
      updatedAt: tsRecent,
      lastMessageAt: tsRecent,
    },
  });
}

test('teacher dashboard aggregates real class stats, period filter, and excludes other class sessions', async () => {
  const db = seedDatabase();

  const all = await getTeacherDashboard(db, 'teacherA', CLASS_A, 'all');
  assert.equal(all.cumulativeSummary.studentCount, 2);
  assert.equal(all.cumulativeSummary.recordCount, 2);
  assert.equal(all.cumulativeSummary.chatbotCount, 2);
  assert.equal(all.cumulativeSummary.sessionCount, 1);

  const student1Row = all.students.find((row) => row.uid === 'student1');
  const student2Row = all.students.find((row) => row.uid === 'student2');
  assert.equal(student1Row?.sessionCount, 1, 'dialogue count is attributed to participant student1, not creator student2');
  assert.equal(student2Row?.sessionCount, 0);

  const week = await getTeacherDashboard(db, 'teacherA', CLASS_A, '7d');
  assert.equal(week.cumulativeSummary.recordCount, 2);
  assert.equal(week.periodSummary.recordCount, 1);
  assert.equal(week.periodSummary.chatbotCount, 1);
  assert.equal(week.periodSummary.sessionCount, 1);

  await assert.rejects(() => getTeacherDashboard(db, 'student1', CLASS_A, 'all'), { status: 403 });
  await assert.rejects(() => getTeacherDashboard(db, 'teacherB', CLASS_A, 'all'), { status: 404 });
});

test('personal activity is visible to each current teacher and class activity stays in its source class', async () => {
  const db = seedDatabase();
  const sessions = db.collection('users').doc('student1').collection('chatSessions');
  const shared = (await sessions.doc('sessA').get()).data();
  await db.runTransaction(async (tx) => {
    tx.set(sessions.doc('own-session'), {
      ...shared, chatbotId: 'bot1', chatbotOwnerUid: 'student1', classId: null, sourceType: 'own',
    });
    tx.set(sessions.doc('unscoped-shared'), { ...shared, classId: null });
    tx.set(sessions.doc('wrong-participant'), { ...shared, participantUid: 'student2' });
  });

  for (const [teacher, classId, sharedId, recordCount] of [
    ['teacherA', CLASS_A, 'sessA', 2], ['teacherB', CLASS_B, 'sessB', 1],
  ] as const) {
    const dashboard = await getTeacherDashboard(db, teacher, classId, 'all');
    const detail = await getTeacherStudentDetail(db, teacher, classId, 'student1');
    const records = await getTeacherClassRecords(db, teacher, classId);
    assert.equal(dashboard.cumulativeSummary.sessionCount, 2);
    assert.deepEqual(detail.chatSessions.map(({ id }) => id).sort(), ['own-session', sharedId]);
    assert.equal(dashboard.cumulativeSummary.recordCount, recordCount);
    assert.equal(detail.records.length, recordCount);
    assert.equal(records.records.length, recordCount);
    await getTeacherStudentChatSession(db, teacher, classId, 'student1', 'own-session');
    await assert.rejects(
      () => getTeacherStudentChatSession(db, teacher, classId, 'student1', 'unscoped-shared'),
      { status: 404 },
    );
  }
});

test('teacher can inspect private reading records, original chatbots, and scoped chat sessions, and cannot access other classes', async () => {
  const db = seedDatabase();

  const detail = await getTeacherStudentDetail(db, 'teacherA', CLASS_A, 'student1');
  assert.equal(detail.records.length, 2);
  const privateRec = detail.records.find((r) => r.id === 'rec1');
  assert.equal(privateRec?.isSharedInClass, false);
  assert.equal(privateRec?.answers.scene, '사막에서 여우를 만난 장면');

  assert.equal(detail.chatbots.length, 1);
  assert.equal(detail.chatbots[0].draft.textualEvidence, '네 시에 온다면 세 시부터 행복할 거야.');
  assert.equal(detail.chatbots[0].isSharedInClass, false);

  assert.equal(detail.chatSessions.length, 1);
  assert.equal(detail.chatSessions[0].id, 'sessA');

  const session = await getTeacherStudentChatSession(db, 'teacherA', CLASS_A, 'student1', 'sessA');
  assert.equal(session.messages.length, 2);
  assert.equal(session.messages[0].role, 'user');
  assert.equal(session.messages[1].role, 'assistant');

  await assert.rejects(
    () => getTeacherStudentChatSession(db, 'teacherA', CLASS_A, 'student1', 'sessB'),
    { status: 404 },
  );
  await assert.rejects(() => getTeacherStudentDetail(db, 'teacherB', CLASS_A, 'student1'), { status: 404 });
});

test('chatbot management includes private and shared bots, preserves original after unshare, and scopes class sessions', async () => {
  const db = seedDatabase();

  const bots = await getTeacherClassChatbots(db, 'teacherA', CLASS_A);
  assert.equal(bots.chatbots.length, 2);
  assert.equal(bots.chatbots.find((b) => b.id === 'bot1')?.isSharedInClass, false);
  assert.equal(bots.chatbots.find((b) => b.id === 'bot2')?.isSharedInClass, true);
  assert.equal(bots.chatbots.find((b) => b.id === 'bot2')?.sessionCount, 1);
  const creator = await getTeacherStudentDetail(db, 'teacherA', CLASS_A, 'student2');
  assert.equal(creator.stats.sessionCount, 0);
  assert.equal(creator.chatbots[0].sessionCount, 1);

  const bot2Detail = await getTeacherChatbotDetail(db, 'teacherA', CLASS_A, 'bot2');
  assert.equal(bot2Detail.sessions.length, 1);
  assert.equal(bot2Detail.sessions[0].participantUid, 'student1');

  await unshareClassChatbotForTeacher(db, 'teacherA', CLASS_A, 'bot2');
  const afterUnshare = await getTeacherChatbotDetail(db, 'teacherA', CLASS_A, 'bot2');
  assert.equal(afterUnshare.chatbot.isSharedInClass, false);
  assert.equal(afterUnshare.chatbot.draft.characterName, '장미');
  assert.equal(afterUnshare.sessions.length, 1);

  const recordsList = await getTeacherClassRecords(db, 'teacherA', CLASS_A);
  assert.equal(recordsList.records.length, 2);
  assert.equal(recordsList.records.find((record) => record.id === 'rec2')?.chatbotExists, true);
});

test('class rename and student removal preserve personal data while revoking teacher access', async () => {
  const db = seedDatabase();

  const renamed = await renameClass(db, 'teacherA', CLASS_A, '4학년 1반 독서반');
  assert.equal(renamed.name, '4학년 1반 독서반');

  await removeStudentFromClass(db, 'teacherA', CLASS_A, 'student1');

  await assert.rejects(() => getTeacherStudentDetail(db, 'teacherA', CLASS_A, 'student1'), { status: 404 });
  await assert.rejects(() => getTeacherChatbotDetail(db, 'teacherA', CLASS_A, 'bot1'), { status: 404 });

  // 개인 계정/서재/원본 챗봇/대화 기록은 그대로 유지됨
  assert.equal((await db.collection('users').doc('student1').get()).exists, true);
  assert.equal((await db.collection('chatbots').doc('bot1').get()).exists, true);
  assert.equal((await db.collection('users').doc('student1').collection('libraryRecords').doc('rec1').get()).exists, true);
  assert.equal((await db.collection('users').doc('student1').collection('chatSessions').doc('sessA').get()).exists, true);
  assert.deepEqual((await db.collection('users').doc('student1').collection('libraryRecords').doc('rec2').get()).get('sharedClassIds'), []);
});

test('student chat persistence is idempotent per turnId and skips teacher test chats', async () => {
  const db = createFakeFirestore({
    'users/student1': { uid: 'student1', nickname: '민지', role: 'student' },
    'users/teacherA': { uid: 'teacherA', nickname: '김선생님', role: 'teacher' },
  });

  await recordStudentChatTurn(db, {
    participantUid: 'student1',
    sessionId: 'session-1',
    turnId: 'turn-1',
    chatbotId: 'bot-1',
    chatbotOwnerUid: 'student2',
    classId: CLASS_A,
    bookTitle: '어린 왕자',
    characterName: '여우',
    question: '길들인다는 게 뭐야?',
    reply: '서로에게 세상에 하나뿐인 존재가 되는 거야.',
  });

  // 동일 turnId 재시도 시 중복 저장되지 않아야 함
  await recordStudentChatTurn(db, {
    participantUid: 'student1',
    sessionId: 'session-1',
    turnId: 'turn-1',
    chatbotId: 'bot-1',
    chatbotOwnerUid: 'student2',
    classId: CLASS_A,
    bookTitle: '어린 왕자',
    characterName: '여우',
    question: '길들인다는 게 뭐야?',
    reply: '서로에게 세상에 하나뿐인 존재가 되는 거야.',
  });

  const sessionDoc = await db.collection('users').doc('student1').collection('chatSessions').doc('session-1').get();
  await assert.rejects(() => recordStudentChatTurn(db, {
    participantUid: 'student1', sessionId: 'session-1', turnId: 'turn-2', chatbotId: 'bot-1',
    chatbotOwnerUid: 'student2', classId: CLASS_B, bookTitle: '어린 왕자', characterName: '여우',
    question: '다른 학급에서 이어서 대화할 수 있나요?', reply: '새 세션이 필요해요.',
  }), { status: 409 });
  assert.equal(sessionDoc.get('turnCount'), 1);
  assert.equal((await sessionDoc.ref.collection('messages').get()).size, 2);

  // 교사 체험 모드에서는 recordChatTurn이 호출되지 않아야 함
  let recordedCalls = 0;
  let teacherPreviewCalls = 0;
  const handler = createTrialChatHandler({
    requireGenerationAccess: async () => {},
    authorize: async () => 'teacherA',
    getUserRole: async () => 'teacher',
    readSavedChatbot: async () => null,
    readTeacherPreviewChatbot: async () => {
      teacherPreviewCalls++;
      return {
        ownerId: 'student1',
        bookTitle: '어린 왕자',
        characterName: '여우',
        selectionReason: '이유',
        personality: '차분해요',
        speechStyle: '다정해요',
        situation: '밀밭',
        actionsAndThoughts: '기다림',
        textualEvidence: '근거',
      };
    },
    recordChatTurn: async () => {
      recordedCalls++;
    },
    reserveTurn: async () => {},
    isFlagged: async () => false,
    respond: async () => '교사 체험 응답이에요.',
  });

  const previewRes = await handler(
    new Request(`http://localhost/api/chat?classId=${CLASS_A}&chatbotId=bot1&mode=teacherPreview`, {
      method: 'POST',
      headers: { Authorization: 'Bearer token', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chatbotId: 'bot1',
        history: [],
        question: '안녕 여우야',
        sessionId: 'teacher-sess',
        turnId: 'teacher-turn',
      }),
    }),
  );
  assert.equal(previewRes.status, 200);
  assert.equal(teacherPreviewCalls, 1);
  assert.equal(recordedCalls, 0);
});
