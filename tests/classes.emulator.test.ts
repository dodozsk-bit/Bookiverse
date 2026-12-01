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

    process.env.TRIAL_CHAT_TEST_UIDS = [teacher.uid, otherTeacher.uid, otherStudent.uid].join(',');
    context.after(() => { delete process.env.TRIAL_CHAT_TEST_UIDS; });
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
    assert.equal((await chatApi.fetch(chatRequest(otherStudent.token, first.id))).status, 403);
    assert.equal((await chatApi.fetch(chatRequest(otherStudent.token, first.id, true))).status, 403);
    assert.equal((await chatApi.fetch(chatRequest(otherTeacher.token, first.id, true))).status, 404);
    assert.deepEqual(await (await chatApi.fetch(chatRequest(teacher.token, first.id))).json(), { allowed: true });
    assert.deepEqual(await (await chat(chatRequest(teacher.token, first.id, true))).json(), { reply: '반가워요.' });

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
    assert.equal(generated, 2);
  });
});
