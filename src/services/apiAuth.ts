import { firebaseAuth } from './firebase';

/**
 * 향후 서버 API(예: Vercel Serverless Functions / Cloud Functions) 연동 시
 * 클라이언트에서 전달하는 role이나 viewMode를 신뢰하지 않고,
 * Firebase ID Token을 Authorization 헤더에 실어 서버에서 직접 검증하기 위한 인증 헬퍼입니다.
 *
 * 서버 측에서는 Firebase Admin SDK로 ID Token을 검증한 뒤
 * Firestore `users/{uid}` 문서의 `role`과 학급 소속 여부를 확인해야 합니다.
 */
export async function getAuthRequestHeaders(): Promise<Record<string, string>> {
  const currentUser = firebaseAuth?.currentUser;
  if (!currentUser) {
    throw new Error('로그인이 필요한 요청입니다.');
  }

  const idToken = await currentUser.getIdToken();
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${idToken}`,
  };
}

