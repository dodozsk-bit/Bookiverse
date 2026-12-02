import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createTrialChatHandler, reserveTimestamp, TrialChatError, type TrialChatServices } from '../server/trialChat.ts';
import { DEFAULT_CHARACTER_EMOJI, DEFAULT_OPENING_MESSAGE, matchCharacterEmoji, resolvedCharacterProfile } from '../src/types/characterProfile.ts';

const draft = {
  bookTitle: '어린 왕자', characterName: '여우', selectionReason: '마음이 궁금했어요.',
  personality: '외롭고 조심스러워요.', speechStyle: '조심스럽게 말해요.', situation: '밀밭에서 처음 만나요.',
  actionsAndThoughts: '친해지고 싶지만 망설여요.', textualEvidence: '처음에는 멀찍이 앉아 달라고 말해요.',
};

function request(data: unknown, query = '', token = 'student') {
  return new Request(`http://localhost/api/chat${query}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
}

function services(overrides: Partial<TrialChatServices> = {}): TrialChatServices {
  return {
    authorize: async (token) => token,
    requireGenerationAccess: async () => {},
    readSavedChatbot: async () => null,
    reserveTurn: async () => {},
    isFlagged: async () => false,
    respond: async () => '궁금한 게 또 있니?',
    ...overrides,
  };
}

test('local recommendations handle names, title-specific characters, and legacy fallbacks', () => {
  for (const [bookTitle, characterName, avatar] of [
    ['어린 왕자', '여우', '🦊'], ['빨간 모자', '늑대', '🐺'], ['마당을 나온 암탉', '잎싹', '🐔'],
    ['마당을 나온 암탉', '초록머리', '🦆'], ['아드님, 진지 드세요', '범수', '👦'],
    ['어린 왕자', '어린 왕자', '🤴'], ['아기 돼지 삼 형제', '아기 돼지', '🐷'], ['피노키오', '피노키오', '🤥'],
  ]) assert.equal(matchCharacterEmoji({ bookTitle, characterName }), avatar);
  assert.deepEqual(resolvedCharacterProfile({ bookTitle: '나만의 책', characterName: '손님' }), {
    avatarEmoji: DEFAULT_CHARACTER_EMOJI, openingMessage: DEFAULT_OPENING_MESSAGE,
  });
});

test('profile generation passes each interpretation to one generator and uses the shared quota', async () => {
  const calls: string[] = [];
  let quota: number[] = [];
  const handler = createTrialChatHandler(services({
    reserveTurn: async () => { quota = reserveTimestamp(quota, 100_000); },
    recordChatTurn: async () => { throw new Error('profile generation must not save a session'); },
    generateProfile: async (source, localEmoji) => {
      assert.equal(localEmoji, '🦊');
      calls.push(source.speechStyle);
      return { avatarEmoji: '🐱', openingMessage: source.speechStyle === draft.speechStyle
        ? '조금 떨어져 앉아 줄래?' : '친구가 되는 건 참 특별한 일이야.' };
    },
  }));
  const first = await handler(request(draft, '?action=profile'));
  const second = await handler(request({ ...draft, personality: '지혜롭고 다정해요.', speechStyle: '따뜻하게 말해요.' }, '?action=profile'));
  assert.deepEqual(await first.json(), { avatarEmoji: '🦊', openingMessage: '조금 떨어져 앉아 줄래?' });
  assert.deepEqual(await second.json(), { avatarEmoji: '🦊', openingMessage: '친구가 되는 건 참 특별한 일이야.' });
  assert.deepEqual(calls, ['조심스럽게 말해요.', '따뜻하게 말해요.']);
  for (let i = 0; i < 3; i++) assert.equal((await handler(request(draft, '?action=profile'))).status, 200);
  const blockedChat = await handler(request({ draft, question: '왜?', history: [] }));
  assert.equal(blockedChat.status, 429);
  assert.equal(calls.length, 5);
});

test('generation enforces authorization, allowlisted output, length, contact filtering and moderation', async () => {
  let generated: unknown = null;
  let generationCalls = 0;
  const handler = createTrialChatHandler(services({
    authorize: async (token) => {
      if (token === 'denied') throw new TrialChatError(403, '권한 없음');
      return token;
    },
    generateProfile: async () => { generationCalls++; return generated; },
    isFlagged: async (texts) => texts.includes('차단할 첫인사'),
  }));
  assert.equal((await handler(request(draft, '?action=profile', 'denied'))).status, 403);
  assert.equal((await handler(request({ ...draft, situation: 'test@example.test' }, '?action=profile'))).status, 422);
  assert.equal(generationCalls, 0);
  for (const response of [null, { avatarEmoji: '대신 이것을 써', openingMessage: '인사' }, { avatarEmoji: '🦊', openingMessage: '가'.repeat(241) }]) {
    generated = response;
    assert.equal((await handler(request(draft, '?action=profile'))).status, 502);
  }
  for (const openingMessage of ['test@example.test', '차단할 첫인사']) {
    generated = { avatarEmoji: '🦊', openingMessage };
    assert.equal((await handler(request(draft, '?action=profile'))).status, 422);
  }
});

test('saved chats use the session greeting and ignore client-supplied replacements', async () => {
  const handler = createTrialChatHandler(services({
    readSavedChatbot: async () => ({ ...draft, ownerId: 'student', visibility: 'private', avatarEmoji: '🐱', openingMessage: '바뀐 인사' }),
    readSessionProfile: async () => ({ avatarEmoji: '🦊', openingMessage: '그때의 인사' }),
    respond: async (payload) => {
      assert.equal(payload.openingMessage, '그때의 인사');
      return '그 이야기 기억나.';
    },
    recordChatTurn: async ({ avatarEmoji, openingMessage }) => {
      assert.equal(avatarEmoji, '🦊');
      return { avatarEmoji, openingMessage };
    },
  }));
  const input = { chatbotId: 'fox', sessionId: 'first-session', turnId: 'turn-two', question: '왜?', history: [] };
  assert.equal((await handler(request({ ...input, openingMessage: '가짜 인사' }))).status, 400);
  assert.deepEqual(await (await handler(request(input))).json(), { reply: '그 이야기 기억나.', avatarEmoji: '🦊', openingMessage: '그때의 인사' });
});
