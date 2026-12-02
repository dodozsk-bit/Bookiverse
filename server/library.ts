import { CHARACTER_EMOJIS, DEFAULT_OPENING_MESSAGE, readCharacterProfile, validOpeningMessage } from '../src/types/characterProfile.ts';
import { checkOpeningForSave } from './trialChatServices.ts';
import { newestFirst, ownRecordView, records, recordShares, recordView } from './recordDocuments.ts';
import { createHash } from 'node:crypto';
import { FieldValue, type DocumentReference, type DocumentSnapshot, type Firestore, type Transaction } from 'firebase-admin/firestore';
import { CHARACTER_DRAFT_LIMITS } from '../src/types/chatbot.ts';
import type { BookInfo, ClassBookDetail, PersonalBookDetail } from '../src/types/library.ts';
import { checkClass, matchesOriginal } from './classChatbots.ts';
import { CLASS_ID, ClassError, getRole } from './classes.ts';
import { readBookSelection } from './bookSearch.ts';

const LEGACY = 'legacy_';
const LIMIT = 100;
const missing = () => new ClassError(404, '볼 수 있는 책이나 챗봇을 찾지 못했어요.');
const invalidBook = () => new ClassError(400, '책 제목과 작가 이름을 다시 확인해 주세요.');

const hash = (...values: string[]) => createHash('sha256').update(JSON.stringify(values)).digest('hex');
const normalize = (value: string) => value.normalize('NFKC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('ko');
const user = (db: Firestore, uid: string) => db.collection('users').doc(uid);
const books = (db: Firestore, uid: string) => user(db, uid).collection('libraryBooks');
const chatbotCollection = (db: Firestore) => db.collection('chatbots');
const shelfShares = (db: Firestore, classId: string) => db.collection('classes').doc(classId).collection('classBookShares');
const shareId = (uid: string, bookId: string) => hash(uid, bookId);

function id(value: unknown) {
  if (typeof value !== 'string' || !/^[a-zA-Z0-9_-]{1,136}$/.test(value) || /^__.*__$/.test(value)) throw missing();
  return value;
}

function plain(value: unknown, max: number, optional = false) {
  if (typeof value !== 'string' || value.length > max || (!optional && !value.trim())
    || [...value].some((character) => character.charCodeAt(0) < 32 && !'\t\n\r'.includes(character))) {
    throw invalidBook();
  }
  return value.trim();
}

function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw invalidBook();
  return value as Record<string, unknown>;
}

function info(doc: DocumentSnapshot): BookInfo {
  const isbn = doc.get('isbn') as string | undefined;
  return { title: doc.get('title') as string, author: doc.get('author') as string, ...(isbn ? { isbn } : {}) };
}

function legacyInfo(bot: DocumentSnapshot): BookInfo {
  return { title: bot.get('bookTitle') as string, author: '' };
}

function bookIdForBot(bot: DocumentSnapshot) {
  return (bot.get('libraryBookId') as string | undefined) ?? `${LEGACY}${bot.id}`;
}

async function linkedBots(db: Firestore, uid: string, bookId: string, tx: Transaction) {
  const query = chatbotCollection(db).where('libraryBookId', '==', bookId);
  const result: DocumentSnapshot[] = (await tx.get(query)).docs.filter((doc) => doc.get('ownerId') === uid);
  if (bookId.startsWith(LEGACY)) {
    const legacy = await tx.get(chatbotCollection(db).doc(id(bookId.slice(LEGACY.length))));
    if (legacy.exists && legacy.get('ownerId') === uid && bookIdForBot(legacy) === bookId
      && !result.some((bot) => bot.id === legacy.id)) result.push(legacy);
  }
  return result;
}

function selectedInfo(uid: string, raw: unknown) {
  const choice = object(raw);
  if (choice.kind === 'search') {
    const verified = readBookSelection(uid, choice.selection);
    return {
      source: 'search' as const,
      data: { title: verified.title, author: verified.author, ...(verified.isbn ? { isbn: verified.isbn } : {}) },
      key: verified.isbn ? hash('isbn', verified.isbn) : hash('search', verified.fingerprint),
      separate: false,
    };
  }
  if (choice.kind !== 'manual') throw invalidBook();
  const title = plain(choice.title, 200);
  const author = plain(choice.author ?? '', 200, true);
  return {
    source: 'manual' as const, data: { title, author },
    key: hash('manual', normalize(title), normalize(author)), separate: choice.separate === true,
  };
}

function writeBook(tx: Transaction, ref: DocumentReference, data: BookInfo, source: string, key?: string, sourceGroup?: string) {
  tx.create(ref, { ...data, source, ...(key ? { key } : {}), ...(sourceGroup ? { sourceGroup } : {}), normalizedTitle: normalize(data.title), addedAt: FieldValue.serverTimestamp(), sharedClassIds: [] });
  if (key) tx.set(ref.parent.parent!.collection('libraryBookKeys').doc(key), { bookId: ref.id });
}

export async function prepareBook(db: Firestore, uid: string, raw: unknown, tx: Transaction) {
  const choice = object(raw);
  const collection = books(db, uid);
  if (choice.kind === 'existing') {
    const ref = collection.doc(id(choice.id));
    const entry = await tx.get(ref);
    if (entry.exists) return { ref, data: info(entry), duplicate: true, commit: () => {} };
    const bots = await linkedBots(db, uid, ref.id, tx);
    if (!ref.id.startsWith(LEGACY) || !bots.length) throw missing();
    const data = legacyInfo(bots[0]);
    return { ref, data, duplicate: false, commit: () => writeBook(tx, ref, data, 'legacy') };
  }
  const selection = selectedInfo(uid, choice);
  const key = selection.separate ? undefined : selection.key;
  if (key) {
    const reservation = await tx.get(user(db, uid).collection('libraryBookKeys').doc(key));
    if (reservation.exists) {
      const ref = collection.doc(reservation.get('bookId'));
      const entry = await tx.get(ref);
      if (entry.exists) {
        if (choice.kind === 'manual' && !selection.data.author) {
          throw new ClassError(409, '제목이 같은 책이 있어요. 기존 책을 고르거나 다른 책으로 등록해 주세요.');
        }
        return { ref, data: info(entry), duplicate: true, commit: () => {} };
      }
    }
    if (choice.kind === 'manual' && !selection.data.author) {
      const candidates = await tx.get(collection.where('normalizedTitle', '==', normalize(selection.data.title)).limit(1));
      if (!candidates.empty) {
        throw new ClassError(409, '제목이 같은 책이 있어요. 기존 책을 고르거나 다른 책으로 등록해 주세요.');
      }
    }
  }
  const ref = collection.doc();
  return {
    ref, data: selection.data, duplicate: false,
    commit: () => writeBook(tx, ref, selection.data, selection.source, key),
  };
}

export async function prepareReflectionBook(db: Firestore, uid: string, original: DocumentSnapshot, tx: Transaction) {
  const owner = original.get('ownerId') as string;
  const originalId = bookIdForBot(original);
  if (owner === uid) return prepareBook(db, uid, { kind: 'existing', id: originalId }, tx);
  const source = await tx.get(books(db, owner).doc(originalId));
  const data = source.exists ? info(source) : legacyInfo(original);
  // ISBN identifies a verified edition. Without it, link only the exact source registration.
  const sourceGroup = (source.get('sourceGroup') as string | undefined) ?? hash(owner, originalId);
  const key = data.isbn ? hash('isbn', data.isbn) : hash('reflection', sourceGroup);
  const reservation = await tx.get(user(db, uid).collection('libraryBookKeys').doc(key));
  if (reservation.exists) {
    const ref = books(db, uid).doc(reservation.get('bookId'));
    const entry = await tx.get(ref);
    if (entry.exists) return { ref, data: info(entry), duplicate: true, commit: () => {} };
  }
  const ref = books(db, uid).doc();
  return {
    ref, data, duplicate: false,
    commit: () => writeBook(tx, ref, data, data.isbn ? 'search' : 'legacy', key, data.isbn ? undefined : sourceGroup),
  };
}

export async function registerBook(db: Firestore, uid: string, choice: unknown) {
  await getRole(db, uid);
  return db.runTransaction(async (tx) => {
    const book = await prepareBook(db, uid, choice, tx);
    book.commit();
    return { id: book.ref.id, duplicate: book.duplicate };
  });
}

export async function saveLinkedChatbot(db: Firestore, uid: string, raw: unknown) {
  const input = object(raw);
  const draft = object(input.draft);
  const fields = Object.fromEntries(Object.entries(CHARACTER_DRAFT_LIMITS).map(([key, max]) => [key, plain(draft[key], max)]));
  await getRole(db, uid);
  const ref = input.id == null ? chatbotCollection(db).doc() : chatbotCollection(db).doc(id(input.id));
  const profile = input.profile === undefined ? {} : object(input.profile);
  if (Object.keys(profile).some((key) => key !== 'avatarEmoji' && key !== 'openingMessage')
    || ('avatarEmoji' in profile && (typeof profile.avatarEmoji !== 'string' || !CHARACTER_EMOJIS.includes(profile.avatarEmoji)))
    || ('openingMessage' in profile && !validOpeningMessage(profile.openingMessage))) {
    throw new ClassError(400, '이모지와 첫인사를 다시 확인해 주세요.');
  }
  const fieldsForProfile = readCharacterProfile(profile);
  if (fieldsForProfile.openingMessage && fieldsForProfile.openingMessage !== DEFAULT_OPENING_MESSAGE) {
    const current = input.id == null ? null : await ref.get();
    if (current && (current.get('ownerId') !== uid || current.get('visibility') !== 'private')) throw missing();
    if (current?.get('openingMessage') !== fieldsForProfile.openingMessage) {
      await checkOpeningForSave(uid, fieldsForProfile.openingMessage);
    }
  }
  return db.runTransaction(async (tx) => {
    const current = input.id == null ? undefined : await tx.get(ref);
    if (current && (current.get('ownerId') !== uid || current.get('visibility') !== 'private')) throw missing();
    const choice = input.book ?? (current && current.get('bookTitle') === fields.bookTitle
      ? { kind: 'existing', id: bookIdForBot(current) }
      : { kind: 'manual', title: fields.bookTitle, author: '' });
    const book = await prepareBook(db, uid, choice, tx);
    book.commit();
    const values = { ...fields, ...fieldsForProfile, bookTitle: book.data.title, libraryBookId: book.ref.id, updatedAt: FieldValue.serverTimestamp() };
    if (current) tx.update(ref, values);
    else tx.create(ref, { ...values, ownerId: uid, visibility: 'private', createdAt: FieldValue.serverTimestamp() });
    return { id: ref.id, bookId: book.ref.id };
  });
}

export async function personalLibrary(db: Firestore, uid: string, bookId?: string): Promise<PersonalBookDetail[]> {
  await getRole(db, uid);
  const collection = books(db, uid);
  return db.runTransaction(async (tx) => {
    const docs = bookId === undefined ? (await tx.get(collection)).docs : [await tx.get(collection.doc(id(bookId)))];
    const bots = bookId === undefined
      ? (await tx.get(chatbotCollection(db).where('ownerId', '==', uid)
        .select('libraryBookId', 'bookTitle', 'characterName', 'avatarEmoji', 'createdAt'))).docs
      : await linkedBots(db, uid, bookId, tx);
    const grouped = new Map<string, PersonalBookDetail>();
    for (const entry of docs) {
      if (!entry.exists) continue;
      grouped.set(entry.id, {
        ...info(entry), id: entry.id, addedAt: entry.get('addedAt')?.toMillis() ?? 0,
        source: entry.get('source'), sharedClassIds: entry.get('sharedClassIds') ?? [], chatbotCount: 0, chatbots: [], records: [],
      });
    }
    for (const bot of bots) {
      const key = bookIdForBot(bot);
      if (!grouped.has(key) && key.startsWith(LEGACY)) {
        grouped.set(key, { ...legacyInfo(bot), id: key, addedAt: bot.get('createdAt')?.toMillis() ?? 0,
          source: 'legacy', sharedClassIds: [], chatbotCount: 0, chatbots: [], records: [] });
      }
      const item = grouped.get(key);
      if (item) {
        item.chatbots.push({ id: bot.id, characterName: bot.get('characterName'), ...readCharacterProfile({ avatarEmoji: bot.get('avatarEmoji') }) });
        item.chatbotCount++;
      }
    }
    if (bookId !== undefined) {
      const book = grouped.get(bookId);
      if (book) {
        const snapshot = await tx.get(records(db, uid).where('bookId', '==', bookId));
        book.records = newestFirst(snapshot.docs.map(ownRecordView));
      }
    }
    return [...grouped.values()].sort((a, b) => b.addedAt - a.addedAt || a.id.localeCompare(b.id));
  }, { readOnly: true });
}

export async function refineBook(db: Firestore, uid: string, rawId: unknown, token: unknown) {
  await getRole(db, uid);
  const ref = books(db, uid).doc(id(rawId));
  const selection = selectedInfo(uid, { kind: 'search', selection: token });
  await db.runTransaction(async (tx) => {
    const entry = await tx.get(ref);
    const bots = await linkedBots(db, uid, ref.id, tx);
    if (!entry.exists && (!ref.id.startsWith(LEGACY) || !bots.length)) throw missing();
    if (entry.get('source') === 'search') throw invalidBook();
    if (bots.length > 450) throw new ClassError(409, '연결된 챗봇이 너무 많아 도서 정보를 바꾸지 못했어요.');
    const reservations = user(db, uid).collection('libraryBookKeys');
    const keyRef = reservations.doc(selection.key);
    const reservation = await tx.get(keyRef);
    if (reservation.exists && reservation.get('bookId') !== ref.id) {
      throw new ClassError(409, '이미 이 판본이 서재에 있어요. 챗봇 수정 화면에서 기존 책을 선택해 주세요.');
    }
    const previousKey = entry.get('key') as string | undefined;
    if (previousKey && previousKey !== selection.key) tx.delete(reservations.doc(previousKey));
    if (entry.exists) {
      tx.update(ref, { ...selection.data, key: selection.key, source: 'search', normalizedTitle: normalize(selection.data.title) });
      tx.set(keyRef, { bookId: ref.id });
    } else writeBook(tx, ref, selection.data, 'search', selection.key);
    for (const bot of bots) tx.update(bot.ref, { libraryBookId: ref.id, bookTitle: selection.data.title });
  });
}

export async function deleteBook(db: Firestore, uid: string, rawId: unknown) {
  await getRole(db, uid);
  const ref = books(db, uid).doc(id(rawId));
  await db.runTransaction(async (tx) => {
    const entry = await tx.get(ref);
    if ((await linkedBots(db, uid, ref.id, tx)).length) {
      throw new ClassError(409, '이 책에 연결된 챗봇이 있어 삭제할 수 없어요. 챗봇에서 책을 먼저 바꿔 주세요.');
    }
    if (!(await tx.get(records(db, uid).where('bookId', '==', ref.id).limit(1))).empty) {
      throw new ClassError(409, '이 책에 쓰인 독서 기록이나 해석 탐색 기록이 있어 삭제할 수 없어요.');
    }
    if (!entry.exists) return;
    for (const classId of entry.get('sharedClassIds') as string[]) tx.delete(shelfShares(db, classId).doc(shareId(uid, ref.id)));
    const key = entry.get('key');
    if (key) tx.delete(user(db, uid).collection('libraryBookKeys').doc(key));
    tx.delete(ref);
  });
}

function classes(value: unknown): string[] {
  if (!Array.isArray(value) || value.length > LIMIT || !value.every((item) => typeof item === 'string' && CLASS_ID.test(item))) {
    throw new ClassError(400, '공유할 학급을 다시 확인해 주세요.');
  }
  return [...new Set(value)];
}

export async function shareBook(db: Firestore, uid: string, rawId: unknown, add: unknown, remove: unknown) {
  const ref = books(db, uid).doc(id(rawId));
  const additions = classes(add);
  const removals = classes(remove);
  if (additions.some((item) => removals.includes(item))) throw invalidBook();
  await db.runTransaction(async (tx) => {
    if (await getRole(db, uid, tx) !== 'student') throw new ClassError(403, '학생 계정으로 책을 공유해 주세요.');
    const entry = await tx.get(ref);
    const legacy = entry.exists ? undefined : await prepareBook(db, uid, { kind: 'existing', id: ref.id }, tx);
    await Promise.all(additions.map((classId) => checkClass(db, uid, classId, 'student', tx)));
    const active = new Set((entry.get('sharedClassIds') ?? []) as string[]);
    for (const classId of additions) active.add(classId);
    for (const classId of removals) active.delete(classId);
    if (active.size > LIMIT) throw new ClassError(400, '한 책은 최대 100개 학급에 공유할 수 있어요.');
    legacy?.commit();
    for (const classId of additions) {
      if (!(entry.get('sharedClassIds') as string[] | undefined)?.includes(classId)) {
        tx.set(shelfShares(db, classId).doc(shareId(uid, ref.id)), { ownerUid: uid, bookId: ref.id, sharedAt: FieldValue.serverTimestamp() });
      }
    }
    for (const classId of removals) tx.delete(shelfShares(db, classId).doc(shareId(uid, ref.id)));
    tx.update(ref, { sharedClassIds: [...active] });
  });
}

export async function removeBookShare(db: Firestore, uid: string, classId: string, rawShareId: unknown) {
  const relationId = id(rawShareId);
  await db.runTransaction(async (tx) => {
    if (await getRole(db, uid, tx) !== 'teacher') throw missing();
    await checkClass(db, uid, classId, 'teacher', tx);
    const relation = await tx.get(shelfShares(db, classId).doc(relationId));
    if (!relation.exists) return;
    const ref = books(db, relation.get('ownerUid')).doc(relation.get('bookId'));
    const entry = await tx.get(ref);
    if (entry.exists) tx.update(ref, { sharedClassIds: FieldValue.arrayRemove(classId) });
    tx.delete(relation.ref);
  });
}

async function readBatch(refs: DocumentReference[], fieldMask: string[], tx: Transaction) {
  const unique = [...new Map(refs.map((ref) => [ref.path, ref])).values()];
  const result = new Map<string, DocumentSnapshot>();
  for (let offset = 0; offset < unique.length; offset += LIMIT) {
    const docs = await tx.getAll(...unique.slice(offset, offset + LIMIT), { fieldMask });
    for (const doc of docs) if (doc.exists) result.set(doc.ref.path, doc);
  }
  return result;
}

export async function classLibrary(db: Firestore, uid: string, classId: string, detailId?: string): Promise<ClassBookDetail[]> {
  return db.runTransaction(async (tx) => {
    const role = await getRole(db, uid, tx);
    const chatShares = await checkClass(db, uid, classId, role, tx);
    const [explicit, shared, sharedRecords] = await Promise.all([
      tx.get(shelfShares(db, classId)), tx.get(chatShares), tx.get(recordShares(db, classId)),
    ]);
    const classRef = chatShares.parent!;
    const owners = [...new Set([...explicit.docs, ...shared.docs, ...sharedRecords.docs].map((row) => row.get('ownerUid') as string))];
    const [originals, members, profiles] = await Promise.all([
      readBatch(shared.docs.map((row) => chatbotCollection(db).doc(row.id)), [
        'ownerId', 'visibility', 'createdAt', 'libraryBookId', 'bookTitle', 'characterName', 'avatarEmoji',
      ], tx),
      readBatch(owners.map((owner) => classRef.collection('classMemberships').doc(owner)), ['studentUid'], tx),
      readBatch(owners.map((owner) => user(db, owner)), ['nickname', 'role', 'uid'], tx),
    ]);
    function eligible(owner: string) {
      const profile = profiles.get(user(db, owner).path);
      return profile?.get('role') === 'student' && profile.get('uid') === owner
        && members.get(classRef.collection('classMemberships').doc(owner).path)?.get('studentUid') === owner;
    }
    const nickname = (owner: string) => (profiles.get(user(db, owner).path)?.get('nickname') as string) || '학급 친구';
    const validBots = shared.docs.flatMap((row) => {
      const bot = originals.get(chatbotCollection(db).doc(row.id).path);
      return bot && matchesOriginal(row, bot) && eligible(row.get('ownerUid')) ? [bot] : [];
    });
    const recordLinks = sharedRecords.docs.filter((row) => eligible(row.get('ownerUid')));
    const recordRef = (row: DocumentSnapshot) => records(db, row.get('ownerUid')).doc(row.get('recordId'));
    const recordHeads = await readBatch(recordLinks.map(recordRef), ['bookId', 'sharedClassIds'], tx);
    const visibleRecords = recordLinks.flatMap((row) => {
      const ref = recordRef(row);
      const record = recordHeads.get(ref.path);
      return record?.get('bookId') === row.get('bookId') && record?.get('sharedClassIds')?.includes(classId)
        ? [{ row, ref }] : [];
    });
    const entries = await readBatch([
      ...explicit.docs.filter((row) => eligible(row.get('ownerUid'))).map((row) => books(db, row.get('ownerUid')).doc(row.get('bookId'))),
      ...validBots.map((bot) => books(db, bot.get('ownerId')).doc(bookIdForBot(bot))),
      ...visibleRecords.map(({ row }) => books(db, row.get('ownerUid')).doc(row.get('bookId'))),
    ], ['title', 'author', 'isbn', 'sharedClassIds', 'sourceGroup'], tx);
    const grouped = new Map<string, { book: ClassBookDetail; owners: Set<string> }>();

    function group(owner: string, bookId: string, data: BookInfo, entry?: DocumentSnapshot) {
      const groupId = data.isbn ? `isbn_${data.isbn}` : `book_${entry?.get('sourceGroup') ?? hash(owner, bookId)}`;
      let item = grouped.get(groupId);
      if (!item) {
        item = { book: { ...data, id: groupId, friendCount: 0, chatbotCount: 0, friends: [], chatbots: [], records: [],
          ...(role === 'teacher' ? { removableShares: [] } : {}) }, owners: new Set() };
        grouped.set(groupId, item);
      }
      if (!item.owners.has(owner)) {
        item.owners.add(owner);
        item.book.friends.push(nickname(owner));
        item.book.friendCount++;
      }
      return item.book;
    }

    for (const row of explicit.docs) {
      const owner = row.get('ownerUid') as string;
      const bookId = row.get('bookId') as string;
      const entry = entries.get(books(db, owner).doc(bookId).path);
      if (!eligible(owner) || !entry?.get('sharedClassIds')?.includes(classId)) continue;
      group(owner, bookId, info(entry), entry).removableShares?.push({ id: row.id, nickname: nickname(owner) });
    }
    for (const bot of validBots) {
      const owner = bot.get('ownerId') as string;
      const bookId = bookIdForBot(bot);
      const entry = entries.get(books(db, owner).doc(bookId).path);
      if (!entry && !bookId.startsWith(LEGACY)) continue;
      const item = group(owner, bookId, entry ? info(entry) : legacyInfo(bot), entry);
      item.chatbots.push({ id: bot.id, bookTitle: bot.get('bookTitle'), characterName: bot.get('characterName'), ...readCharacterProfile({ avatarEmoji: bot.get('avatarEmoji') }), creatorNickname: nickname(owner) });
      item.chatbotCount++;
    }
    const details = [];
    for (const { row, ref } of visibleRecords) {
      const owner = row.get('ownerUid') as string;
      const bookId = row.get('bookId') as string;
      const entry = entries.get(books(db, owner).doc(bookId).path);
      if (!entry) continue;
      const book = group(owner, bookId, info(entry), entry);
      if (book.id === detailId) details.push({ ref, owner, book });
    }
    const contents = await readBatch(details.map(({ ref }) => ref),
      ['kind', 'answers', 'rating', 'characterName', 'creatorNickname', 'createdAt', 'updatedAt'], tx);
    for (const { ref, owner, book } of details) {
      const record = contents.get(ref.path);
      if (record) book.records.push({ ...recordView(record, false), id: hash(owner, record.id), nickname: nickname(owner) });
    }
    for (const { book } of grouped.values()) newestFirst(book.records);
    return [...grouped.values()].map(({ book }) => book).sort((a, b) => a.title.localeCompare(b.title, 'ko'));
  }, { readOnly: true });
}
