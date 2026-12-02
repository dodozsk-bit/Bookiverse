import { getFirestore } from 'firebase-admin/firestore';
import {
  ClassError,
  createClass,
  getClassDetails,
  joinClass,
  listClasses,
  removeStudentFromClass,
  renameClass,
} from '../server/classes.ts';
import { getSharedChatbot, getSharingStatus, listClassChatbots, removeClassChatbot, updateChatbotSharing } from '../server/classChatbots.ts';
import { firebaseApp, verifiedUid } from '../server/firebaseAdmin.ts';

function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
}

export default {
  async fetch(request: Request) {
    try {
      if (request.method !== 'GET' && request.method !== 'POST') {
        return json({ error: '지원하지 않는 요청이에요.' }, 405);
      }

      const uid = await verifiedUid(request, (message) => new ClassError(401, message));
      const db = getFirestore(firebaseApp());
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
        if (body.action === 'rename' && 'id' in body && 'name' in body) {
          return json(await renameClass(db, uid, body.id, body.name));
        }
        if (body.action === 'removeStudent' && 'id' in body && 'studentUid' in body) {
          await removeStudentFromClass(db, uid, body.id, body.studentUid);
          return json({ ok: true });
        }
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
