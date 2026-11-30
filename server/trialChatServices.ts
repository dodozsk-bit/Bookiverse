import { createHash } from 'node:crypto';
import { cert, getApps, initializeApp, type ServiceAccount } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import OpenAI from 'openai';
import {
  CHARACTER_INSTRUCTIONS,
  TrialChatError,
  reserveTimestamp,
  type TrialChatServices,
} from './trialChat.ts';

const DEFAULT_MODEL = 'gpt-5.4-mini';
const ADMIN_APP = 'bookiverse-trial-chat';
const INVALID_TOKEN_CODES = new Set([
  'auth/argument-error',
  'auth/id-token-expired',
  'auth/id-token-revoked',
  'auth/invalid-id-token',
  'auth/user-disabled',
  'auth/user-not-found',
]);

function firebaseApp() {
  const existing = getApps().find((app) => app.name === ADMIN_APP);
  if (existing) return existing;

  const credentials = process.env.FIREBASE_ADMIN_SERVICE_ACCOUNT_JSON;
  if (!credentials) throw new Error('Firebase Admin credentials missing');
  const account = JSON.parse(credentials) as ServiceAccount;
  return initializeApp({ credential: cert(account) }, ADMIN_APP);
}

function testAccountUids() {
  return new Set(process.env.TRIAL_CHAT_TEST_UIDS?.split(',').map((uid) => uid.trim()).filter(Boolean));
}

function openAI() {
  return new OpenAI({ timeout: 10_000, maxRetries: 0 });
}

function testAccountsOnly() {
  return new TrialChatError(403, '시험 대화는 아직 개발자 테스트 계정에서만 이용할 수 있어요.');
}

export const trialChatServices: TrialChatServices = {
  async authorize(token) {
    const allowedUids = testAccountUids();
    if (!allowedUids.size) throw testAccountsOnly();

    const app = firebaseApp();
    let uid: string;
    try {
      ({ uid } = await getAuth(app).verifyIdToken(token, true));
    } catch (error) {
      if (error && typeof error === 'object' && 'code' in error && typeof error.code === 'string'
          && INVALID_TOKEN_CODES.has(error.code)) {
        throw new TrialChatError(401, '로그인 정보를 확인할 수 없어요. 다시 로그인해 주세요.');
      }
      throw error;
    }
    if (!allowedUids.has(uid)) throw testAccountsOnly();

    const profile = await getFirestore(app).collection('users').doc(uid).get();
    if (profile.get('uid') !== uid || profile.get('role') !== 'teacher') throw testAccountsOnly();
    return uid;
  },

  async reserveTurn(uid) {
    if (!process.env.OPENAI_API_KEY?.trim()) throw new Error('OpenAI credentials missing');

    const db = getFirestore(firebaseApp());
    const key = createHash('sha256').update(uid).digest('hex');
    const quota = db.collection('_trialChatLimits').doc(key);

    await db.runTransaction(async (transaction) => {
      const saved = await transaction.get(quota);
      const timestamps: number[] = saved.get('timestamps') ?? [];
      transaction.set(quota, { timestamps: reserveTimestamp(timestamps, Date.now()) });
    });
  },

  async isFlagged(texts) {
    const result = await openAI().moderations.create({ model: 'omni-moderation-latest', input: texts });
    if (result.results.length !== texts.length) throw new Error('Incomplete safety check');
    return result.results.some((item) => item.flagged);
  },

  async respond(payload) {
    const { draft, history, question } = payload;
    const response = await openAI().responses.create({
      model: process.env.OPENAI_CHAT_MODEL?.trim() || DEFAULT_MODEL,
      store: false,
      max_output_tokens: 450,
      instructions: CHARACTER_INSTRUCTIONS,
      input: [{ role: 'user', content: JSON.stringify({ characterInterpretation: draft, previousTurns: history, question }) }],
    });
    return response.status === 'completed' ? response.output_text : '';
  },
};
