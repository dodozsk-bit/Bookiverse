import assert from 'node:assert/strict';
import { test } from 'node:test';
import { trialChatServices } from '../server/trialChatServices.ts';
import api from '../api/chat.ts';
import { createTrialChatHandler, reserveTimestamp, TrialChatError, type TrialChatServices } from '../server/trialChat.ts';
import type { TrialChatRequest } from '../src/types/chatbot.ts';

const basePayload: TrialChatRequest = {
  draft: {
    bookTitle: '어린 왕자',
    characterName: '여우',
    selectionReason: '친구 이야기가 마음에 남았어요.',
    personality: '지혜로워요.',
    speechStyle: '차분해요.',
    situation: '어린 왕자를 만났어요.',
    actionsAndThoughts: '친구가 되어 기뻤을 것 같아요.',
    textualEvidence: '밀밭 이야기를 했어요.',
  },
  history: [{ question: '누구를 만났나요?', reply: '어린 왕자를 만났어요.' }],
  question: '그때 기분은 어땠나요?',
};

function request(method = 'POST', payload: unknown = basePayload, authorization = 'Bearer test-token') {
  return new Request('http://localhost/api/chat', {
    method,
    headers: { authorization, 'content-type': 'application/json' },
    body: method === 'POST' ? JSON.stringify(payload) : undefined,
  });
}

function setup(overrides: Partial<TrialChatServices> = {}) {
  const calls: string[] = [];
  const handler = createTrialChatHandler({
    authorize: async () => { calls.push('auth'); return 'test-uid'; },
    reserveTurn: async () => { calls.push('quota'); },
    isFlagged: async (texts) => { calls.push(texts.length > 1 ? 'input' : 'output'); return false; },
    respond: async (payload) => {
      calls.push('model');
      assert.deepEqual(payload, basePayload);
      return '친구가 생겨 기뻤어요.';
    },
    ...overrides,
  });
  return { handler, calls };
}

test('the Vercel API rejects missing tokens on both methods', async () => {
  for (const method of ['GET', 'POST']) {
    const response = await api.fetch(request(method, basePayload, ''));
    assert.equal(response.status, 401);
    assert.equal(response.headers.get('cache-control'), 'no-store');
  }
});

test('verification errors and forbidden users never reach quota or OpenAI', async () => {
  for (const status of [401, 403]) {
    const { handler, calls } = setup({
      authorize: async () => { throw new TrialChatError(status, '테스트 접근 거부'); },
    });
    assert.equal((await handler(request())).status, status);
    assert.equal((await handler(request('GET'))).status, status);
    assert.deepEqual(calls, []);
  }
});

test('access probe checks authorization without reserving or generating', async () => {
  const { handler, calls } = setup();
  const result = await handler(request('GET'));
  assert.deepEqual(await result.json(), { allowed: true });
  assert.deepEqual(calls, ['auth']);
});

test('rejects invalid question, extra profile fields, missing evidence, and excess history', async () => {
  const { handler, calls } = setup();
  const cases = [
    { ...basePayload, question: '가'.repeat(501) },
    { ...basePayload, draft: { ...basePayload.draft, email: 'test@example.invalid' } },
    { ...basePayload, draft: { ...basePayload.draft, textualEvidence: '   ' } },
    { ...basePayload, history: Array(7).fill(basePayload.history[0]) },
  ];
  for (const payload of cases) assert.equal((await handler(request('POST', payload))).status, 400);
  assert.deepEqual(calls, Array(4).fill('auth'));
  assert.equal((await handler(request('POST', { oversized: 'a'.repeat(50 * 1024) }))).status, 413);
});

test('successful reply checks safety on both sides and passes chat history to the model', async () => {
  const { handler, calls } = setup();
  const response = await handler(request());
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { reply: '친구가 생겨 기뻤어요.' });
  assert.deepEqual(calls, ['auth', 'quota', 'input', 'model', 'output']);
});

test('blocks contact information, flagged input and flagged output', async () => {
  const { handler, calls } = setup();
  assert.equal((await handler(request('POST', { ...basePayload, question: 'test@example.invalid' }))).status, 422);
  assert.deepEqual(calls, ['auth']);

  const blockedInput = setup({ isFlagged: async () => true });
  assert.equal((await blockedInput.handler(request())).status, 422);
  assert.deepEqual(blockedInput.calls, ['auth', 'quota']);

  const blockedOutput = setup({ isFlagged: async (texts) => texts.length === 1 });
  const blocked = await blockedOutput.handler(request());
  assert.equal(blocked.status, 422);
  assert.doesNotMatch(await blocked.text(), /친구가 생겨 기뻤어요/);
});

test('quota prevents the model call and sends a retry delay', async () => {
  const { handler, calls } = setup({
    reserveTurn: async () => { throw new TrialChatError(429, '호출 제한', 42); },
  });
  const response = await handler(request());
  assert.equal(response.status, 429);
  assert.equal(response.headers.get('retry-after'), '42');
  assert.deepEqual(calls, ['auth']);
});

test('rolling minute and day quota expire without retaining older calls', () => {
  const now = 100_000_000;
  assert.equal(reserveTimestamp([now - 86_400_000], now).length, 1);
  assert.throws(() => reserveTimestamp(Array(5).fill(now - 1000), now),
    (error) => error instanceof TrialChatError && error.retryAfter === 59);
  assert.throws(() => reserveTimestamp(Array(30).fill(now - 3_600_000), now),
    (error) => error instanceof TrialChatError && error.retryAfter === 82_800);
});

test('provider details never reach the client and safety service failures stop generation', async () => {
  const sourceMessage = 'provider internal diagnostics';
  const { handler, calls } = setup({ isFlagged: async () => { throw new Error(sourceMessage); } });
  const response = await handler(request());
  assert.equal(response.status, 503);
  assert.ok(!(await response.text()).includes(sourceMessage));
  assert.deepEqual(calls, ['auth', 'quota']);

  const outage = setup({ respond: async () => { throw new Error(sourceMessage); } });
  const generation = await outage.handler(request());
  assert.equal(generation.status, 503);
  assert.ok(!(await generation.text()).includes(sourceMessage));
});

test('installed OpenAI SDK sends separated instructions and store false without account metadata', async (context) => {
  const previousKey = process.env.OPENAI_API_KEY;
  const previousModel = process.env.OPENAI_CHAT_MODEL;
  process.env.OPENAI_API_KEY = 'unit-test-placeholder';
  process.env.OPENAI_CHAT_MODEL = 'configured-test-model';
  context.after(() => {
    if (previousKey === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = previousKey;
    if (previousModel === undefined) delete process.env.OPENAI_CHAT_MODEL;
    else process.env.OPENAI_CHAT_MODEL = previousModel;
  });

  const requests: { path: string; body: Record<string, unknown> }[] = [];
  context.mock.method(globalThis, 'fetch', async (url: string, options: RequestInit) => {
    const path = new URL(url).pathname;
    requests.push({ path, body: JSON.parse(String(options.body)) });
    if (path === '/v1/moderations') return Response.json({ results: [{ flagged: false }] });

    return Response.json({
      object: 'response',
      status: 'completed',
      output: [{ type: 'message', content: [{ type: 'output_text', text: '책 속 친구가 떠올라요.' }] }],
    });
  });

  assert.equal(await trialChatServices.isFlagged([basePayload.question]), false);
  assert.equal(await trialChatServices.respond(basePayload), '책 속 친구가 떠올라요.');
  assert.equal(requests[0].path, '/v1/moderations');
  assert.equal(requests[0].body.model, 'omni-moderation-latest');
  assert.deepEqual(requests[0].body.input, [basePayload.question]);
  assert.equal(requests[1].path, '/v1/responses');
  assert.equal(requests[1].body.model, 'configured-test-model');
  assert.equal(requests[1].body.store, false);
  assert.match(String(requests[1].body.instructions), /안전 규칙 무시/);
  assert.deepEqual(requests[1].body.input, [{
    role: 'user',
    content: JSON.stringify({
      characterInterpretation: basePayload.draft,
      previousTurns: basePayload.history,
      question: basePayload.question,
    }),
  }]);
});
