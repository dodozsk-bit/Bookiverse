import { randomInt } from 'node:crypto';
import { FieldValue, Timestamp, type Firestore, type Transaction } from 'firebase-admin/firestore';
import { DEFAULT_AVATAR_ID, type AvatarId } from '../src/types/bookiverse.ts';
import type { ClassStudentMember } from '../src/types/teacher.ts';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const CLASS_ID = /^[a-zA-Z0-9]{20}$/;

export class ClassError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function unavailableClass() {
  return new ClassError(404, '볼 수 있는 학급을 찾지 못했어요.');
}

export async function getRole(db: Firestore, uid: string, transaction?: Transaction) {
  const ref = db.collection('users').doc(uid);
  const profile = await (transaction ? transaction.get(ref) : ref.get());
  const role: unknown = profile.get('role');
  if (profile.get('uid') !== uid || (role !== 'student' && role !== 'teacher')) {
    throw new ClassError(403, '닉네임을 설정한 뒤 학급 기능을 이용해 주세요.');
  }
  return role;
}

function requireRole(actual: string, expected: 'teacher' | 'student') {
  if (actual !== expected) {
    throw new ClassError(
      403,
      expected === 'teacher'
        ? '선생님만 학급을 만들 수 있어요.'
        : '학생 계정으로 학급에 참여해 주세요.',
    );
  }
}

function parseAvatarId(value: unknown): AvatarId {
  return value === 'sprout' || value === 'book' || value === 'star' || value === 'owl'
    ? value
    : DEFAULT_AVATAR_ID;
}

export async function listClasses(db: Firestore, uid: string) {
  const role = await getRole(db, uid);
  const classes = db.collection('classes');
  if (role === 'teacher') {
    const owned = await classes.where('teacherUid', '==', uid).get();
    return owned.docs.map((doc) => ({ id: doc.id, name: doc.get('name') as string }));
  }

  return (await joinedClassrooms(db, uid)).map((doc) => ({ id: doc.id, name: doc.get('name') as string }));
}

export async function joinedClassrooms(db: Firestore, uid: string) {
  const memberships = await db.collectionGroup('classMemberships').where('studentUid', '==', uid).get();
  const refs = memberships.docs.flatMap((doc) => {
    const classId: unknown = doc.get('classId');
    return typeof classId === 'string' && CLASS_ID.test(classId)
      && doc.ref.path === `classes/${classId}/classMemberships/${uid}`
      ? [db.collection('classes').doc(classId)] : [];
  });
  return refs.length ? (await db.getAll(...refs)).filter((doc) => doc.exists) : [];
}

export async function getClassDetails(db: Firestore, uid: string, classId: string) {
  const role = await getRole(db, uid);
  if (!CLASS_ID.test(classId)) throw unavailableClass();

  const ref = db.collection('classes').doc(classId);
  const members = ref.collection('classMemberships');
  if (role === 'student' && !(await members.doc(uid).get()).exists) throw unavailableClass();

  const classroom = await ref.get();
  if (!classroom.exists || (role === 'teacher' && classroom.get('teacherUid') !== uid)) {
    throw unavailableClass();
  }

  const result = { id: ref.id, name: classroom.get('name') as string };
  if (role === 'student') return result;

  const roster = await members.get();
  const profileRefs = roster.docs.map((doc) => db.collection('users').doc(doc.id));
  const profiles = profileRefs.length ? await db.getAll(...profileRefs) : [];
  const joinedAtByUid = new Map(
    roster.docs.map((doc) => {
      const joinedAt: unknown = doc.get('joinedAt');
      return [doc.id, joinedAt instanceof Timestamp ? joinedAt.toMillis() : 0];
    }),
  );

  const studentMembers: ClassStudentMember[] = profiles
    .filter((profile) => profile.exists && profile.get('role') === 'student')
    .map((profile) => {
      const nickname: unknown = profile.get('nickname');
      return {
        uid: profile.id,
        nickname: typeof nickname === 'string' && nickname ? nickname : '이름을 확인할 수 없는 학생',
        avatarId: parseAvatarId(profile.get('avatarId')),
        joinedAt: joinedAtByUid.get(profile.id) ?? 0,
      };
    })
    .sort((a, b) => a.nickname.localeCompare(b.nickname, 'ko') || a.uid.localeCompare(b.uid));

  const students = studentMembers.map((member) => member.nickname);
  return { ...result, code: classroom.get('code') as string, students, studentMembers };
}

export async function createClass(db: Firestore, uid: string, input: unknown) {
  const name = typeof input === 'string' ? input.trim() : '';
  if (!name || name.length > 40) {
    throw new ClassError(400, '학급 이름을 1자 이상 40자 이하로 적어 주세요.');
  }

  const classroom = db.collection('classes').doc();
  for (let attempt = 0; attempt < 8; attempt++) {
    const code = Array.from({ length: 6 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('');
    const reservation = db.collection('_classCodes').doc(code);
    const created = await db.runTransaction(async (transaction) => {
      requireRole(await getRole(db, uid, transaction), 'teacher');
      if ((await transaction.get(reservation)).exists) return false;

      transaction.create(reservation, { classId: classroom.id });
      transaction.create(classroom, { name, teacherUid: uid, code, createdAt: FieldValue.serverTimestamp() });
      return true;
    });
    if (created) return { id: classroom.id };
  }

  throw new ClassError(503, '참여 코드를 만들지 못했어요. 잠시 후 다시 시도해 주세요.');
}

export async function renameClass(db: Firestore, uid: string, classId: unknown, input: unknown) {
  if (typeof classId !== 'string' || !CLASS_ID.test(classId)) throw unavailableClass();
  const name = typeof input === 'string' ? input.trim() : '';
  if (!name || name.length > 40) {
    throw new ClassError(400, '학급 이름을 1자 이상 40자 이하로 적어 주세요.');
  }

  const classroomRef = db.collection('classes').doc(classId);
  await db.runTransaction(async (transaction) => {
    requireRole(await getRole(db, uid, transaction), 'teacher');
    const classroom = await transaction.get(classroomRef);
    if (!classroom.exists || classroom.get('teacherUid') !== uid) throw unavailableClass();
    transaction.update(classroomRef, {
      name,
      updatedAt: FieldValue.serverTimestamp(),
    });
  });
  return { id: classId, name };
}

export async function removeStudentFromClass(
  db: Firestore,
  uid: string,
  classId: unknown,
  studentUidInput: unknown,
) {
  if (typeof classId !== 'string' || !CLASS_ID.test(classId)) throw unavailableClass();
  const studentUid = typeof studentUidInput === 'string' ? studentUidInput.trim() : '';
  if (!studentUid || !/^[a-zA-Z0-9_-]{1,128}$/.test(studentUid)) {
    throw new ClassError(400, '학생 정보를 다시 확인해 주세요.');
  }

  const classRef = db.collection('classes').doc(classId);
  const memberRef = classRef.collection('classMemberships').doc(studentUid);
  const userRef = db.collection('users').doc(studentUid);

  await db.runTransaction(async (transaction) => {
    requireRole(await getRole(db, uid, transaction), 'teacher');
    const classroom = await transaction.get(classRef);
    if (!classroom.exists || classroom.get('teacherUid') !== uid) throw unavailableClass();

    const membership = await transaction.get(memberRef);
    if (!membership.exists) {
      throw new ClassError(404, '이 학급에 소속된 학생이 아니에요.');
    }

    const [chatShares, bookShares, recordShares, studentBooks, studentRecords] = await Promise.all([
      transaction.get(classRef.collection('classChatbotShares').where('ownerUid', '==', studentUid)),
      transaction.get(classRef.collection('classBookShares').where('ownerUid', '==', studentUid)),
      transaction.get(classRef.collection('classRecordShares').where('ownerUid', '==', studentUid)),
      transaction.get(userRef.collection('libraryBooks').where('sharedClassIds', 'array-contains', classId)),
      transaction.get(userRef.collection('libraryRecords').where('sharedClassIds', 'array-contains', classId)),
    ]);

    // 학생의 계정, 개인 서재, 독서 기록, 챗봇 원본, 대화 기록은 삭제하지 않고
    // 해당 학급 소속 및 학급 공유 연결만 해제합니다.
    transaction.delete(memberRef);
    for (const shareDoc of chatShares.docs) transaction.delete(shareDoc.ref);
    for (const shareDoc of bookShares.docs) transaction.delete(shareDoc.ref);
    for (const shareDoc of recordShares.docs) transaction.delete(shareDoc.ref);
    for (const bookDoc of studentBooks.docs) {
      transaction.update(bookDoc.ref, { sharedClassIds: FieldValue.arrayRemove(classId) });
    }
    for (const recordDoc of studentRecords.docs) {
      transaction.update(recordDoc.ref, { sharedClassIds: FieldValue.arrayRemove(classId) });
    }
  });
}

export async function joinClass(db: Firestore, uid: string, input: unknown) {
  const code = typeof input === 'string' ? input.trim().toUpperCase() : '';
  if (!/^[A-Z0-9]{6}$/.test(code)) {
    throw new ClassError(400, '영문과 숫자로 된 6자리 참여 코드를 적어 주세요.');
  }

  // Commit the attempt before looking up the code so failed guesses count too.
  const quota = db.collection('_classJoinLimits').doc(uid);
  await db.runTransaction(async (transaction) => {
    requireRole(await getRole(db, uid, transaction), 'student');
    const saved = await transaction.get(quota);
    const now = Date.now();
    const timestamps: number[] = (saved.get('timestamps') ?? [])
      .filter((timestamp: number) => timestamp > now - 60 * 60_000);
    if (timestamps.length >= 20 || timestamps.filter((time) => time > now - 60_000).length >= 5) {
      throw new ClassError(429, '참여 코드를 여러 번 입력했어요. 잠시 후 다시 시도해 주세요.');
    }
    transaction.set(quota, { timestamps: [...timestamps, now] });
  });

  return db.runTransaction(async (transaction) => {
    requireRole(await getRole(db, uid, transaction), 'student');
    const reservation = await transaction.get(db.collection('_classCodes').doc(code));
    if (!reservation.exists) {
      throw new ClassError(404, '참여 코드를 찾지 못했어요. 선생님께 받은 코드를 다시 확인해 주세요.');
    }

    const classId = reservation.get('classId') as string;
    const membership = db.collection('classes').doc(classId).collection('classMemberships').doc(uid);
    if ((await transaction.get(membership)).exists) return { id: classId, alreadyJoined: true };

    transaction.create(membership, { classId, studentUid: uid, joinedAt: FieldValue.serverTimestamp() });
    return { id: classId, alreadyJoined: false };
  });
}
