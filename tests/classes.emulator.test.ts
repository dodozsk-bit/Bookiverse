import { AI_CLASS_REQUIRED, AI_CLASS_REQUIRED_MESSAGE } from '../src/types/aiAccess.ts';
import { DEFAULT_OPENING_MESSAGE } from '../src/types/characterProfile.ts';
import type { ChatSessionDetail, ChatSessionSummary } from '../src/types/teacher.ts';
import type { OwnReadingRecord, ReadingRecord } from '../src/types/records.ts';
import libraryApi from '../api/library.ts';
import { reserveBookCovers, reserveBookSearch, searchBooks } from '../server/bookSearch.ts';
import type { ClassBook, ClassBookDetail, PersonalBook, PersonalBookDetail } from '../src/types/library.ts';
import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { test } from 'node:test';
import { deleteApp, initializeApp } from 'firebase/app';
import { connectAuthEmulator, getAuth, signInWithEmailAndPassword, signOut } from 'firebase/auth';
import { connectFirestoreEmulator, deleteDoc, doc, getDocFromServer, getFirestore, serverTimestamp, setDoc, terminate, updateDoc } from 'firebase/firestore';
import { getFirestore as getAdminFirestore } from 'firebase-admin/firestore';
import chatApi from '../api/chat.ts';
import { createTrialChatHandler } from '../server/trialChat.ts';
import { trialChatServices } from '../server/trialChatServices.ts';
import classesApi from '../api/classes.ts';
import teacherApi from '../api/teacher.ts';
import { firebaseApp } from '../server/firebaseAdmin.ts';

interface ClassSummary {
  id: string;
  name: string;
}

interface TeacherClassDetails extends ClassSummary {
  code: string;
  students: string[];
}

test('class API enforces roles, privacy, atomic membership and join limits', async (context) => {
  const authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST;
  const firestoreHost = process.env.FIRESTORE_EMULATOR_HOST;
  assert.ok(authHost && firestoreHost, 'Run this test with both Firebase emulators.');
  const projectId = 'demo-bookiverse-classes';
  assert.equal(process.env.GCLOUD_PROJECT, projectId, 'Use the isolated demo project.');
  const { privateKey } = generateKeyPairSync('rsa', {
    modulusLength: 2048,
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    publicKeyEncoding: { type: 'spki', format: 'pem' },
  });
  process.env.FIREBASE_ADMIN_SERVICE_ACCOUNT_JSON = JSON.stringify({
    projectId, clientEmail: `test@${projectId}.iam.gserviceaccount.com`, privateKey,
  });

  const db = getAdminFirestore(firebaseApp());
  const suffix = Date.now();
  const password = 'test-password';
  async function account(nickname: string, role: 'teacher' | 'student') {
    const email = `${nickname}-${suffix}@example.test`;
    const response = await fetch(`http://${authHost}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, returnSecureToken: true }),
    });
    const result = await response.json() as { localId: string; idToken: string };
    assert.equal(response.status, 200, JSON.stringify(result));
    await db.collection('users').doc(result.localId).set({ uid: result.localId, nickname, role });
    return { uid: result.localId, token: result.idToken, email };
  }

  function call(token?: string, body?: object, id?: string, query: Record<string, string> = {}) {
    const params = new URLSearchParams(query);
    if (id) params.set('id', id);
    return classesApi.fetch(new Request(`http://localhost/api/classes?${params}`, {
      method: body ? 'POST' : 'GET',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: body ? JSON.stringify(body) : undefined,
    }));
  }

  const [teacher, otherTeacher, student, otherStudent] = await Promise.all([
    account('teacher', 'teacher'), account('other-teacher', 'teacher'),
    account('student', 'student'), account('other-student', 'student'),
  ]);
  assert.equal((await call()).status, 401);
  assert.equal((await call('invalid-token')).status, 401);
  assert.equal((await call(student.token, { action: 'create', name: '4학년' })).status, 403);

  async function create(name: string) {
    const response = await call(teacher.token, { action: 'create', name });
    assert.equal(response.status, 201);
    const { id } = await response.json() as { id: string };
    const detail = await call(teacher.token, undefined, id);
    assert.equal(detail.status, 200);
    return await detail.json() as TeacherClassDetails;
  }
  const [first, second] = await Promise.all([create('4학년 1반'), create('4학년 2반')]);
  assert.match(first.code, /^[A-HJ-NP-Z2-9]{6}$/);
  assert.notEqual(first.code, second.code);
  assert.equal((await call(otherTeacher.token, undefined, first.id)).status, 404);
  assert.equal((await call(student.token, undefined, first.id)).status, 404);
  assert.deepEqual(await (await call(otherTeacher.token)).json(), []);
  assert.equal((await call(teacher.token, { action: 'join', code: first.code })).status, 403);
  const wrong = await call(student.token, { action: 'join', code: '000000' });
  assert.equal(wrong.status, 404);
  assert.match((await wrong.json() as { error: string }).error, /선생님께 받은 코드/);

  const joins = await Promise.all(Array.from({ length: 2 }, async () => {
    const response = await call(student.token, {
      action: 'join', code: `  ${first.code.toLowerCase()}  `, studentUid: otherStudent.uid,
    });
    assert.equal(response.status, 200);
    return await response.json() as { alreadyJoined: boolean };
  }));
  assert.deepEqual(joins.map((result) => result.alreadyJoined).sort(), [false, true]);
  assert.equal((await call(student.token, { action: 'join', code: second.code })).status, 200);
  assert.equal((await call(student.token, { action: 'join', code: '000000' })).status, 404);
  assert.equal((await call(student.token, { action: 'join', code: first.code })).status, 429);
  assert.deepEqual(await (await call(student.token, undefined, first.id)).json(), { id: first.id, name: first.name });
  const joined = await (await call(student.token)).json() as ClassSummary[];
  assert.deepEqual(joined.sort((a, b) => a.id.localeCompare(b.id)),
    [first, second].map(({ id, name }) => ({ id, name })).sort((a, b) => a.id.localeCompare(b.id)));
  assert.deepEqual(await (await call(otherStudent.token)).json(), []);
  assert.equal((await call(otherStudent.token, undefined, first.id)).status, 404);
  const roster = await (await call(teacher.token, undefined, first.id)).json() as TeacherClassDetails;
  assert.deepEqual(roster.students, ['student']);
  assert.equal((await db.collection('classes').doc(first.id).collection('classMemberships').get()).size, 1);

  await context.test('teacher API requires an authenticated class owner and current student membership', async () => {
    const detailUrl = new URL('http://localhost/api/teacher');
    detailUrl.search = new URLSearchParams({ action: 'studentDetail', classId: first.id, studentUid: student.uid }).toString();
    const detail = (token?: string) => teacherApi.fetch(new Request(detailUrl, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    }));
    assert.equal((await detail()).status, 401);
    assert.equal((await detail(student.token)).status, 403);
    assert.equal((await detail(otherTeacher.token)).status, 404);
    assert.equal((await detail(teacher.token)).status, 200);
    detailUrl.searchParams.set('studentUid', otherStudent.uid);
    assert.equal((await detail(teacher.token)).status, 404);

    const unshare = (token: string) => teacherApi.fetch(new Request('http://localhost/api/teacher', {
      method: 'POST', headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({ action: 'unshareChatbot', classId: first.id, chatbotId: 'unknown' }),
    }));
    assert.equal((await unshare(student.token)).status, 404);
    assert.equal((await unshare(otherTeacher.token)).status, 404);
  });

  const app = initializeApp({ projectId, apiKey: 'demo' }, 'class-rules-test');
  const auth = getAuth(app);
  connectAuthEmulator(auth, `http://${authHost}`);
  const client = getFirestore(app);
  const address = new URL(`http://${firestoreHost}`);
  connectFirestoreEmulator(client, address.hostname, Number(address.port));
  context.after(async () => {
    await terminate(client);
    await deleteApp(app);
  });
  await signInWithEmailAndPassword(auth, student.email, password);
  await context.test('student can edit their profile without gaining the teacher role', async () => {
    const accountRef = db.collection('users').doc(student.uid);
    const now = new Date();
    await accountRef.set({
      uid: student.uid, nickname: 'student', avatarId: 'book', role: 'student',
      createdAt: now, updatedAt: now, lastLoginAt: now,
    });
    const ownProfile = doc(client, 'users', student.uid);
    await updateDoc(ownProfile, { avatarId: 'owl', updatedAt: serverTimestamp() });
    await assert.rejects(updateDoc(ownProfile, { role: 'teacher', updatedAt: serverTimestamp() }), { code: 'permission-denied' });
    await assert.rejects(getDocFromServer(doc(client, 'users', otherStudent.uid)), { code: 'permission-denied' });
    assert.equal((await getDocFromServer(ownProfile)).get('role'), 'student');
  });
  const membershipPath = `classes/${first.id}/classMemberships`;
  for (const path of [`classes/${first.id}`, `_classCodes/${first.code}`, `${membershipPath}/${student.uid}`, `_classJoinLimits/${student.uid}`]) {
    await assert.rejects(getDocFromServer(doc(client, path)), { code: 'permission-denied' });
  }
  await assert.rejects(setDoc(doc(client, `${membershipPath}/${otherStudent.uid}`), {
    studentUid: otherStudent.uid, classId: first.id,
  }), { code: 'permission-denied' });

  await context.test('classroom sharing, interpretation and AI access enforce separate permissions', async () => {
    const original = doc(client, 'chatbots', 'shared-original');
    const draft = {
      bookTitle: '어린 왕자', characterName: '여우', selectionReason: '친구가 되는 장면이 좋아요.',
      personality: '차분해요.\n친구를 기다려요.', speechStyle: '천천히 이야기해요.',
      situation: '밀밭에서 만났어요.', actionsAndThoughts: '헤어지는 일이 슬펐어요.', textualEvidence: '밀밭을 이야기해요.',
    };
    const save = () => setDoc(original, {
      ...draft, ownerId: student.uid, visibility: 'private',
      createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    });
    await save();
    const id = original.id;
    const share = (token: string, add: string[], remove: string[] = []) =>
      call(token, { action: 'updateSharing', chatbotId: id, add, remove, ownerUid: student.uid });
    const revoke = (token: string, classId: string) =>
      call(token, { action: 'removeShare', id: classId, chatbotId: id });
    const read = (token: string | undefined, classId: string, shares: string, chatbotId = id) =>
      call(token, undefined, classId, { shares, chatbotId });
    const link = (classId: string) => db.collection('classes').doc(classId).collection('classChatbotShares').doc(id);

    const outsider = await account('outsider', 'student');
    const foreign = await call(otherTeacher.token, { action: 'create', name: '다른 반' });
    const { id: foreignClass } = await foreign.json() as ClassSummary;
    assert.equal((await share(student.token, [first.id, foreignClass])).status, 404);
    assert.equal((await link(first.id).get()).exists, false, 'all-or-nothing validation');
    assert.equal((await share(otherStudent.token, [first.id])).status, 404);
    assert.deepEqual(await (await read(student.token, first.id, 'list')).json(), []);
    const updates = await Promise.all([
      share(student.token, [first.id, second.id, first.id]), share(student.token, [first.id]),
    ]);
    assert.deepEqual(updates.map(({ status }) => status), [200, 200]);
    assert.equal((await link(first.id).parent.get()).size, 1);
    const status = await (await call(student.token, undefined, undefined, { shares: 'mine' })).json() as {
      byChatbot: Record<string, string[]>;
    };
    assert.deepEqual(status.byChatbot[id].sort(), [first.id, second.id].sort());

    assert.equal((await call(otherStudent.token, { action: 'join', code: first.code })).status, 200);
    assert.equal((await share(otherStudent.token, [first.id])).status, 404);
    const card = { id, bookTitle: draft.bookTitle, characterName: draft.characterName, creatorNickname: 'student' };
    assert.deepEqual(await (await read(otherStudent.token, first.id, 'list')).json(), [card]);
    assert.deepEqual(await (await read(otherStudent.token, first.id, 'card')).json(), card);
    assert.deepEqual(await (await read(otherStudent.token, first.id, 'interpretation')).json(), { card, draft });
    assert.deepEqual(await (await read(teacher.token, first.id, 'list')).json(), [card]);
    assert.equal((await read(teacher.token, first.id, 'interpretation')).status, 200);
    for (const mode of ['list', 'card', 'interpretation']) {
      assert.equal((await read(outsider.token, first.id, mode)).status, 404);
      assert.equal((await read(otherTeacher.token, first.id, mode)).status, 404);
      assert.equal((await read(undefined, first.id, mode)).status, 401);
    }
    assert.equal((await revoke(otherTeacher.token, first.id)).status, 404);
    assert.equal((await revoke(otherStudent.token, first.id)).status, 404);

    await signOut(auth);
    await signInWithEmailAndPassword(auth, otherStudent.email, password);
    await assert.rejects(getDocFromServer(original), { code: 'permission-denied' });
    await assert.rejects(updateDoc(original, { personality: '수정' }), { code: 'permission-denied' });
    await assert.rejects(deleteDoc(original), { code: 'permission-denied' });
    const shareDoc = doc(client, link(first.id).path);
    await assert.rejects(getDocFromServer(shareDoc), { code: 'permission-denied' });
    await assert.rejects(deleteDoc(shareDoc), { code: 'permission-denied' });
    await signOut(auth);
    await assert.rejects(getDocFromServer(original), { code: 'permission-denied' });
    await signInWithEmailAndPassword(auth, student.email, password);
    assert.equal((await getDocFromServer(original)).get('visibility'), 'private');

    let generated = 0;
    let expectedPersonality = draft.personality;
    const chat = createTrialChatHandler({
      ...trialChatServices, reserveTurn: async () => {}, isFlagged: async () => false,
      respond: async (payload) => {
        assert.equal(payload.draft.personality, expectedPersonality);
        assert.deepEqual(payload.history, [], 'history is provided by the current request only');
        generated++;
        return '반가워요.';
      },
    });
    function chatRequest(token: string, classId: string, post = false) {
      const params = new URLSearchParams({ classId, chatbotId: id });
      return new Request(`http://localhost/api/chat?${params}`, {
        method: post ? 'POST' : 'GET',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: post ? JSON.stringify({ chatbotId: id, history: [], question: '무슨 생각을 했니?' }) : undefined,
      });
    }
    assert.equal((await chatApi.fetch(chatRequest(outsider.token, first.id))).status, 403);
    assert.equal((await chatApi.fetch(chatRequest(outsider.token, first.id, true))).status, 403);
    assert.deepEqual(await (await chatApi.fetch(chatRequest(otherStudent.token, first.id))).json(), { allowed: true });
    assert.equal((await chatApi.fetch(chatRequest(otherTeacher.token, first.id, true))).status, 404);
    assert.deepEqual(await (await chatApi.fetch(chatRequest(teacher.token, first.id))).json(), { allowed: true });
    assert.deepEqual(await (await chat(chatRequest(teacher.token, first.id, true))).json(), { reply: '반가워요.' });

    function sendTurn(token: string, params: URLSearchParams, data: object) {
      return chat(new Request(`http://localhost/api/chat?${params}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ history: [], question: '무슨 생각을 했니?', ...data }),
      }));
    }
    assert.equal((await sendTurn(outsider.token, new URLSearchParams(), { draft })).status, 403);
    assert.equal((await sendTurn(student.token, new URLSearchParams({ chatbotId: id }), {
      chatbotId: id, sessionId: 'own-session', turnId: 'first-turn',
    })).status, 200);
    assert.equal((await sendTurn(teacher.token, new URLSearchParams({
      classId: first.id, chatbotId: id, mode: 'teacherPreview',
    }), {
      chatbotId: id, sessionId: 'preview-session', turnId: 'first-turn',
    })).status, 200);
    const sharedParams = new URLSearchParams({ classId: first.id, chatbotId: id });
    assert.equal((await sendTurn(otherStudent.token, sharedParams, {
      chatbotId: id, sessionId: 'friend-session', turnId: 'first-turn',
    })).status, 200);
    const history = (token: string, params: URLSearchParams) => chatApi.fetch(new Request(
      `http://localhost/api/chat?${params}`, { headers: { Authorization: `Bearer ${token}` } },
    ));
    sharedParams.set('action', 'sessions');
    const ownList = await (await history(student.token, new URLSearchParams({ action: 'sessions', chatbotId: id }))).json() as ChatSessionSummary[];
    assert.deepEqual(ownList.map(({ id, classId }) => [id, classId]), [['own-session', null]]);
    assert.deepEqual(await (await history(teacher.token, sharedParams)).json(), []);
    const list = await (await history(otherStudent.token, sharedParams)).json() as ChatSessionSummary[];
    assert.equal(list[0].participantUid, otherStudent.uid);
    assert.equal(list[0].chatbotOwnerUid, student.uid);
    const sessionParams = new URLSearchParams({ action: 'session', sessionId: 'friend-session' });
    assert.equal((await history(student.token, sessionParams)).status, 404);
    const savedConversation = await (await history(otherStudent.token, sessionParams)).json() as ChatSessionDetail;
    assert.deepEqual(savedConversation.messages.map(({ content }) => content), ['무슨 생각을 했니?', '반가워요.']);

    expectedPersonality = '친해지기까지 시간이 필요해요.';
    await updateDoc(original, { personality: expectedPersonality, updatedAt: serverTimestamp() });
    assert.deepEqual(await (await read(otherStudent.token, first.id, 'interpretation')).json(),
      { card, draft: { ...draft, personality: expectedPersonality } });
    assert.equal((await chat(chatRequest(teacher.token, first.id, true))).status, 200);

    assert.equal((await share(student.token, [], [first.id])).status, 200);
    assert.equal((await read(otherStudent.token, first.id, 'interpretation')).status, 404);
    assert.equal((await chatApi.fetch(chatRequest(teacher.token, first.id, true))).status, 404);
    assert.equal((await read(teacher.token, second.id, 'interpretation')).status, 200);
    assert.equal((await share(student.token, [first.id])).status, 200);
    assert.equal((await revoke(teacher.token, first.id)).status, 200);
    assert.equal((await read(otherStudent.token, first.id, 'card')).status, 404);
    assert.equal((await getDocFromServer(original)).exists(), true);
    assert.equal((await read(teacher.token, second.id, 'interpretation')).status, 200);

    await deleteDoc(original);
    assert.deepEqual(await (await read(teacher.token, second.id, 'list')).json(), []);
    assert.equal((await read(teacher.token, second.id, 'interpretation')).status, 404);
    assert.equal((await chatApi.fetch(chatRequest(teacher.token, second.id, true))).status, 404);
    await save();
    assert.equal((await read(teacher.token, second.id, 'card')).status, 404, 'stale shares do not revive');
    assert.equal(generated, 5);
  });
  await context.test('profile fields persist through edits, sharing and chat history with server-only writes', async () => {
    const reader = await account('profile-reader', 'student');
    assert.equal((await call(reader.token, { action: 'join', code: first.code })).status, 200);
    const draft = {
      bookTitle: '어린 왕자', characterName: '여우', selectionReason: '친구가 되는 장면이 기억에 남았어요.',
      personality: '차분해요.', speechStyle: '신중하게 말해요.', situation: '밀밭에서 기다려요.',
      actionsAndThoughts: '친구와 가까워지고 싶어요.', textualEvidence: '멀찍이 앉아 달라고 말해요.',
    };
    const opening = '조금 떨어져서 앉아 줄래? 우리 천천히 친해지자.';
    const replacement = '기다리는 것도 친구를 생각하는 시간이야.';
    const realFetch = globalThis.fetch;
    const realKey = process.env.OPENAI_API_KEY;
    process.env.OPENAI_API_KEY = 'mock-openai-profile-test';
    globalThis.fetch = async (input, init) => {
      const url = new URL(input instanceof Request ? input.url : String(input));
      if (url.origin === 'https://api.openai.com') {
        assert.equal(url.pathname, '/v1/moderations');
        const payload = JSON.parse(String(init?.body));
        return Response.json({ results: payload.input.map((text: string) => ({ flagged: text === '차단 문구', categories: {} })) });
      }
      return realFetch(input, init);
    };
    try {
      const save = (token: string, profile: object, chatbotId?: string) => libraryApi.fetch(new Request('http://localhost/api/library', {
        method: 'POST', headers: { Authorization: `Bearer ${token}` },
        body: JSON.stringify({ action: 'saveChatbot', draft, profile, id: chatbotId }),
      }));
      const unjoined = await account('profile-unjoined', 'student');
      assert.deepEqual(await (await call(unjoined.token)).json(), []);
      let generationCount = 0;
      const generate = createTrialChatHandler({
        ...trialChatServices,
        isFlagged: async () => false,
        generateProfile: async () => { generationCount++; return { avatarEmoji: '🦊', openingMessage: opening }; },
      });
      const requestAI = (query: string, payload: object) => generate(new Request(`http://localhost/api/chat${query}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${unjoined.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }));
      const blocked = await requestAI('?action=profile&classId=' + first.id, draft);
      assert.equal(blocked.status, 403);
      assert.deepEqual(await blocked.json(), { code: AI_CLASS_REQUIRED, error: AI_CLASS_REQUIRED_MESSAGE });
      assert.equal((await requestAI('', { draft, question: '왜?', history: [] })).status, 403);
      assert.equal((await requestAI('?mode=teacherPreview&classId=' + first.id, { chatbotId: 'direct', history: [], question: '왜?' })).status, 403);
      const memberships = db.collection('classes').doc(first.id).collection('classMemberships');
      await memberships.doc('invalid-member-key').set({ classId: first.id, studentUid: unjoined.uid });
      assert.equal((await requestAI('?action=profile', draft)).status, 403);
      await memberships.doc('invalid-member-key').delete();
      const orphanId = 'OrphanClass000000001';
      const orphan = db.collection('classes').doc(orphanId).collection('classMemberships').doc(unjoined.uid);
      await orphan.set({ classId: orphanId, studentUid: unjoined.uid });
      assert.equal((await requestAI('?action=profile', draft)).status, 403);
      await orphan.delete();
      assert.equal(generationCount, 0);
      const beforeJoin = await save(unjoined.token, { avatarEmoji: '🦊', openingMessage: opening });
      assert.equal(beforeJoin.status, 200);
      const { id: unjoinedBotId } = await beforeJoin.json() as { id: string };
      assert.equal((await requestAI('', { chatbotId: unjoinedBotId, history: [], question: '왜?' })).status, 403);
      assert.equal((await call(unjoined.token, { action: 'join', code: first.code })).status, 200);
      assert.equal((await call(unjoined.token, { action: 'join', code: second.code })).status, 200);
      assert.equal((await requestAI('?action=profile', draft)).status, 200);
      const remove = (id: string) => call(teacher.token, { action: 'removeStudent', id, studentUid: unjoined.uid });
      assert.equal((await remove(first.id)).status, 200);
      for (let i = 0; i < 4; i++) assert.equal((await requestAI('?action=profile', draft)).status, 200);
      assert.equal((await requestAI('?action=profile', draft)).status, 429);
      assert.equal((await requestAI('', { draft, question: '왜?', history: [] })).status, 429);
      assert.equal(generationCount, 5);
      assert.equal((await remove(second.id)).status, 200);
      assert.equal((await requestAI('?action=profile', draft)).status, 403);
      assert.equal((await save(unjoined.token, { avatarEmoji: '🦊', openingMessage: DEFAULT_OPENING_MESSAGE }, unjoinedBotId)).status, 200);

      assert.equal((await save(student.token, { avatarEmoji: 'invalid', openingMessage: opening })).status, 400);
      assert.equal((await save(student.token, { avatarEmoji: '🦊', openingMessage: '차단 문구' })).status, 422);
      assert.equal((await save(student.token, { avatarEmoji: '🦊', openingMessage: 'test@example.test' })).status, 422);
      const created = await save(student.token, { avatarEmoji: '🐱', openingMessage: opening });
      assert.equal(created.status, 200);
      const { id: chatbotId } = await created.json() as { id: string };
      const item = doc(client, 'chatbots', chatbotId);
      assert.equal((await getDocFromServer(item)).get('avatarEmoji'), '🐱');
      await updateDoc(item, { updatedAt: serverTimestamp(), personality: draft.personality });
      await assert.rejects(updateDoc(item, { updatedAt: serverTimestamp(), openingMessage: '검사하지 않은 인사' }), { code: 'permission-denied' });
      assert.equal((await call(student.token, { action: 'updateSharing', chatbotId, add: [first.id], remove: [] })).status, 200);
      const shared = await call(reader.token, undefined, first.id, { shares: 'card', chatbotId });
      assert.equal((await shared.json() as { avatarEmoji: string }).avatarEmoji, '🐱');
      const scope = new URLSearchParams({ classId: first.id, chatbotId });
      const chatRequest = (token: string, params: URLSearchParams, turn?: object) => new Request(`http://localhost/api/chat?${params}`, {
        method: turn ? 'POST' : 'GET',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: turn ? JSON.stringify(turn) : undefined,
      });
      const sharedProfile = { allowed: true, avatarEmoji: '🐱', openingMessage: opening };
      assert.deepEqual(await (await chatApi.fetch(chatRequest(reader.token, scope))).json(), sharedProfile);
      const previewScope = new URLSearchParams({ ...Object.fromEntries(scope), mode: 'teacherPreview' });
      assert.deepEqual(await (await chatApi.fetch(chatRequest(teacher.token, previewScope))).json(), sharedProfile);
      assert.equal((await chatApi.fetch(chatRequest(otherTeacher.token, previewScope))).status, 404);
      const sessions = new URLSearchParams({ action: 'sessions', chatbotId });
      assert.deepEqual(await (await chatApi.fetch(chatRequest(reader.token, sessions))).json(), []);
      const chat = createTrialChatHandler({
        ...trialChatServices, reserveTurn: async () => {}, isFlagged: async () => false,
        respond: async (payload) => { assert.equal(payload.openingMessage, opening); return '우리 이야기를 계속하자.'; },
      });
      const turn = { chatbotId, sessionId: 'profile-history', turnId: 'turn-one', history: [], question: '왜?' };
      assert.equal((await chat(chatRequest(reader.token, scope, turn))).status, 200);
      assert.equal((await save(student.token, { avatarEmoji: '🦊', openingMessage: replacement }, chatbotId)).status, 200);
      assert.deepEqual(await (await chatApi.fetch(chatRequest(reader.token, scope))).json(), {
        allowed: true, avatarEmoji: '🦊', openingMessage: replacement,
      });
      assert.equal((await chat(chatRequest(reader.token, scope, { ...turn, turnId: 'turn-two' }))).status, 200);
      const history = await (await chatApi.fetch(chatRequest(reader.token, new URLSearchParams({
        action: 'session', sessionId: turn.sessionId,
      })))).json() as ChatSessionDetail;
      assert.equal(history.session.openingMessage, opening);
      assert.equal(history.session.avatarEmoji, '🐱');
      assert.equal(history.session.turnCount, 2);
      assert.equal(history.messages.length, 4);
      assert.equal((await call(teacher.token, { action: 'removeStudent', id: first.id, studentUid: reader.uid })).status, 200);
      assert.equal((await chat(chatRequest(reader.token, scope, { ...turn, turnId: 'after-removal' }))).status, 403);
      assert.equal((await chatApi.fetch(chatRequest(reader.token, new URLSearchParams({
        action: 'session', sessionId: turn.sessionId,
      })))).status, 200);
      assert.equal((await chatApi.fetch(chatRequest(reader.token, sessions))).status, 200);

      assert.equal((await save(student.token, { avatarEmoji: '🦊', openingMessage: DEFAULT_OPENING_MESSAGE }, chatbotId)).status, 200);
      await deleteDoc(item);
    } finally {
      globalThis.fetch = realFetch;
      if (realKey === undefined) delete process.env.OPENAI_API_KEY;
      else process.env.OPENAI_API_KEY = realKey;
    }
  });

  await context.test('personal and class libraries validate ownership, identity, and live sharing', async () => {
    const key = 'mock-provider-library-key';
    process.env.KAKAO_REST_API_KEY = key;
    context.after(() => { delete process.env.KAKAO_REST_API_KEY; });
    const outsider = await account('reader-outside', 'student');
    const params = (extra = {}) => new URLSearchParams({ q: '어린 왕자', ...extra });
    const selected = async (uid: string, isbn = '9780156012195') => {
      const page = await searchBooks(uid, params(), async () => {}, async () => Response.json({
        meta: { is_end: true }, documents: [{ title: '어린 왕자', authors: ['생텍쥐페리'], isbn, publisher: '출판사' }],
      }), key);
      return { kind: 'search', selection: page.books[0].selection };
    };
    const manual = (title: string, author = '', separate = false) => ({ kind: 'manual', title, author, separate });
    const draft = {
      bookTitle: '책', characterName: '여우', selectionReason: '친구 이야기', personality: '차분해요',
      speechStyle: '천천히', situation: '밀밭', actionsAndThoughts: '아쉬움', textualEvidence: '작품 속 장면',
    };

    async function library(token: string, query: Record<string, string> = {}, body?: object) {
      return libraryApi.fetch(new Request(`http://localhost/api/library?${new URLSearchParams(query)}`, {
        headers: { Authorization: `Bearer ${token}` },
        method: body ? 'POST' : 'GET', body: body ? JSON.stringify(body) : undefined,
      }));
    }
    const post = (token: string, action: string, fields: object = {}) => library(token, {}, { action, ...fields });
    const getBook = (token: string, bookId: string) => library(token, { bookId });
    const classBook = (token: string, classId: string, bookId?: string) =>
      library(token, bookId ? { classId, bookId } : { classId });
    const change = (token: string, bookId: string, add: string[], remove: string[] = []) =>
      post(token, 'share', { bookId, add, remove, ownerUid: student.uid });
    async function register(token: string, book: object) {
      const result = await post(token, 'register', { book });
      assert.equal(result.status, 200, JSON.stringify(await result.clone().json()));
      return await result.json() as { id: string; duplicate: boolean };
    }

    assert.deepEqual(await (await library(outsider.token)).json(), []);
    assert.equal((await library(student.token, { action: 'search', q: '' })).status, 400);
    for (let attempt = 0; attempt < 12; attempt++) await reserveBookSearch(db, student.uid);
    assert.equal((await library(student.token, { action: 'search', q: '어린 왕자' })).status, 429);
    for (const amount of [8, 8, 8, 6]) await reserveBookCovers(db, student.uid, amount);
    const coverParams = { action: 'covers', isbns: '9780156012195' };
    assert.equal((await library(student.token, coverParams)).status, 429);
    assert.equal((await library(student.token, { ...coverParams, isbns: '9780156012194' })).status, 400);
    assert.equal((await library(outsider.token, { action: 'search', q: '' })).status, 400);
    delete process.env.KAKAO_REST_API_KEY;
    assert.deepEqual(await (await library(outsider.token, coverParams)).json(), {});
    process.env.KAKAO_REST_API_KEY = key;

    assert.equal((await post(student.token, 'register', { book: manual('   ') })).status, 400);
    const confirmed = await selected(student.uid);
    assert.equal((await post(outsider.token, 'register', { book: confirmed })).status, 400);
    assert.deepEqual(await (await library(outsider.token)).json(), [], 'search result selection alone creates no book');

    const duplicates = await Promise.all([register(student.token, confirmed), register(student.token, confirmed)]);
    const editionId = duplicates[0].id;
    assert.equal(duplicates[1].id, editionId);
    assert.deepEqual(duplicates.map((entry) => entry.duplicate).sort(), [false, true]);
    const firstManual = await register(student.token, manual(' 같은 제목 ', ' 작가 가 '));
    const secondManual = await register(student.token, manual('같은 제목', '작가 나'));
    assert.notEqual(firstManual.id, secondManual.id);
    assert.equal((await post(student.token, 'register', { book: manual('같은 제목') })).status, 409);
    assert.equal((await register(student.token, manual('같은 제목', '작가 가'))).duplicate, true);
    const unknown = await register(student.token, manual('작가 미상'));
    const unknownSeparate = await register(student.token, manual('작가 미상', '', true));
    assert.notEqual(unknown.id, unknownSeparate.id);
    assert.equal((await post(student.token, 'register', { book: manual('작가 미상') })).status, 409);
    const unlinked = await register(outsider.token, manual('같은 제목', '작가 가'));
    assert.notEqual(unlinked.id, firstManual.id);
    const noIsbn = await selected(student.uid, '');
    assert.equal((await register(student.token, noIsbn)).id, (await register(student.token, noIsbn)).id);
    const owned = await (await library(student.token)).json() as PersonalBook[];
    assert.deepEqual(owned.map((book) => book.addedAt), owned.map((book) => book.addedAt).sort((a, b) => b - a));
    assert.equal((await getBook(teacher.token, editionId)).status, 404);
    assert.equal((await getBook(outsider.token, editionId)).status, 404);
    await assert.rejects(getDocFromServer(doc(client, 'users', student.uid, 'libraryBooks', editionId)), { code: 'permission-denied' });

    const failed = await post(student.token, 'saveChatbot', { draft: { ...draft, personality: '' }, book: manual('자동 등록 실패') });
    assert.equal(failed.status, 400);
    const automatic = await post(student.token, 'saveChatbot', { draft, book: manual('자동 등록', '작가') });
    assert.equal(automatic.status, 200, JSON.stringify(await automatic.clone().json()));
    const saved = await automatic.json() as { id: string; bookId: string };
    assert.equal((await getBook(student.token, saved.bookId)).status, 200);
    const linkedBot = doc(client, 'chatbots', saved.id);
    await updateDoc(linkedBot, { personality: '새로운 성격', updatedAt: serverTimestamp() });
    assert.equal((await getDocFromServer(linkedBot)).data()?.libraryBookId, saved.bookId);
    await assert.rejects(updateDoc(linkedBot, {
      libraryBookId: editionId, updatedAt: serverTimestamp(),
    }), { code: 'permission-denied' });
    assert.equal((await post(student.token, 'delete', { bookId: saved.bookId })).status, 409);
    const link = await post(student.token, 'saveChatbot', { draft: { ...draft, characterName: '왕자' }, book: { kind: 'existing', id: editionId } });
    const firstBot = await link.json() as { id: string; bookId: string };
    assert.equal(firstBot.bookId, editionId);
    const move = await post(student.token, 'saveChatbot', { id: saved.id, draft, book: { kind: 'existing', id: editionId } });
    assert.equal(move.status, 200);
    const original = await (await getBook(student.token, editionId)).json() as PersonalBookDetail;
    assert.equal(original.chatbotCount, 2);
    assert.equal((await post(outsider.token, 'saveChatbot', { id: saved.id, draft })).status, 404);
    assert.equal((await post(student.token, 'delete', { bookId: saved.bookId })).status, 200);

    const legacyId = 'shared-original';
    const legacy = await (await getBook(student.token, 'legacy_' + legacyId)).json() as PersonalBookDetail;
    assert.equal(legacy.source, 'legacy');
    assert.equal(legacy.author, '');
    assert.equal(legacy.chatbots[0].id, legacyId);
    const legacyEdition = await selected(student.uid, '9780061120084');
    assert.equal((await call(student.token, { action: 'updateSharing', chatbotId: legacyId, add: [first.id], remove: [] })).status, 200);
    const legacyLink = await post(student.token, 'refine', { bookId: 'legacy_' + legacyId, selection: legacyEdition.selection });
    assert.equal(legacyLink.status, 200);
    assert.equal((await call(otherStudent.token, undefined, first.id, { shares: 'interpretation', chatbotId: legacyId })).status, 200);

    const third = await call(otherTeacher.token, { action: 'create', name: '외부 반' });
    const { id: foreignClass } = await third.json() as ClassSummary;
    assert.equal((await change(student.token, editionId, [first.id, foreignClass])).status, 404);
    assert.equal((await change(outsider.token, editionId, [first.id])).status, 404);
    assert.equal((await change(student.token, editionId, [first.id, first.id, second.id])).status, 200);
    assert.equal((await change(student.token, editionId, [first.id])).status, 200);
    const isbId = 'isbn_9780156012195';
    assert.equal((await classBook(outsider.token, first.id)).status, 404);
    assert.equal((await classBook(otherTeacher.token, first.id, isbId)).status, 404);
    const bookOnly = await (await classBook(otherStudent.token, first.id, isbId)).json() as ClassBookDetail;
    assert.equal(bookOnly.friendCount, 1);
    assert.deepEqual(bookOnly.chatbots, [], 'private chatbots never appear');
    assert.equal(bookOnly.removableShares, undefined);
    const otherEdition = await register(otherStudent.token, await selected(otherStudent.uid));
    assert.equal((await change(otherStudent.token, otherEdition.id, [first.id])).status, 200);
    assert.equal((await call(student.token, { action: 'updateSharing', chatbotId: saved.id, add: [first.id], remove: [] })).status, 200);
    assert.equal((await call(student.token, { action: 'updateSharing', chatbotId: firstBot.id, add: [first.id], remove: [] })).status, 200);
    const together = await (await classBook(teacher.token, first.id, isbId)).json() as ClassBookDetail;
    assert.deepEqual([together.friendCount, together.chatbotCount], [2, 2]);
    assert.deepEqual(Object.keys(together.chatbots[0]).sort(), ['bookTitle', 'characterName', 'creatorNickname', 'id']);
    const listing = await (await classBook(otherStudent.token, first.id)).json() as ClassBook[];
    assert.equal(listing.find((book) => book.id === isbId)?.chatbotCount, 2);
    assert.ok(!Object.hasOwn(listing[0], 'chatbots'));

    const teacherShare = together.removableShares?.find((share) => share.nickname === 'student');
    assert.ok(teacherShare);
    assert.equal((await post(otherTeacher.token, 'removeShare', { classId: first.id, shareId: teacherShare.id })).status, 404);
    assert.equal((await post(teacher.token, 'removeShare', { classId: first.id, shareId: teacherShare.id })).status, 200);
    assert.equal((await getBook(student.token, editionId)).status, 200);
    assert.equal((await classBook(teacher.token, second.id, isbId)).status, 200);
    assert.equal((await change(otherStudent.token, otherEdition.id, [], [first.id])).status, 200);
    const botOnly = await (await classBook(otherStudent.token, first.id, isbId)).json() as ClassBookDetail;
    assert.deepEqual([botOnly.friendCount, botOnly.chatbotCount], [1, 2]);
    for (const chatbotId of [firstBot.id, saved.id]) {
      assert.equal((await call(student.token, { action: 'updateSharing', chatbotId, add: [], remove: [first.id] })).status, 200);
    }
    assert.equal((await classBook(otherStudent.token, first.id, isbId)).status, 404);
    assert.equal((await change(student.token, secondManual.id, [first.id])).status, 200);
    assert.equal((await post(student.token, 'delete', { bookId: secondManual.id })).status, 200);
    assert.equal((await classBook(teacher.token, first.id)).status, 200);
    assert.equal((await getBook(student.token, secondManual.id)).status, 404);
  });

  await context.test('reading and reflection records preserve consent, class permissions, and source independence', async () => {
    const author = otherStudent;
    const outsider = await account('records-outsider', 'student');
    const unrelatedTeacher = await account('records-teacher', 'teacher');
    const classroom = await call(otherTeacher.token, { action: 'create', name: '기록반' });
    const { id: extraClass } = await classroom.json() as ClassSummary;
    const extraDetails = await call(otherTeacher.token, undefined, extraClass);
    const { code } = await extraDetails.json() as TeacherClassDetails;
    assert.equal((await call(author.token, { action: 'join', code })).status, 200);

    function request(token: string | undefined, query: Record<string, string> = {}, body?: object) {
      return libraryApi.fetch(new Request(`http://localhost/api/library?${new URLSearchParams(query)}`, {
        method: body ? 'POST' : 'GET', headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: body ? JSON.stringify(body) : undefined,
      }));
    }
    const post = (token: string, action: string, fields: object) => request(token, {}, { action, ...fields });
    const own = (token: string | undefined, recordId: string) => request(token, { action: 'record', recordId });
    const teacherRecords = (token: string, classId: string) =>
      request(token, { action: 'studentRecords', studentUid: author.uid, classId });
    const classShelf = (token: string, classId: string, bookId?: string) =>
      request(token, { classId, ...(bookId ? { bookId } : {}) });
    const personal = (bookId: string) => request(author.token, { bookId });
    const edit = (token: string, recordId: string, sharedClassIds: string[]) =>
      post(token, 'updateRecord', { recordId, answers: { scene: '고친 글' }, sharedClassIds });

    const registered = await post(author.token, 'register', { book: { kind: 'manual', title: '기록만 있는 책', author: '기록 작가' } });
    const { id: readingBook } = await registered.json() as ClassSummary;
    const reading = { recordId: 'reading-record', bookId: readingBook, kind: 'reading', answers: { scene: '  기억에 남은 장면  ' } };
    assert.equal((await post(author.token, 'createRecord', { ...reading, answers: {}, rating: 5 })).status, 400);
    assert.equal((await post(author.token, 'createRecord', { ...reading, rating: 6 })).status, 400);
    assert.equal((await post(author.token, 'createRecord', { ...reading, answers: { scene: '가'.repeat(1201) } })).status, 400);
    const repeated = await Promise.all([post(author.token, 'createRecord', reading), post(author.token, 'createRecord', reading)]);
    assert.deepEqual(repeated.map((result) => result.status), [200, 200]);
    const stored = await (await own(author.token, reading.recordId)).json() as OwnReadingRecord;
    assert.deepEqual(stored.answers, { scene: '기억에 남은 장면' });
    assert.equal(stored.rating, undefined);
    assert.deepEqual(stored.sharedClassIds, []);
    const book = await (await personal(readingBook)).json() as PersonalBookDetail;
    assert.equal(book.records.length, 1);
    assert.equal(book.chatbotCount, 0);
    assert.equal((await own(undefined, reading.recordId)).status, 401);
    for (const actor of [student, outsider, teacher, unrelatedTeacher]) {
      assert.equal((await own(actor.token, reading.recordId)).status, 404);
    }
    for (const [actor, classId] of [[teacher, first.id], [otherTeacher, extraClass]] as const) {
      const list = await (await teacherRecords(actor.token, classId)).json() as { records: ReadingRecord[] };
      assert.equal(list.records.some((record) => record.id === reading.recordId), true);
    }
    assert.equal((await teacherRecords(unrelatedTeacher.token, first.id)).status, 404);
    assert.equal((await teacherRecords(teacher.token, extraClass)).status, 404);
    assert.equal((await teacherRecords(student.token, first.id)).status, 404);
    assert.equal((await edit(teacher.token, reading.recordId, [])).status, 403);
    assert.equal((await post(teacher.token, 'deleteRecord', { recordId: reading.recordId })).status, 403);
    assert.equal((await edit(student.token, reading.recordId, [])).status, 404);
    assert.equal((await post(author.token, 'delete', { bookId: readingBook })).status, 409);
    assert.equal((await edit(author.token, reading.recordId, [second.id])).status, 404);

    assert.equal((await edit(author.token, reading.recordId, [first.id, extraClass, first.id])).status, 200);
    const secondRecord = { ...reading, recordId: 'another-reading', rating: 4, sharedClassIds: [first.id] };
    assert.equal((await post(author.token, 'createRecord', secondRecord)).status, 200);
    const shelf = await (await classShelf(student.token, first.id)).json() as ClassBook[];
    const entry = shelf.find((item) => item.title === '기록만 있는 책');
    assert.ok(entry);
    assert.deepEqual([entry.friendCount, entry.chatbotCount], [1, 0]);
    const shared = await (await classShelf(student.token, first.id, entry.id)).json() as ClassBookDetail;
    assert.deepEqual(shared.records.map((item) => item.nickname), ['other-student', 'other-student']);
    assert.ok(shared.records.some((item) => item.rating === 4));
    assert.equal(shared.records.some((item) => Object.hasOwn(item, 'sharedClassIds') || Object.hasOwn(item, 'ownerUid')), false);
    assert.equal((await classShelf(outsider.token, first.id, entry.id)).status, 404);
    assert.equal((await edit(author.token, reading.recordId, [extraClass])).status, 200);
    assert.equal((await post(author.token, 'deleteRecord', { recordId: secondRecord.recordId })).status, 200);
    assert.equal((await classShelf(student.token, first.id, entry.id)).status, 404);
    assert.equal((await classShelf(otherTeacher.token, extraClass, entry.id)).status, 200);

    const reflection = {
      kind: 'reflection', recordId: 'reflection-record', classId: first.id, chatbotId: 'shared-original',
      answers: { after: '내 생각은 그대로 이어가고 싶어요.' },
    };
    const source = { action: 'reflectionContext', chatbotId: reflection.chatbotId, classId: first.id };
    const before = await (await request(author.token, source)).json() as { needsBook: boolean };
    assert.equal(before.needsBook, true);
    assert.equal((await request(outsider.token, source)).status, 404);
    assert.equal((await post(author.token, 'createRecord', reflection)).status, 409);
    const firstReflection = await post(author.token, 'createRecord', { ...reflection, confirmBook: true, sharedClassIds: [first.id] });
    assert.equal(firstReflection.status, 200);
    const { bookId: reflected } = await firstReflection.json() as { bookId: string };
    const after = await (await request(author.token, source)).json() as { needsBook: boolean };
    assert.equal(after.needsBook, false);
    const again = await post(author.token, 'createRecord', { ...reflection, recordId: 'another-reflection' });
    assert.equal((await again.json() as { bookId: string }).bookId, reflected);
    const reflectiveBook = await (await personal(reflected)).json() as PersonalBookDetail;
    assert.equal(reflectiveBook.records.length, 2);
    assert.equal(reflectiveBook.records[0].characterName, '여우');
    assert.equal((await post(author.token, 'delete', { bookId: reflected })).status, 409);
    const publicReflection = await (await classShelf(student.token, first.id, `isbn_${reflectiveBook.isbn}`)).json() as ClassBookDetail;
    assert.equal(publicReflection.records.length, 1);
    assert.equal(Object.hasOwn(publicReflection.records[0], 'classId'), false);
    assert.equal(Object.hasOwn(publicReflection.records[0], 'chatbotId'), false);
    assert.equal(Object.hasOwn(publicReflection.records[0], 'className'), false);

    assert.equal((await call(student.token, {
      action: 'updateSharing', chatbotId: reflection.chatbotId, add: [], remove: [first.id],
    })).status, 200);
    assert.equal((await request(author.token, source)).status, 404);
    assert.equal((await call(author.token, undefined, first.id, { shares: 'interpretation', chatbotId: reflection.chatbotId })).status, 404);
    const withoutSource = await (await classShelf(student.token, first.id, `isbn_${reflectiveBook.isbn}`)).json() as ClassBookDetail;
    assert.equal(withoutSource.records.length, 1);
    assert.deepEqual(withoutSource.chatbots, []);
    assert.equal((await own(author.token, reflection.recordId)).status, 200);
    await deleteDoc(doc(client, 'chatbots', reflection.chatbotId));
    assert.equal((await own(author.token, reflection.recordId)).status, 200);
    assert.equal((await post(author.token, 'updateRecord', {
      recordId: reflection.recordId, answers: { different: '기록만 고쳐요.' }, sharedClassIds: [],
    })).status, 200);
    assert.equal((await classShelf(student.token, first.id, `isbn_${reflectiveBook.isbn}`)).status, 404);
    assert.equal((await post(author.token, 'deleteRecord', { recordId: reflection.recordId })).status, 200);
    assert.equal((await own(author.token, reflection.recordId)).status, 404);

    const membership = db.collection('classes').doc(extraClass).collection('classMemberships').doc(author.uid);
    await membership.delete();
    assert.equal((await teacherRecords(otherTeacher.token, extraClass)).status, 404);
    assert.equal((await classShelf(otherTeacher.token, extraClass, entry.id)).status, 404);
    await db.collection('users').doc(teacher.uid).update({ role: 'student' });
    assert.equal((await teacherRecords(teacher.token, first.id)).status, 404);
    assert.equal((await post(author.token, 'deleteRecord', { recordId: reading.recordId })).status, 200);
    assert.equal((await post(author.token, 'delete', { bookId: readingBook })).status, 200);
    const protectedRecord = doc(client, 'users', author.uid, 'libraryRecords', 'another-reflection');
    await assert.rejects(getDocFromServer(protectedRecord), { code: 'permission-denied' });
    await assert.rejects(setDoc(protectedRecord, { answers: { after: '우회 쓰기' } }), { code: 'permission-denied' });
  });
});
