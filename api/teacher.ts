import { getFirestore } from 'firebase-admin/firestore';
import { ClassError } from '../server/classes.ts';
import { firebaseApp, verifiedUid } from '../server/firebaseAdmin.ts';
import {
  getTeacherChatbotDetail,
  getTeacherClassChatbots,
  getTeacherClassRecords,
  getTeacherDashboard,
  getTeacherStudentChatSession,
  getTeacherStudentDetail,
  unshareClassChatbotForTeacher,
} from '../server/teacher.ts';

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
        const action = params.get('action') ?? 'dashboard';
        const classId = params.get('classId');

        if (action === 'dashboard') {
          return json(await getTeacherDashboard(db, uid, classId, params.get('period')));
        }
        if (action === 'studentDetail') {
          return json(await getTeacherStudentDetail(db, uid, classId, params.get('studentUid')));
        }
        if (action === 'studentChatSession') {
          return json(
            await getTeacherStudentChatSession(
              db,
              uid,
              classId,
              params.get('studentUid'),
              params.get('sessionId'),
            ),
          );
        }
        if (action === 'classChatbots') {
          return json(await getTeacherClassChatbots(db, uid, classId));
        }
        if (action === 'chatbotDetail') {
          return json(await getTeacherChatbotDetail(db, uid, classId, params.get('chatbotId')));
        }
        if (action === 'classRecords') {
          return json(await getTeacherClassRecords(db, uid, classId));
        }
        return json({ error: '지원하지 않는 교사 요청이에요.' }, 400);
      }

      const body: unknown = await request.json().catch(() => null);
      if (body && typeof body === 'object' && 'action' in body) {
        if (body.action === 'unshareChatbot' && 'classId' in body && 'chatbotId' in body) {
          await unshareClassChatbotForTeacher(db, uid, body.classId, body.chatbotId);
          return json({ ok: true });
        }
      }

      return json({ error: '교사 요청을 확인할 수 없어요.' }, 400);
    } catch (error) {
      if (error instanceof ClassError) return json({ error: error.message }, error.status);
      console.error('Teacher request failed', error instanceof Error ? error.name : 'UnknownError');
      return json({ error: '교사 관리 기능을 불러오지 못했어요. 잠시 후 다시 시도해 주세요.' }, 500);
    }
  },
};

