import type { DocumentSnapshot, Firestore } from 'firebase-admin/firestore';
import type { OwnReadingRecord, ReadingRecord } from '../src/types/records.ts';

export const records = (db: Firestore, uid: string) => db.collection('users').doc(uid).collection('libraryRecords');
export const recordShares = (db: Firestore, classId: string) =>
  db.collection('classes').doc(classId).collection('classRecordShares');

export function recordView(doc: DocumentSnapshot, includeClass = true): ReadingRecord {
  const kind = doc.get('kind') as ReadingRecord['kind'];
  return {
    id: doc.id,
    kind,
    answers: doc.get('answers'),
    ...(doc.get('rating') != null ? { rating: doc.get('rating') } : {}),
    ...(kind === 'reflection' ? {
      characterName: doc.get('characterName'), creatorNickname: doc.get('creatorNickname'),
      ...(includeClass ? { className: doc.get('className') } : {}),
    } : {}),
    createdAt: doc.get('createdAt').toMillis(),
    updatedAt: doc.get('updatedAt').toMillis(),
  };
}

export function ownRecordView(doc: DocumentSnapshot): OwnReadingRecord {
  return {
    ...recordView(doc),
    bookId: doc.get('bookId'),
    sharedClassIds: doc.get('sharedClassIds') ?? [],
    ...(doc.get('kind') === 'reflection' ? { chatbotId: doc.get('chatbotId'), classId: doc.get('classId') } : {}),
  };
}

export function newestFirst<T extends ReadingRecord>(items: T[]) {
  return items.sort((a, b) => b.createdAt - a.createdAt || a.id.localeCompare(b.id));
}

export function isRecordVisibleToClass(doc: DocumentSnapshot, classId: string): boolean {
  const sourceClassId = doc.get('classId');
  return doc.get('kind') !== 'reflection' || !sourceClassId || sourceClassId === classId;
}

export function teacherRecordView(doc: DocumentSnapshot, classId: string) {
  const record = ownRecordView(doc);
  const isSharedInClass = record.sharedClassIds.includes(classId);
  return {
    ...record,
    sharedClassIds: isSharedInClass ? [classId] : [],
    isSharedInClass,
    sharedClassCount: record.sharedClassIds.length,
  };
}
