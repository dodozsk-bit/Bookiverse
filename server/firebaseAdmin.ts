import { getAuth } from 'firebase-admin/auth';
import { cert, getApps, initializeApp, type ServiceAccount } from 'firebase-admin/app';

export const INVALID_TOKEN_CODES = new Set([
  'auth/argument-error',
  'auth/id-token-expired',
  'auth/id-token-revoked',
  'auth/invalid-id-token',
  'auth/user-disabled',
  'auth/user-not-found',
]);

export function firebaseApp() {
  const name = 'bookiverse-server';
  const existing = getApps().find((app) => app.name === name);
  if (existing) return existing;

  const credentials = process.env.FIREBASE_ADMIN_SERVICE_ACCOUNT_JSON;
  if (!credentials) throw new Error('Firebase Admin credentials missing');
  const account = JSON.parse(credentials) as ServiceAccount;
  return initializeApp({ credential: cert(account) }, name);
}

export async function verifiedUid(request: Request, unauthorized: (message: string) => Error) {
  const token = request.headers.get('Authorization')?.match(/^Bearer ([\w.-]{1,4096})$/i)?.[1];
  if (!token) throw unauthorized('로그인한 뒤 이용해 주세요.');
  try {
    return (await getAuth(firebaseApp()).verifyIdToken(token, true)).uid;
  } catch (error) {
    if (error && typeof error === 'object' && 'code' in error && typeof error.code === 'string'
      && INVALID_TOKEN_CODES.has(error.code)) {
      throw unauthorized('로그인 정보를 확인할 수 없어요. 다시 로그인해 주세요.');
    }
    throw error;
  }
}
