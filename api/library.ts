import { deleteRecord, getReflectionContext, listStudentRecords, readOwnRecord, saveRecord } from '../server/readingRecords.ts';
import { getFirestore } from 'firebase-admin/firestore';
import { lookupBookCovers, reserveBookCovers, reserveBookSearch, searchBooks } from '../server/bookSearch.ts';
import { ClassError } from '../server/classes.ts';
import { firebaseApp, verifiedUid } from '../server/firebaseAdmin.ts';
import { classLibrary, deleteBook, personalLibrary, refineBook, registerBook, removeBookShare, saveLinkedChatbot, shareBook } from '../server/library.ts';

function json(value: unknown, status = 200) {
  return Response.json(value, { status, headers: { 'Cache-Control': 'no-store' } });
}

export default {
  async fetch(request: Request) {
    try {
      if (request.method !== 'GET' && request.method !== 'POST') return json({ error: '지원하지 않는 요청이에요.' }, 405);
      const uid = await verifiedUid(request, (message) => new ClassError(401, message));
      const db = getFirestore(firebaseApp());
      if (request.method === 'GET') {
        const params = new URL(request.url).searchParams;
        if (params.get('action') === 'covers') {
          if (params.getAll('isbns').length !== 1) throw new ClassError(400, '책의 ISBN을 확인해 주세요.');
          return json(await lookupBookCovers(params.get('isbns'), (count) => reserveBookCovers(db, uid, count)));
        }
        if (params.get('action') === 'search') return json(await searchBooks(uid, params, () => reserveBookSearch(db, uid)));
        const classId = params.get('classId');
        if (params.get('action') === 'reflectionContext') {
          return json(await getReflectionContext(db, uid, classId, params.get('chatbotId')));
        }
        if (params.get('action') === 'record') return json(await readOwnRecord(db, uid, params.get('recordId')));
        if (params.get('action') === 'studentRecords') {
          return json(await listStudentRecords(db, uid, classId, params.get('studentUid')));
        }
        const bookId = params.get('bookId');
        if (classId !== null) {
          const books = await classLibrary(db, uid, classId, bookId ?? undefined);
          if (bookId !== null) {
            const book = books.find(({ id }) => id === bookId);
            if (!book) throw new ClassError(404, '이 학급에서 볼 수 있는 책을 찾지 못했어요.');
            return json(book);
          }
          return json(books.map(({ id, title, author, isbn, friendCount, chatbotCount }) =>
            ({ id, title, author, isbn, friendCount, chatbotCount })));
        }
        const books = await personalLibrary(db, uid, bookId ?? undefined);
        if (bookId !== null) {
          if (!books.length) throw new ClassError(404, '나의 서재에서 이 책을 찾지 못했어요.');
          return json(books[0]);
        }
        return json(books.map(({ id, title, author, isbn, addedAt, source, sharedClassIds, chatbotCount }) =>
          ({ id, title, author, isbn, addedAt, source, sharedClassIds, chatbotCount })));
      }

      if (Number(request.headers.get('content-length')) > 24_000) return json({ error: '요청이 너무 길어요.' }, 413);
      const reader = request.body?.getReader();
      const decoder = new TextDecoder();
      let bodyText = '';
      let size = 0;
      if (reader) {
        for (;;) {
          const part = await reader.read();
          if (part.done) break;
          size += part.value.byteLength;
          if (size > 24_000) {
            void reader.cancel().catch(() => {});
            return json({ error: '요청이 너무 길어요.' }, 413);
          }
          bodyText += decoder.decode(part.value, { stream: true });
        }
      }
      let body;
      try { body = JSON.parse(bodyText + decoder.decode()) as Record<string, unknown> | null; }
      catch { return json({ error: '서재 요청을 확인할 수 없어요.' }, 400); }
      if (body?.action === 'createRecord' || body?.action === 'updateRecord') {
        return json(await saveRecord(db, uid, body, body.action === 'updateRecord'));
      }
      if (body?.action === 'deleteRecord') {
        await deleteRecord(db, uid, body.recordId);
        return json({ ok: true });
      }
      if (body?.action === 'register') return json(await registerBook(db, uid, body.book));
      if (body?.action === 'saveChatbot') return json(await saveLinkedChatbot(db, uid, body));
      if (body?.action === 'refine') await refineBook(db, uid, body.bookId, body.selection);
      else if (body?.action === 'delete') await deleteBook(db, uid, body.bookId);
      else if (body?.action === 'share') await shareBook(db, uid, body.bookId, body.add, body.remove);
      else if (body?.action === 'removeShare' && typeof body.classId === 'string') {
        await removeBookShare(db, uid, body.classId, body.shareId);
      } else return json({ error: '서재 요청을 확인할 수 없어요.' }, 400);
      return json({ ok: true });
    } catch (error) {
      if (error instanceof ClassError) return json({ error: error.message }, error.status);
      console.error('Library request failed', error instanceof Error ? error.name : 'UnknownError');
      return json({ error: '서재에 연결할 수 없어요. 잠시 후 다시 시도해 주세요.' }, 500);
    }
  },
};
