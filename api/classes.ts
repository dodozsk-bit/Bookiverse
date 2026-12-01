import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { ClassError, createClass, getClassDetails, joinClass, listClasses } from '../server/classes.ts';
import { getSharedChatbot, getSharingStatus, listClassChatbots, removeClassChatbot, updateChatbotSharing } from '../server/classChatbots.ts';
import { firebaseApp, INVALID_TOKEN_CODES } from '../server/firebaseAdmin.ts';

function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
}

export default {
  async fetch(request: Request) {
    try {
      if (request.method !== 'GET' && request.method !== 'POST') {
        return json({ error: '지원하지 않는 요청이에요.' }, 405);
      }

      const token = request.headers.get('Authorization')?.match(/^Bearer (\S+)$/i)?.[1];
      if (!token) throw new ClassError(401, '로그인한 뒤 학급 기능을 이용해 주세요.');

      const app = firebaseApp();
      let uid: string;
      try {
        ({ uid } = await getAuth(app).verifyIdToken(token, true));
      } catch (error) {
        if (error && typeof error === 'object' && 'code' in error
          && typeof error.code === 'string' && INVALID_TOKEN_CODES.has(error.code)) {
          throw new ClassError(401, '로그인 정보를 확인할 수 없어요. 다시 로그인해 주세요.');
        }
        throw error;
      }

      const db = getFirestore(app);
      if (request.method === 'GET') {
        const params = new URL(request.url).searchParams;
        const classId = params.get('id');
        const shares = params.get('shares');
        if (shares === 'mine') return json(await getSharingStatus(db, uid));
        if (shares === 'list') return json(await listClassChatbots(db, uid, classId));
        if (shares === 'card' || shares === 'interpretation') {
          return json(await getSharedChatbot(db, uid, classId, params.get('chatbotId'), shares === 'interpretation'));
        }
        return json(classId === null ? await listClasses(db, uid) : await getClassDetails(db, uid, classId));
      }

      const body: unknown = await request.json().catch(() => null);
      if (body && typeof body === 'object' && 'action' in body) {
        if (body.action === 'updateSharing' && 'chatbotId' in body && 'add' in body && 'remove' in body) {
          await updateChatbotSharing(db, uid, body.chatbotId, body.add, body.remove);
          return json({ ok: true });
        }
        if (body.action === 'removeShare' && 'id' in body && 'chatbotId' in body) {
          await removeClassChatbot(db, uid, body.id, body.chatbotId);
          return json({ ok: true });
        }
        if (body.action === 'create' && 'name' in body) return json(await createClass(db, uid, body.name), 201);
        if (body.action === 'join' && 'code' in body) return json(await joinClass(db, uid, body.code));
      }
      return json({ error: '학급 요청을 확인할 수 없어요.' }, 400);
    } catch (error) {
      if (error instanceof ClassError) return json({ error: error.message }, error.status);
      console.error('Class request failed', error instanceof Error ? error.name : 'UnknownError');
      return json({ error: '학급 기능을 이용할 수 없어요. 잠시 후 다시 시도해 주세요.' }, 500);
    }
  },
};
