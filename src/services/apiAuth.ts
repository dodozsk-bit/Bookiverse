import { firebaseAuth } from './firebase';

export async function getAuthRequestHeaders(expectedUid?: string): Promise<Record<string, string>> {
  const currentUser = firebaseAuth?.currentUser;
  if (!currentUser || (expectedUid !== undefined && currentUser.uid !== expectedUid)) {
    throw new Error('로그인이 필요한 요청입니다.');
  }

  const idToken = await currentUser.getIdToken();
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${idToken}`,
  };
}

