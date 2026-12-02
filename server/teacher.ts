import { readCharacterProfile } from '../src/types/characterProfile.ts';
import { Timestamp, type DocumentSnapshot, type Firestore } from 'firebase-admin/firestore';
import { DEFAULT_AVATAR_ID, type AvatarId } from '../src/types/bookiverse.ts';
import type { CharacterChatbotDraft } from '../src/types/chatbot.ts';
import type {
  ChatSessionDetail,
  ChatSessionSummary,
  ClassStudentMember,
  DashboardPeriod,
  TeacherActivityItem,
  TeacherChatbotDetailData,
  TeacherChatbotListItem,
  TeacherClassChatbotsData,
  TeacherClassRecordListItem,
  TeacherClassRecordsData,
  TeacherClassSummary,
  TeacherDashboardData,
  TeacherStudentChatbotItem,
  TeacherStudentDetailData,
  TeacherStudentRecordItem,
  TeacherStudentRow,
} from '../src/types/teacher.ts';
import { chatSessionsRef, mapSessionMessages, mapSessionSummary, validChatEntityId } from './chatSessions.ts';
import { matchesOriginal, removeClassChatbot } from './classChatbots.ts';
import { CLASS_ID, ClassError, getRole, unavailableClass } from './classes.ts';
import { isRecordVisibleToClass, records as recordsRef, teacherRecordView } from './recordDocuments.ts';

const DAY_MS = 24 * 60 * 60 * 1000;
const RECENT_ACTIVITY_LIMIT = 25;

function parseAvatarId(value: unknown): AvatarId {
  return value === 'sprout' || value === 'book' || value === 'star' || value === 'owl'
    ? value
    : DEFAULT_AVATAR_ID;
}

function millisOf(value: unknown): number {
  return value instanceof Timestamp ? value.toMillis() : 0;
}

function validUid(value: unknown): string {
  if (typeof value !== 'string' || !/^[a-zA-Z0-9_-]{1,128}$/.test(value) || /^__.*__$/.test(value)) {
    throw new ClassError(404, '학생 정보를 찾지 못했어요.');
  }
  return value;
}

function validChatbotId(value: unknown): string {
  if (typeof value !== 'string' || !/^[a-zA-Z0-9_-]{1,128}$/.test(value) || /^__.*__$/.test(value)) {
    throw new ClassError(404, '챗봇을 찾지 못했어요.');
  }
  return value;
}

function parsePeriod(value: string | null): DashboardPeriod {
  if (value === '7d' || value === '30d') return value;
  return 'all';
}

function periodCutoff(period: DashboardPeriod): number {
  if (period === '7d') return Date.now() - 7 * DAY_MS;
  if (period === '30d') return Date.now() - 30 * DAY_MS;
  return 0;
}

function extractDraft(doc: DocumentSnapshot): CharacterChatbotDraft {
  return {
    bookTitle: (doc.get('bookTitle') as string) ?? '',
    characterName: (doc.get('characterName') as string) ?? '',
    selectionReason: (doc.get('selectionReason') as string) ?? '',
    personality: (doc.get('personality') as string) ?? '',
    speechStyle: (doc.get('speechStyle') as string) ?? '',
    situation: (doc.get('situation') as string) ?? '',
    actionsAndThoughts: (doc.get('actionsAndThoughts') as string) ?? '',
    textualEvidence: (doc.get('textualEvidence') as string) ?? '',
  };
}

async function requireTeacher(db: Firestore, uid: string) {
  if ((await getRole(db, uid)) !== 'teacher') {
    throw new ClassError(403, '교사 계정에서만 이용할 수 있는 화면이에요.');
  }
}

async function listOwnedTeacherClasses(db: Firestore, uid: string): Promise<TeacherClassSummary[]> {
  const owned = await db.collection('classes').where('teacherUid', '==', uid).get();
  return owned.docs
    .map((doc) => ({
      id: doc.id,
      name: (doc.get('name') as string) ?? '',
      code: (doc.get('code') as string) ?? '',
    }))
    .sort((a, b) => a.name.localeCompare(b.name, 'ko') || a.id.localeCompare(b.id));
}

async function resolveSelectedClass(
  db: Firestore,
  uid: string,
  requestedClassId: string | null,
): Promise<{ classes: TeacherClassSummary[]; selected: TeacherClassSummary | null }> {
  const classes = await listOwnedTeacherClasses(db, uid);
  if (requestedClassId === null) {
    return { classes, selected: classes[0] ?? null };
  }
  if (!CLASS_ID.test(requestedClassId)) {
    throw unavailableClass();
  }
  const matched = classes.find((item) => item.id === requestedClassId);
  if (!matched) {
    throw unavailableClass();
  }
  return { classes, selected: matched };
}

async function loadClassStudents(db: Firestore, classId: string): Promise<ClassStudentMember[]> {
  const rosterSnap = await db.collection('classes').doc(classId).collection('classMemberships').get();
  if (rosterSnap.empty) return [];

  const profileRefs = rosterSnap.docs.map((doc) => db.collection('users').doc(doc.id));
  const profiles = await db.getAll(...profileRefs);
  const joinedMap = new Map(rosterSnap.docs.map((doc) => [doc.id, millisOf(doc.get('joinedAt'))]));

  return profiles
    .filter((profile) => profile.exists && profile.get('role') === 'student')
    .map((profile) => {
      const nickname: unknown = profile.get('nickname');
      return {
        uid: profile.id,
        nickname: typeof nickname === 'string' && nickname.trim() ? nickname : '학생',
        avatarId: parseAvatarId(profile.get('avatarId')),
        joinedAt: joinedMap.get(profile.id) ?? 0,
      };
    })
    .sort((a, b) => a.nickname.localeCompare(b.nickname, 'ko') || a.uid.localeCompare(b.uid));
}

async function requireClassAndStudent(db: Firestore, teacherUid: string, classId: string | null, studentUidInput: string | null) {
  await requireTeacher(db, teacherUid);
  if (!classId || !CLASS_ID.test(classId)) throw unavailableClass();
  const studentUid = validUid(studentUidInput);

  const classRef = db.collection('classes').doc(classId);
  const memberRef = classRef.collection('classMemberships').doc(studentUid);
  const profileRef = db.collection('users').doc(studentUid);

  const [classDoc, memberDoc, profileDoc] = await db.getAll(classRef, memberRef, profileRef);
  if (!classDoc.exists || classDoc.get('teacherUid') !== teacherUid) {
    throw unavailableClass();
  }
  if (!memberDoc.exists || !profileDoc.exists || profileDoc.get('role') !== 'student') {
    throw new ClassError(404, '이 학급에 소속된 학생을 찾지 못했어요.');
  }

  const classInfo: TeacherClassSummary = {
    id: classDoc.id,
    name: (classDoc.get('name') as string) ?? '',
    code: (classDoc.get('code') as string) ?? '',
  };
  const nickname: unknown = profileDoc.get('nickname');
  const student: ClassStudentMember = {
    uid: studentUid,
    nickname: typeof nickname === 'string' && nickname.trim() ? nickname : '학생',
    avatarId: parseAvatarId(profileDoc.get('avatarId')),
    joinedAt: millisOf(memberDoc.get('joinedAt')),
  };

  return { classInfo, student };
}

function isSessionVisibleToClass(sessionDoc: DocumentSnapshot, classId: string, participantUid: string): boolean {
  if (sessionDoc.get('participantUid') !== participantUid) return false;
  const sessionClassId: unknown = sessionDoc.get('classId');
  return sessionClassId === classId
    || (sessionClassId == null && sessionDoc.get('chatbotOwnerUid') === participantUid);
}

async function loadNicknameMap(db: Firestore, uids: string[]): Promise<Map<string, string>> {
  const unique = [...new Set(uids.filter(Boolean))];
  const map = new Map<string, string>();
  for (let offset = 0; offset < unique.length; offset += 100) {
    const refs = unique.slice(offset, offset + 100).map((id) => db.collection('users').doc(id));
    for (const snap of await db.getAll(...refs)) {
      if (snap.exists) {
        const nick = snap.get('nickname');
        if (typeof nick === 'string' && nick.trim()) map.set(snap.id, nick);
      }
    }
  }
  return map;
}

async function fetchClassBundle(db: Firestore, classId: string) {
  const classRef = db.collection('classes').doc(classId);
  const [students, sharesSnap] = await Promise.all([
    loadClassStudents(db, classId),
    classRef.collection('classChatbotShares').get(),
  ]);

  const studentSet = new Set(students.map((item) => item.uid));
  const shareByChatbotId = new Map<string, DocumentSnapshot>();
  for (const share of sharesSnap.docs) {
    if (studentSet.has((share.get('ownerUid') as string) ?? '')) {
      shareByChatbotId.set(share.id, share);
    }
  }

  const perStudent = await Promise.all(
    students.map(async (student) => {
      const [recordsSnap, booksSnap, chatbotsSnap, sessionsSnap] = await Promise.all([
        recordsRef(db, student.uid).get(),
        db.collection('users').doc(student.uid).collection('libraryBooks').get(),
        db.collection('chatbots').where('ownerId', '==', student.uid).get(),
        chatSessionsRef(db, student.uid).get(),
      ]);

      const visibleSessions = sessionsSnap.docs.filter((doc) => isSessionVisibleToClass(doc, classId, student.uid));
      return {
        student,
        records: recordsSnap.docs.filter((doc) => isRecordVisibleToClass(doc, classId)),
        books: booksSnap.docs,
        chatbots: chatbotsSnap.docs,
        sessions: visibleSessions,
      };
    }),
  );

  return { students, shareByChatbotId, perStudent };
}

export async function getTeacherDashboard(
  db: Firestore,
  teacherUid: string,
  requestedClassId: string | null,
  rawPeriod: string | null,
): Promise<TeacherDashboardData> {
  await requireTeacher(db, teacherUid);
  const period = parsePeriod(rawPeriod);
  const cutoff = periodCutoff(period);
  const { classes, selected } = await resolveSelectedClass(db, teacherUid, requestedClassId);

  if (!selected) {
    return {
      classes,
      selectedClass: null,
      period,
      cumulativeSummary: { studentCount: 0, recordCount: 0, chatbotCount: 0, sessionCount: 0 },
      periodSummary: { recordCount: 0, chatbotCount: 0, sessionCount: 0 },
      recentActivities: [],
      students: [],
    };
  }

  const { shareByChatbotId, perStudent } = await fetchClassBundle(db, selected.id);
  let totalRecords = 0;
  let totalChatbots = 0;
  let totalSessions = 0;
  let periodRecords = 0;
  let periodChatbots = 0;
  let periodSessions = 0;

  const activities: TeacherActivityItem[] = [];
  const studentRows: TeacherStudentRow[] = [];

  for (const bundle of perStudent) {
    const { student, records, books, chatbots, sessions } = bundle;
    const bookTitles = new Map(books.map((book) => [book.id, (book.get('title') as string) ?? '']));

    totalRecords += records.length;
    totalChatbots += chatbots.length;
    totalSessions += sessions.length;

    let studentPeriodRecords = 0;
    let studentPeriodChatbots = 0;
    let studentPeriodSessions = 0;
    let lastActivityAt: number | null = null;

    const trackLatest = (ts: number) => {
      if (ts > 0 && (lastActivityAt === null || ts > lastActivityAt)) {
        lastActivityAt = ts;
      }
    };

    for (const rec of records) {
      const createdAt = millisOf(rec.get('createdAt'));
      const updatedAt = millisOf(rec.get('updatedAt')) || createdAt;
      const occurredAt = updatedAt || createdAt;
      trackLatest(occurredAt);
      if (createdAt >= cutoff) {
        periodRecords++;
        studentPeriodRecords++;
      }
      const kind = rec.get('kind') === 'reflection' ? 'reflection_record' : 'reading_record';
      const bookId = (rec.get('bookId') as string) ?? '';
      activities.push({
        id: `rec_${student.uid}_${rec.id}`,
        type: kind,
        studentUid: student.uid,
        studentNickname: student.nickname,
        bookTitle: bookTitles.get(bookId) || '등록된 책',
        characterName: (rec.get('characterName') as string | undefined) || undefined,
        chatbotId: (rec.get('chatbotId') as string | undefined) || undefined,
        occurredAt,
      });
    }

    for (const bot of chatbots) {
      const createdAt = millisOf(bot.get('createdAt'));
      trackLatest(createdAt);
      if (createdAt >= cutoff) {
        periodChatbots++;
        studentPeriodChatbots++;
      }
      const bookTitle = (bot.get('bookTitle') as string) ?? '';
      const characterName = (bot.get('characterName') as string) ?? '';
      activities.push({
        id: `bot_${bot.id}`,
        type: 'chatbot_create',
        studentUid: student.uid,
        studentNickname: student.nickname,
        bookTitle,
        characterName,
        chatbotId: bot.id,
        occurredAt: createdAt,
      });

      const shareDoc = shareByChatbotId.get(bot.id);
      if (shareDoc && matchesOriginal(shareDoc, bot)) {
        const sharedAt = millisOf(shareDoc.get('sharedAt'));
        trackLatest(sharedAt);
        activities.push({
          id: `share_${bot.id}`,
          type: 'chatbot_share',
          studentUid: student.uid,
          studentNickname: student.nickname,
          bookTitle,
          characterName,
          chatbotId: bot.id,
          occurredAt: sharedAt,
        });
      }
    }

    for (const session of sessions) {
      const lastMessageAt = millisOf(session.get('lastMessageAt'))
        || millisOf(session.get('updatedAt')) || millisOf(session.get('createdAt'));
      trackLatest(lastMessageAt);
      if (lastMessageAt >= cutoff) {
        periodSessions++;
        studentPeriodSessions++;
      }
      activities.push({
        id: `chat_${student.uid}_${session.id}`,
        type: 'chat_session',
        studentUid: student.uid,
        studentNickname: student.nickname,
        bookTitle: (session.get('bookTitle') as string) ?? '',
        characterName: (session.get('characterName') as string) ?? '',
        chatbotId: (session.get('chatbotId') as string) ?? undefined,
        sessionId: session.id,
        occurredAt: lastMessageAt,
      });
    }

    studentRows.push({
      uid: student.uid,
      nickname: student.nickname,
      avatarId: student.avatarId,
      joinedAt: student.joinedAt,
      recordCount: period === 'all' ? records.length : studentPeriodRecords,
      chatbotCount: period === 'all' ? chatbots.length : studentPeriodChatbots,
      sessionCount: period === 'all' ? sessions.length : studentPeriodSessions,
      lastActivityAt,
    });
  }

  activities.sort((a, b) => b.occurredAt - a.occurredAt || a.id.localeCompare(b.id));

  return {
    classes,
    selectedClass: selected,
    period,
    cumulativeSummary: {
      studentCount: perStudent.length,
      recordCount: totalRecords,
      chatbotCount: totalChatbots,
      sessionCount: totalSessions,
    },
    periodSummary: {
      recordCount: period === 'all' ? totalRecords : periodRecords,
      chatbotCount: period === 'all' ? totalChatbots : periodChatbots,
      sessionCount: period === 'all' ? totalSessions : periodSessions,
    },
    recentActivities: activities.slice(0, RECENT_ACTIVITY_LIMIT),
    students: studentRows,
  };
}

export async function getTeacherStudentDetail(
  db: Firestore,
  teacherUid: string,
  classId: string | null,
  studentUidInput: string | null,
): Promise<TeacherStudentDetailData> {
  const { classInfo, student } = await requireClassAndStudent(db, teacherUid, classId, studentUidInput);
  const studentUid = student.uid;

  const [recordsSnap, booksSnap, chatbotsSnap, sessionsSnap, classSharesSnap] = await Promise.all([
    recordsRef(db, studentUid).get(),
    db.collection('users').doc(studentUid).collection('libraryBooks').get(),
    db.collection('chatbots').where('ownerId', '==', studentUid).get(),
    chatSessionsRef(db, studentUid).get(),
    db.collection('classes').doc(classInfo.id).collection('classChatbotShares').where('ownerUid', '==', studentUid).get(),
  ]);

  const booksById = new Map(booksSnap.docs.map((book) => [book.id, book]));
  const visibleSessions = sessionsSnap.docs.filter((doc) => isSessionVisibleToClass(doc, classInfo.id, student.uid));
  const shareByChatbotId = new Map(classSharesSnap.docs.map((share) => [share.id, share]));

  const classmates = await loadClassStudents(db, classInfo.id);
  const classMemberIds = new Set(classmates.map((member) => member.uid));
  const sessionCountByChatbot = new Map<string, number>();
  if (!chatbotsSnap.empty) {
    const classmateSessions = await Promise.all(classmates
      .filter((member) => member.uid !== studentUid)
      .map(async (member) => {
        const snapshot = await chatSessionsRef(db, member.uid).where('chatbotOwnerUid', '==', studentUid).get();
        return snapshot.docs.filter((doc) => isSessionVisibleToClass(doc, classInfo.id, member.uid));
      }));
    for (const session of [...visibleSessions, ...classmateSessions.flat()]) {
      const botId = session.get('chatbotId') as string;
      sessionCountByChatbot.set(botId, (sessionCountByChatbot.get(botId) ?? 0) + 1);
    }
  }

  // 관련 챗봇 존재 여부 확인 (해석 탐색 기록 및 대화 세션)
  const referencedChatbotIds = [
    ...new Set([
      ...recordsSnap.docs.map((doc) => doc.get('chatbotId') as string | undefined).filter((v): v is string => Boolean(v)),
      ...visibleSessions.map((doc) => doc.get('chatbotId') as string | undefined).filter((v): v is string => Boolean(v)),
    ]),
  ];
  const existingChatbotIds = new Set<string>(chatbotsSnap.docs.map((doc) => doc.id));
  const classChatbotIds = new Set(existingChatbotIds);
  const missingChecks = referencedChatbotIds.filter((id) => !existingChatbotIds.has(id));
  if (missingChecks.length) {
    for (let offset = 0; offset < missingChecks.length; offset += 100) {
      const refs = missingChecks.slice(offset, offset + 100).map((id) => db.collection('chatbots').doc(id));
      for (const snap of await db.getAll(...refs)) {
        if (!snap.exists) continue;
        existingChatbotIds.add(snap.id);
        if (classMemberIds.has(snap.get('ownerId'))) classChatbotIds.add(snap.id);
      }
    }
  }

  const records: TeacherStudentRecordItem[] = recordsSnap.docs
    .filter((doc) => isRecordVisibleToClass(doc, classInfo.id))
    .map((doc) => {
      const own = teacherRecordView(doc, classInfo.id);
      const book = booksById.get(own.bookId);
      return {
        ...own,
        bookTitle: (book?.get('title') as string | undefined) ?? '등록된 책',
        bookAuthor: (book?.get('author') as string | undefined) ?? '',
        bookIsbn: (book?.get('isbn') as string | undefined) || undefined,
        chatbotExists: own.chatbotId ? classChatbotIds.has(own.chatbotId) : undefined,
      };
    })
    .sort((a, b) => b.createdAt - a.createdAt || a.id.localeCompare(b.id));

  // 학생이 만든 각 챗봇이 현재 몇 개 학급에 공유 중인지 교사 소관 외 학급 ID 노출 없이 개수만 확인
  const shareCountByChatbot = new Map<string, number>();
  const originals = new Map(chatbotsSnap.docs.map((bot) => [bot.id, bot]));
  const studentMemberships = await db.collectionGroup('classMemberships').where('studentUid', '==', studentUid).get();
  await Promise.all(
    studentMemberships.docs.map(async (membership) => {
      const joinedClassId = membership.get('classId') as string;
      const links = await db
        .collection('classes')
        .doc(joinedClassId)
        .collection('classChatbotShares')
        .where('ownerUid', '==', studentUid)
        .get();
      for (const link of links.docs) {
        const original = originals.get(link.id);
        if (!original || !matchesOriginal(link, original)) continue;
        shareCountByChatbot.set(link.id, (shareCountByChatbot.get(link.id) ?? 0) + 1);
      }
    }),
  );

  const chatbots: TeacherStudentChatbotItem[] = chatbotsSnap.docs
    .map((doc) => {
      const draft = extractDraft(doc);
      const shareDoc = shareByChatbotId.get(doc.id);
      const isSharedInClass = Boolean(shareDoc && matchesOriginal(shareDoc, doc));
      const createdAt = millisOf(doc.get('createdAt'));
      const updatedAt = millisOf(doc.get('updatedAt')) || createdAt;
      return {
        id: doc.id,
        bookTitle: draft.bookTitle,
        characterName: draft.characterName,
        ...readCharacterProfile({ avatarEmoji: doc.get('avatarEmoji') }),
        libraryBookId: (doc.get('libraryBookId') as string | undefined) || undefined,
        draft,
        createdAt,
        updatedAt,
        isSharedInClass,
        sharedClassCount: shareCountByChatbot.get(doc.id) ?? 0,
        sessionCount: sessionCountByChatbot.get(doc.id) ?? 0,
      };
    })
    .sort((a, b) => b.updatedAt - a.updatedAt || a.id.localeCompare(b.id));

  const ownerUids = visibleSessions.map((doc) => (doc.get('chatbotOwnerUid') as string) ?? '').filter(Boolean);
  const nicknames = await loadNicknameMap(db, [studentUid, ...ownerUids]);

  const chatSessions: ChatSessionSummary[] = visibleSessions
    .map((doc) => mapSessionSummary(doc, nicknames, existingChatbotIds))
    .sort((a, b) => b.lastMessageAt - a.lastMessageAt || a.id.localeCompare(b.id));

  const timeline: TeacherActivityItem[] = [];
  for (const rec of records) {
    timeline.push({
      id: `rec_${rec.id}`,
      type: rec.kind === 'reflection' ? 'reflection_record' : 'reading_record',
      studentUid,
      studentNickname: student.nickname,
      bookTitle: rec.bookTitle,
      characterName: rec.characterName,
      chatbotId: rec.chatbotId,
      occurredAt: rec.updatedAt || rec.createdAt,
    });
  }
  for (const bot of chatbots) {
    timeline.push({
      id: `bot_${bot.id}`,
      type: 'chatbot_create',
      studentUid,
      studentNickname: student.nickname,
      bookTitle: bot.bookTitle,
      characterName: bot.characterName,
      chatbotId: bot.id,
      occurredAt: bot.createdAt,
    });
    const shareDoc = shareByChatbotId.get(bot.id);
    if (bot.isSharedInClass && shareDoc) {
      timeline.push({
        id: `share_${bot.id}`,
        type: 'chatbot_share',
        studentUid,
        studentNickname: student.nickname,
        bookTitle: bot.bookTitle,
        characterName: bot.characterName,
        chatbotId: bot.id,
        occurredAt: millisOf(shareDoc.get('sharedAt')),
      });
    }
  }
  for (const session of chatSessions) {
    timeline.push({
      id: `chat_${session.id}`,
      type: 'chat_session',
      studentUid,
      studentNickname: student.nickname,
      bookTitle: session.bookTitle,
      characterName: session.characterName,
      chatbotId: session.chatbotId,
      sessionId: session.id,
      occurredAt: session.lastMessageAt,
    });
  }
  timeline.sort((a, b) => b.occurredAt - a.occurredAt || a.id.localeCompare(b.id));

  return {
    classInfo,
    student,
    stats: {
      recordCount: records.length,
      chatbotCount: chatbots.length,
      sessionCount: chatSessions.length,
    },
    records,
    chatbots,
    chatSessions,
    timeline,
  };
}

export async function getTeacherStudentChatSession(
  db: Firestore,
  teacherUid: string,
  classId: string | null,
  studentUidInput: string | null,
  sessionIdInput: string | null,
): Promise<ChatSessionDetail> {
  const { classInfo, student } = await requireClassAndStudent(db, teacherUid, classId, studentUidInput);
  const sessionId = validChatEntityId(sessionIdInput, '대화 세션');
  const sessionRef = chatSessionsRef(db, student.uid).doc(sessionId);

  const [sessionSnap, messagesSnap] = await Promise.all([
    sessionRef.get(),
    sessionRef.collection('messages').get(),
  ]);

  if (
    !sessionSnap.exists ||
    !isSessionVisibleToClass(sessionSnap, classInfo.id, student.uid)
  ) {
    throw new ClassError(404, '이 학급에서 열람할 수 있는 대화 기록을 찾지 못했어요.');
  }

  const ownerUid = (sessionSnap.get('chatbotOwnerUid') as string) ?? '';
  const chatbotId = (sessionSnap.get('chatbotId') as string) ?? '';
  const [nicknames, botSnap] = await Promise.all([
    loadNicknameMap(db, [student.uid, ownerUid]),
    chatbotId ? db.collection('chatbots').doc(chatbotId).get() : Promise.resolve(null),
  ]);

  const existing = new Set<string>();
  if (botSnap?.exists) existing.add(botSnap.id);

  return {
    session: mapSessionSummary(sessionSnap, nicknames, existing),
    messages: mapSessionMessages(messagesSnap.docs),
  };
}

export async function getTeacherClassChatbots(
  db: Firestore,
  teacherUid: string,
  requestedClassId: string | null,
): Promise<TeacherClassChatbotsData> {
  await requireTeacher(db, teacherUid);
  const { classes, selected } = await resolveSelectedClass(db, teacherUid, requestedClassId);
  if (!selected) {
    return { classes, selectedClass: null, chatbots: [] };
  }

  const { shareByChatbotId, perStudent } = await fetchClassBundle(db, selected.id);
  const sessionCountByChatbot = new Map<string, number>();

  for (const bundle of perStudent) {
    for (const session of bundle.sessions) {
      const botId = (session.get('chatbotId') as string) ?? '';
      sessionCountByChatbot.set(botId, (sessionCountByChatbot.get(botId) ?? 0) + 1);
    }
  }

  const chatbots: TeacherChatbotListItem[] = [];
  for (const bundle of perStudent) {
    const { student, chatbots: docs } = bundle;
    for (const doc of docs) {
      const shareDoc = shareByChatbotId.get(doc.id);
      const createdAt = millisOf(doc.get('createdAt'));
      const updatedAt = millisOf(doc.get('updatedAt')) || createdAt;
      chatbots.push({
        id: doc.id,
        ...readCharacterProfile({ avatarEmoji: doc.get('avatarEmoji') }),
        characterName: (doc.get('characterName') as string) ?? '',
        bookTitle: (doc.get('bookTitle') as string) ?? '',
        ownerUid: student.uid,
        ownerNickname: student.nickname,
        createdAt,
        updatedAt,
        isSharedInClass: Boolean(shareDoc && matchesOriginal(shareDoc, doc)),
        sessionCount: sessionCountByChatbot.get(doc.id) ?? 0,
        personality: (doc.get('personality') as string) ?? '',
      });
    }
  }

  chatbots.sort((a, b) => b.createdAt - a.createdAt || a.id.localeCompare(b.id));
  return { classes, selectedClass: selected, chatbots };
}

export async function getTeacherChatbotDetail(
  db: Firestore,
  teacherUid: string,
  classId: string | null,
  chatbotIdInput: string | null,
): Promise<TeacherChatbotDetailData> {
  await requireTeacher(db, teacherUid);
  if (!classId || !CLASS_ID.test(classId)) throw unavailableClass();
  const chatbotId = validChatbotId(chatbotIdInput);

  const classRef = db.collection('classes').doc(classId);
  const chatbotRef = db.collection('chatbots').doc(chatbotId);

  const [classDoc, chatbotDoc, shareDoc] = await Promise.all([
    classRef.get(),
    chatbotRef.get(),
    classRef.collection('classChatbotShares').doc(chatbotId).get(),
  ]);

  if (!classDoc.exists || classDoc.get('teacherUid') !== teacherUid) {
    throw unavailableClass();
  }
  if (!chatbotDoc.exists) {
    throw new ClassError(404, '챗봇을 찾지 못했어요.');
  }

  const ownerUid = (chatbotDoc.get('ownerId') as string) ?? '';
  const [ownerMemberDoc, ownerProfileDoc] = await db.getAll(
    classRef.collection('classMemberships').doc(ownerUid),
    db.collection('users').doc(ownerUid),
  );

  if (!ownerMemberDoc.exists || !ownerProfileDoc.exists || ownerProfileDoc.get('role') !== 'student') {
    throw new ClassError(404, '이 학급 학생이 제작한 챗봇만 열람할 수 있어요.');
  }

  const classInfo: TeacherClassSummary = {
    id: classDoc.id,
    name: (classDoc.get('name') as string) ?? '',
    code: (classDoc.get('code') as string) ?? '',
  };

  const libraryBookId = (chatbotDoc.get('libraryBookId') as string | undefined) || undefined;
  const [students, ownerRecordsSnap, ownerBooksSnap] = await Promise.all([
    loadClassStudents(db, classInfo.id),
    recordsRef(db, ownerUid).get(),
    db.collection('users').doc(ownerUid).collection('libraryBooks').get(),
  ]);

  const booksById = new Map(ownerBooksSnap.docs.map((book) => [book.id, book]));
  const relatedRecords: TeacherStudentRecordItem[] = ownerRecordsSnap.docs
    .filter((doc) => {
      if (!isRecordVisibleToClass(doc, classInfo.id)) return false;
      const recBookId = doc.get('bookId') as string | undefined;
      const recChatbotId = doc.get('chatbotId') as string | undefined;
      return (libraryBookId && recBookId === libraryBookId) || recChatbotId === chatbotId;
    })
    .map((doc) => {
      const own = teacherRecordView(doc, classInfo.id);
      const book = booksById.get(own.bookId);
      return {
        ...own,
        bookTitle: (book?.get('title') as string | undefined) ?? (chatbotDoc.get('bookTitle') as string) ?? '',
        bookAuthor: (book?.get('author') as string | undefined) ?? '',
        bookIsbn: (book?.get('isbn') as string | undefined) || undefined,
        chatbotExists: true,
      };
    })
    .sort((a, b) => b.createdAt - a.createdAt || a.id.localeCompare(b.id));

  // 담당 학급 소속 학생들의 대화 세션만 조회
  const nicknameMap = new Map(students.map((item) => [item.uid, item.nickname]));
  const existingBots = new Set([chatbotId]);
  const sessionLists = await Promise.all(
    students.map(async (student) => {
      const snap = await chatSessionsRef(db, student.uid).where('chatbotId', '==', chatbotId).get();
      return snap.docs
        .filter((doc) => isSessionVisibleToClass(doc, classInfo.id, student.uid))
        .map((doc) => mapSessionSummary(doc, nicknameMap, existingBots));
    }),
  );
  const sessions = sessionLists
    .flat()
    .sort((a, b) => b.lastMessageAt - a.lastMessageAt || a.id.localeCompare(b.id));

  const ownerNick = ownerProfileDoc.get('nickname');
  const createdAt = millisOf(chatbotDoc.get('createdAt'));
  const updatedAt = millisOf(chatbotDoc.get('updatedAt')) || createdAt;
  const draft = extractDraft(chatbotDoc);

  return {
    classInfo,
    chatbot: {
      id: chatbotDoc.id,
      ownerUid,
      ownerNickname: typeof ownerNick === 'string' && ownerNick.trim() ? ownerNick : '학생',
      bookTitle: draft.bookTitle,
      ...readCharacterProfile({ avatarEmoji: chatbotDoc.get('avatarEmoji') }),
      characterName: draft.characterName,
      libraryBookId,
      draft,
      createdAt,
      updatedAt,
      isSharedInClass: matchesOriginal(shareDoc, chatbotDoc),
    },
    relatedBookId: libraryBookId,
    relatedRecords,
    sessions,
  };
}

export async function getTeacherClassRecords(
  db: Firestore,
  teacherUid: string,
  requestedClassId: string | null,
): Promise<TeacherClassRecordsData> {
  await requireTeacher(db, teacherUid);
  const { classes, selected } = await resolveSelectedClass(db, teacherUid, requestedClassId);
  if (!selected) {
    return { classes, selectedClass: null, records: [] };
  }

  const { perStudent } = await fetchClassBundle(db, selected.id);
  const allRecords: TeacherClassRecordListItem[] = [];
  const classChatbotIds = new Set(perStudent.flatMap(({ chatbots }) => chatbots.map((bot) => bot.id)));

  for (const bundle of perStudent) {
    const { student, records, books } = bundle;
    const booksById = new Map(books.map((book) => [book.id, book]));

    for (const doc of records) {
      const own = teacherRecordView(doc, selected.id);
      const book = booksById.get(own.bookId);
      allRecords.push({
        ...own,
        studentUid: student.uid,
        studentNickname: student.nickname,
        bookTitle: (book?.get('title') as string | undefined) ?? '등록된 책',
        bookAuthor: (book?.get('author') as string | undefined) ?? '',
        bookIsbn: (book?.get('isbn') as string | undefined) || undefined,
        chatbotExists: own.chatbotId ? classChatbotIds.has(own.chatbotId) : undefined,
      });
    }
  }

  allRecords.sort((a, b) => b.createdAt - a.createdAt || a.id.localeCompare(b.id));
  return { classes, selectedClass: selected, records: allRecords };
}

export async function unshareClassChatbotForTeacher(
  db: Firestore,
  teacherUid: string,
  classId: unknown,
  chatbotId: unknown,
) {
  await removeClassChatbot(db, teacherUid, classId, chatbotId);
}

/**
 * 교사가 담당 학급 학생이 제작한 챗봇(공유/비공개 모두)을 교사 체험 모드로 테스트할 때 사용합니다.
 * - 교사 본인이 해당 학급의 teacherUid인지 검증합니다.
 * - 챗봇 제작자가 현재 해당 학급의 소속 학생인지 검증합니다.
 */
export async function readStudentChatbotForTeacherPreview(
  db: Firestore,
  teacherUid: string,
  classId: string,
  chatbotId: string,
): Promise<Record<string, unknown>> {
  await requireTeacher(db, teacherUid);
  if (!CLASS_ID.test(classId)) throw unavailableClass();
  const validBotId = validChatbotId(chatbotId);

  const classRef = db.collection('classes').doc(classId);
  const chatbotRef = db.collection('chatbots').doc(validBotId);
  const [classDoc, chatbotDoc] = await db.getAll(classRef, chatbotRef);

  if (!classDoc.exists || classDoc.get('teacherUid') !== teacherUid) {
    throw unavailableClass();
  }
  if (!chatbotDoc.exists) {
    throw new ClassError(404, '챗봇을 찾을 수 없어요.');
  }

  const ownerUid = (chatbotDoc.get('ownerId') as string) ?? '';
  const [memberDoc, ownerProfile] = await db.getAll(
    classRef.collection('classMemberships').doc(ownerUid),
    db.collection('users').doc(ownerUid),
  );
  if (!memberDoc.exists || !ownerProfile.exists || ownerProfile.get('role') !== 'student') {
    throw new ClassError(404, '이 학급 학생이 제작한 챗봇이 아니에요.');
  }

  return chatbotDoc.data()!;
}

