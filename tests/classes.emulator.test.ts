import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { test } from 'node:test';
import { deleteApp, initializeApp } from 'firebase/app';
import { connectAuthEmulator, getAuth, signInWithEmailAndPassword } from 'firebase/auth';
import { connectFirestoreEmulator, doc, getDocFromServer, getFirestore, setDoc, terminate } from 'firebase/firestore';
import { getFirestore as getAdminFirestore } from 'firebase-admin/firestore';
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

  function call(token?: string, body?: object, id?: string) {
    return classesApi.fetch(new Request(`http://localhost/api/classes${id ? `?id=${id}` : ''}`, {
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
});
