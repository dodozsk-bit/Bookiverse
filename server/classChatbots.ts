import { readCharacterProfile } from '../src/types/characterProfile.ts';
import { FieldValue, Timestamp, type DocumentSnapshot, type Firestore, type Transaction } from 'firebase-admin/firestore';
import {
  CHARACTER_DRAFT_LIMITS,
  type ChatbotSharingStatus,
  type SharedChatbotCard,
  type SharedChatbotInterpretation,
} from '../src/types/chatbot.ts';
import { CLASS_ID, ClassError, getRole, listClasses, unavailableClass } from './classes.ts';

function unavailableChatbot() {
  return new ClassError(404, '이 학급에서 볼 수 있는 챗봇을 찾지 못했어요.');
}

function chatbotRef(db: Firestore, id: unknown) {
  if (typeof id !== 'string' || !/^[a-zA-Z0-9_-]{1,128}$/.test(id) || /^__.*__$/.test(id)) {
    throw unavailableChatbot();
  }
  return db.collection('chatbots').doc(id);
}

export async function checkClass(db: Firestore, uid: string, id: unknown, role: string, transaction?: Transaction) {
  if (typeof id !== 'string' || !CLASS_ID.test(id)) throw unavailableClass();
  const ref = db.collection('classes').doc(id);
  const membership = ref.collection('classMemberships').doc(uid);
  const classroom = await (transaction ? transaction.get(ref) : ref.get());
  if (!classroom.exists) throw unavailableClass();
  if (role === 'teacher') {
    if (classroom.get('teacherUid') !== uid) throw unavailableClass();
  } else {
    const member = await (transaction ? transaction.get(membership) : membership.get());
    if (!member.exists) throw unavailableClass();
  }
  return ref.collection('classChatbotShares');
}

export function matchesOriginal(share: DocumentSnapshot, original: DocumentSnapshot) {
  const createdAt: unknown = original.get('createdAt');
  const sharedCreation: unknown = share.get('chatbotCreatedAt');
  return share.exists && original.exists && original.get('visibility') === 'private'
    && share.get('ownerUid') === original.get('ownerId')
    && createdAt instanceof Timestamp && sharedCreation instanceof Timestamp && createdAt.isEqual(sharedCreation);
}

function card(original: DocumentSnapshot, profile: DocumentSnapshot): SharedChatbotCard {
  const nickname: unknown = profile.get('nickname');
  return {
    id: original.id,
    bookTitle: original.get('bookTitle') as string,
    characterName: original.get('characterName') as string,
    ...readCharacterProfile({ avatarEmoji: original.get('avatarEmoji') }),
    creatorNickname: typeof nickname === 'string' && nickname.trim() ? nickname : '학급 친구',
  };
}

async function batchRead(db: Firestore, refs: FirebaseFirestore.DocumentReference[]) {
  const snapshots = new Map<string, DocumentSnapshot>();
  for (let offset = 0; offset < refs.length; offset += 100) {
    for (const snapshot of await db.getAll(...refs.slice(offset, offset + 100))) {
      snapshots.set(snapshot.id, snapshot);
    }
  }
  return snapshots;
}

export async function listClassChatbots(db: Firestore, uid: string, classId: unknown) {
  const role = await getRole(db, uid);
  const shares = await checkClass(db, uid, classId, role);
  const links = (await shares.get()).docs;
  const originals = await batchRead(db, links.map((link) => chatbotRef(db, link.id)));
  const visible = links.filter((link) => matchesOriginal(link, originals.get(link.id)!));
  const profiles = await batchRead(db, [...new Set(visible.map((link) => link.get('ownerUid') as string))]
    .map((owner) => db.collection('users').doc(owner)));
  return visible.map((link) => card(originals.get(link.id)!, profiles.get(link.get('ownerUid'))!));
}

export async function readSharedOriginal(db: Firestore, uid: string, classId: unknown, chatbotId: unknown,
  transaction: Transaction, role: 'student' | 'teacher') {
  const originalRef = chatbotRef(db, chatbotId);
  const shares = await checkClass(db, uid, classId, role, transaction);
  const [share, original] = await transaction.getAll(shares.doc(originalRef.id), originalRef);
  if (!matchesOriginal(share, original)) throw unavailableChatbot();
  return { original, classroom: shares.parent! };
}

async function readShared(db: Firestore, uid: string, classId: unknown, chatbotId: unknown, includeProfile: boolean) {
  return db.runTransaction(async (transaction) => {
    const role = await getRole(db, uid, transaction);
    const { original } = await readSharedOriginal(db, uid, classId, chatbotId, transaction, role);
    const profile = includeProfile
      ? await transaction.get(db.collection('users').doc(original.get('ownerId')))
      : undefined;
    return { original, profile };
  }, { readOnly: true });
}

export async function getSharedChatbot(db: Firestore, uid: string, classId: unknown, chatbotId: unknown, interpretation: boolean) {
  const { original, profile } = await readShared(db, uid, classId, chatbotId, true);
  const summary = card(original, profile!);
  if (!interpretation) return summary;
  const draft = Object.fromEntries(Object.keys(CHARACTER_DRAFT_LIMITS).flatMap((key) => {
    const value: unknown = original.get(key);
    return typeof value === 'string' ? [[key, value]] : [];
  }));
  return { card: summary, draft } satisfies SharedChatbotInterpretation;
}

export async function readSharedChatbotForChat(db: Firestore, uid: string, classId: string, chatbotId: string) {
  const { original } = await readShared(db, uid, classId, chatbotId, false);
  return original.data()!;
}

export async function getSharingStatus(db: Firestore, uid: string): Promise<ChatbotSharingStatus> {
  if (await getRole(db, uid) !== 'student') throw new ClassError(403, '학생 계정으로 챗봇을 공유해 주세요.');
  const classes = await listClasses(db, uid);
  const byChatbot: Record<string, string[]> = Object.create(null);
  const originals = await db.collection('chatbots').where('ownerId', '==', uid).get();
  const owned = new Map(originals.docs.map((original) => [original.id, original]));

  await Promise.all(classes.map(async ({ id }) => {
    const shares = await checkClass(db, uid, id, 'student');
    const links = await shares.where('ownerUid', '==', uid).get();
    for (const link of links.docs) {
      const original = owned.get(link.id);
      if (original && matchesOriginal(link, original)) (byChatbot[link.id] ??= []).push(id);
    }
  }));
  return { classes, byChatbot };
}

function classIds(value: unknown): string[] {
  if (!Array.isArray(value) || value.length > 100
    || !value.every((id) => typeof id === 'string' && CLASS_ID.test(id))) {
    throw new ClassError(400, '공유할 학급을 다시 확인해 주세요.');
  }
  return [...new Set(value)];
}

export async function updateChatbotSharing(db: Firestore, uid: string, chatbotId: unknown, add: unknown, remove: unknown) {
  const originalRef = chatbotRef(db, chatbotId);
  const additions = classIds(add);
  const removals = classIds(remove);
  if (additions.some((id) => removals.includes(id))) throw new ClassError(400, '공유할 학급을 다시 확인해 주세요.');

  await db.runTransaction(async (transaction) => {
    const role = await getRole(db, uid, transaction);
    if (role !== 'student') throw new ClassError(403, '학생 계정으로 챗봇을 공유해 주세요.');
    const original = await transaction.get(originalRef);
    const createdAt: unknown = original.get('createdAt');
    if (original.get('ownerId') !== uid || original.get('visibility') !== 'private' || !(createdAt instanceof Timestamp)) {
      throw unavailableChatbot();
    }

    const ids = [...additions, ...removals];
    if (!ids.length) return;
    const refs = await Promise.all(ids.map(async (id) =>
      (await checkClass(db, uid, id, role, transaction)).doc(originalRef.id)));
    const links = await transaction.getAll(...refs);
    for (const [index, link] of links.entries()) {
      if (index < additions.length) {
        if (!matchesOriginal(link, original)) {
          transaction.set(link.ref, { ownerUid: uid, chatbotCreatedAt: createdAt, sharedAt: FieldValue.serverTimestamp() });
        }
      } else if (matchesOriginal(link, original)) {
        transaction.delete(link.ref);
      }
    }
  });
}

export async function removeClassChatbot(db: Firestore, uid: string, classId: unknown, chatbotId: unknown) {
  const original = chatbotRef(db, chatbotId);
  await db.runTransaction(async (transaction) => {
    if (await getRole(db, uid, transaction) !== 'teacher') throw unavailableClass();
    const shares = await checkClass(db, uid, classId, 'teacher', transaction);
    transaction.delete(shares.doc(original.id));
  });
}
