import { createHash } from 'node:crypto';
import { FieldValue, type Firestore, type Transaction } from 'firebase-admin/firestore';
import { RECORD_FIELDS, RECORD_TEXT_LIMIT, type RecordAnswers, type RecordKind } from '../src/types/records.ts';
import { checkClass, readSharedOriginal } from './classChatbots.ts';
import { CLASS_ID, ClassError, getRole, unavailableClass } from './classes.ts';
import { prepareBook, prepareReflectionBook } from './library.ts';
import { isRecordVisibleToClass, newestFirst, ownRecordView, records, recordShares, recordView } from './recordDocuments.ts';

const invalid = () => new ClassError(400, '기록 내용을 다시 확인해 주세요.');
const missing = () => new ClassError(404, '볼 수 있는 기록을 찾지 못했어요.');
const shareId = (uid: string, id: string) => createHash('sha256').update(JSON.stringify([uid, id])).digest('hex');

function validId(raw: unknown) {
  if (typeof raw !== 'string' || !/^[a-zA-Z0-9_-]{1,128}$/.test(raw) || /^__.*__$/.test(raw)) throw missing();
  return raw;
}

async function student(db: Firestore, uid: string, tx: Transaction) {
  if (await getRole(db, uid, tx) !== 'student') throw new ClassError(403, '학생 계정에서 기록을 작성할 수 있어요.');
}

function content(kind: RecordKind, body: Record<string, unknown>) {
  if (!body.answers || typeof body.answers !== 'object' || Array.isArray(body.answers)) throw invalid();
  const input = body.answers as Record<string, unknown>;
  const results: RecordAnswers = {};
  for (const { name } of RECORD_FIELDS[kind]) {
    const value = input[name] ?? '';
    if (typeof value !== 'string' || value.length > RECORD_TEXT_LIMIT
      || [...value].some((character) => character.charCodeAt(0) < 32 && !'\t\r\n'.includes(character))) throw invalid();
    if (value.trim()) results[name] = value.trim();
  }
  if (!Object.keys(results).length) throw new ClassError(400, '생각을 한 가지 이상 적어 주세요.');
  const rating = body.rating ?? null;
  if (rating !== null && (kind !== 'reading' || typeof rating !== 'number'
    || !Number.isInteger(rating) || rating < 1 || rating > 5)) throw invalid();
  const values = body.sharedClassIds ?? [];
  if (!Array.isArray(values) || values.length > 100 || values.some((id) => typeof id !== 'string' || !CLASS_ID.test(id))) {
    throw new ClassError(400, '공유할 학급을 다시 확인해 주세요.');
  }
  return { answers: results, rating, sharedClassIds: [...new Set(values)] as string[] };
}

async function reflectionSource(db: Firestore, uid: string, classId: unknown, chatbotId: unknown, tx: Transaction) {
  const { original, classroom } = await readSharedOriginal(db, uid, classId, chatbotId, tx, 'student');
  const owner = original.get('ownerId') as string;
  const [book, classDoc, member, profile] = await Promise.all([
    prepareReflectionBook(db, uid, original, tx), tx.get(classroom),
    tx.get(classroom.collection('classMemberships').doc(owner)), tx.get(db.collection('users').doc(owner)),
  ]);
  if (member.get('studentUid') !== owner || profile.get('role') !== 'student') throw missing();
  return {
    book,
    context: {
      classId: classroom.id, chatbotId: original.id, className: classDoc.get('name') as string,
      characterName: original.get('characterName') as string,
      creatorNickname: (profile.get('nickname') as string) || '학급 친구',
    },
  };
}

export async function getReflectionContext(db: Firestore, uid: string, classId: unknown, chatbotId: unknown) {
  return db.runTransaction(async (tx) => {
    await student(db, uid, tx);
    const { book, context } = await reflectionSource(db, uid, classId, chatbotId, tx);
    return { bookTitle: book.data.title, needsBook: !book.duplicate, className: context.className };
  }, { readOnly: true });
}

async function prepareMutation(db: Firestore, uid: string, tx: Transaction) {
  const ref = db.collection('_libraryRecordLimits').doc(uid);
  const saved = await tx.get(ref);
  const now = Date.now();
  const times = ((saved.get('times') ?? []) as number[]).filter((time) => time > now - 3_600_000);
  if (times.length >= 150 || times.filter((time) => time > now - 60_000).length >= 30) {
    throw new ClassError(429, '기록을 여러 번 바꿨어요. 잠시 후 다시 시도해 주세요.');
  }
  return () => tx.set(ref, { times: [...times, now] });
}

export async function saveRecord(db: Firestore, uid: string, body: Record<string, unknown>, update: boolean) {
  const ref = records(db, uid).doc(validId(body.recordId));
  return db.runTransaction(async (tx) => {
    await student(db, uid, tx);
    const existing = await tx.get(ref);
    if (existing.exists && !update) return { id: ref.id, bookId: existing.get('bookId') as string };
    if (!existing.exists && update) throw missing();
    const kind: unknown = update ? existing.get('kind') : body.kind;
    if (kind !== 'reading' && kind !== 'reflection') throw invalid();
    const values = content(kind, body);
    const reserve = await prepareMutation(db, uid, tx);
    await Promise.all(values.sharedClassIds.map((id) => checkClass(db, uid, id, 'student', tx)));

    let bookId = existing.get('bookId') as string;
    let context: Awaited<ReturnType<typeof reflectionSource>>['context'] | undefined;
    if (!update) {
      if (kind === 'reflection') {
        const source = await reflectionSource(db, uid, body.classId, body.chatbotId, tx);
        if (!source.book.duplicate && body.confirmBook !== true) {
          throw new ClassError(409, '이 책을 나의 서재에 함께 등록하는 데 동의해 주세요.');
        }
        bookId = source.book.ref.id;
        context = source.context;
        source.book.commit();
      } else {
        const book = await prepareBook(db, uid, { kind: 'existing', id: body.bookId }, tx);
        bookId = book.ref.id;
        book.commit();
      }
    }

    const previous = (existing.get('sharedClassIds') ?? []) as string[];
    for (const id of previous) {
      if (!values.sharedClassIds.includes(id)) tx.delete(recordShares(db, id).doc(shareId(uid, ref.id)));
    }
    for (const id of values.sharedClassIds) {
      if (!previous.includes(id)) {
        tx.create(recordShares(db, id).doc(shareId(uid, ref.id)), { ownerUid: uid, recordId: ref.id, bookId });
      }
    }
    const fields = { ...values, updatedAt: FieldValue.serverTimestamp() };
    if (update) tx.update(ref, fields);
    else tx.create(ref, { ...fields, ...context, bookId, kind, createdAt: FieldValue.serverTimestamp() });
    reserve();
    return { id: ref.id, bookId };
  });
}

export async function deleteRecord(db: Firestore, uid: string, id: unknown) {
  const ref = records(db, uid).doc(validId(id));
  await db.runTransaction(async (tx) => {
    await student(db, uid, tx);
    const existing = await tx.get(ref);
    if (!existing.exists) throw missing();
    const reserve = await prepareMutation(db, uid, tx);
    for (const classId of existing.get('sharedClassIds') as string[]) {
      tx.delete(recordShares(db, classId).doc(shareId(uid, ref.id)));
    }
    tx.delete(ref);
    reserve();
  });
}

export async function readOwnRecord(db: Firestore, uid: string, id: unknown) {
  await getRole(db, uid);
  const snapshot = await records(db, uid).doc(validId(id)).get();
  if (!snapshot.exists) throw missing();
  return ownRecordView(snapshot);
}

export async function listStudentRecords(db: Firestore, uid: string, classId: unknown, rawStudent: unknown) {
  return db.runTransaction(async (tx) => {
    if (await getRole(db, uid, tx) !== 'teacher') throw unavailableClass();
    const classRef = (await checkClass(db, uid, classId, 'teacher', tx)).parent!;
    const studentUid = validId(rawStudent);
    const profileRef = db.collection('users').doc(studentUid);
    const [member, profile] = await tx.getAll(classRef.collection('classMemberships').doc(studentUid), profileRef);
    if (member.get('studentUid') !== studentUid || profile.get('role') !== 'student') throw missing();
    const snapshot = await tx.get(records(db, studentUid));
    const visible = snapshot.docs.filter((doc) => isRecordVisibleToClass(doc, classRef.id));
    const bookIds = [...new Set(visible.map((doc) => doc.get('bookId') as string))];
    const titles = new Map<string, string>();
    for (let offset = 0; offset < bookIds.length; offset += 100) {
      const refs = bookIds.slice(offset, offset + 100).map((id) => profileRef.collection('libraryBooks').doc(id));
      for (const book of await tx.getAll(...refs, { fieldMask: ['title'] })) {
        if (book.exists) titles.set(book.id, book.get('title'));
      }
    }
    return {
      nickname: profile.get('nickname') as string,
      records: newestFirst(visible.map((doc) => ({
        ...recordView(doc), bookId: doc.get('bookId') as string, bookTitle: titles.get(doc.get('bookId')) ?? '',
      }))),
    };
  }, { readOnly: true });
}
