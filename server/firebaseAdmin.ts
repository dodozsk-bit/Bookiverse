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
