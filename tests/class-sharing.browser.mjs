import { AI_CLASS_REQUIRED, AI_CLASS_REQUIRED_MESSAGE } from '../src/types/aiAccess.ts';
import assert from 'node:assert/strict';
import { test } from 'node:test';

const { chromium } = await import(process.env.BOOKIVERSE_PLAYWRIGHT_MODULE ?? 'playwright');
const origin = process.env.BOOKIVERSE_BROWSER_ORIGIN ?? 'http://127.0.0.1:5173';
const classId = 'TestClass00000000001';
const card = { id: 'fox', characterName: '여우', bookTitle: '어린 왕자', creatorNickname: '책친구' };
const original = '조용히 기다려요.\n친구를 오래 생각해요.';
const conversation = '서로 기다리는 시간이 소중했어.';
const sharedProfile = { avatarEmoji: '🦊', openingMessage: '조금 멀찍이 앉아 줄래? 우리 천천히 친해지자.' };
const draftStorageKey = 'bookiverse-demo-profile';
const classUrl = `/classes/${classId}`;

async function fixture(browser, mode) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const uid = mode;
  const role = mode === 'teacher' ? 'teacher' : 'student';
  const profile = { uid, role, nickname: mode, avatarId: 'book' };
  await context.route('**/src/contexts/AuthContext.tsx*', (route) => route.fulfill({
    contentType: 'text/javascript',
    body: `export const AuthProvider = ({ children }) => children;
      export const useAuth = () => ({
        firebaseUser: {uid: ${JSON.stringify(uid)}}, userProfile: ${JSON.stringify(profile)},
        isTeacher: ${role === 'teacher'}, viewMode: ${JSON.stringify(role)}, logout: async () => {},
      });`,
  }));
  await context.route('**/src/services/apiAuth.ts*', (route) => route.fulfill({
    contentType: 'text/javascript',
    body: 'export const getAuthRequestHeaders = async () => ({ "Content-Type": "application/json" });',
  }));
  await context.route('**/src/services/chatbotService.ts*', (route) => route.fulfill({
    contentType: 'text/javascript',
    body: `const key = ${JSON.stringify(draftStorageKey)};
      const card = ${JSON.stringify({ ...card, personality: original })};
      export const listOwnChatbots = async () => [{ ...card, ...JSON.parse(localStorage.getItem(key) || '{}') }];
      export const getOwnChatbot = async () => JSON.parse(localStorage.getItem(key) || '{}');
      export const saveOwnChatbot = async (uid, draft, id, book, profile) =>
        localStorage.setItem(key, JSON.stringify({ ...draft, ...profile }));
      export const deleteOwnChatbot = async () => {};`,
  }));
  await context.route('**/src/services/firebase.ts*', (route) => route.fulfill({
    contentType: 'text/javascript',
    body: 'export const firebaseAuth = { currentUser: {} }, firestoreDb = null, googleAuthProvider = null, isFirebaseConfigured = true;',
  }));
  let interpretationReads = 0;
  let chatTurns = 0;
  let profileCalls = 0;
  const secondClassId = 'TestClass00000000002';
  const selections = new Set();
  await context.route(/\/api\/classes(?:\?|$)/, (route) => {
    if (route.request().method() === 'POST') {
      const { action, chatbotId, add, remove } = route.request().postDataJSON();
      assert.equal(action, 'updateSharing');
      assert.equal(chatbotId, card.id);
      for (const id of add) selections.add(id);
      for (const id of remove) selections.delete(id);
      return route.fulfill({ json: { ok: true } });
    }
    const operation = new URL(route.request().url()).searchParams.get('shares');
    if (mode === 'outsider') return route.fulfill({ status: 404, json: { error: '볼 수 있는 학급을 찾지 못했어요.' } });
    if (operation === 'mine') return route.fulfill({ json: {
      classes: [{ id: classId, name: '4학년 1반' }, { id: secondClassId, name: '4학년 2반' }],
      byChatbot: { [card.id]: [...selections] },
    } });
    if (operation === 'list') return route.fulfill({ json: [card, { ...card, id: 'another-fox', creatorNickname: '별친구' }] });
    if (operation === 'card') return route.fulfill({ json: { ...card, avatarEmoji: sharedProfile.avatarEmoji } });
    if (operation === 'interpretation') {
      interpretationReads++;
      return route.fulfill({ json: { card, draft: { personality: original } } });
    }
    if (!new URL(route.request().url()).searchParams.has('id')) {
      return route.fulfill({ json: [{ id: classId, name: '4학년 1반' }] });
    }
    return route.fulfill({ json: { id: classId, name: '4학년 1반', ...(role === 'teacher' ? { code: 'TEST22' } : {}) } });
  });
  const isbn = '9780156012195';
  const unavailableIsbn = '9780061120084';
  const coverUrl = 'https://search1.kakaocdn.net/test-cover';
  const coverLookups = [];
  const localBooks = [];
  if (mode === 'covers' || mode === 'records') {
    localBooks.push(
      { id: 'existing', title: card.bookTitle, author: '생텍쥐페리', isbn, chatbotCount: 1, sharedClassIds: [], chatbots: [] },
      { id: 'broken', title: '깨진 표지', author: '', isbn: unavailableIsbn, chatbotCount: 0, sharedClassIds: [], chatbots: [] },
      { id: 'manual', title: '직접 입력한 책', author: '', chatbotCount: 0, sharedClassIds: [], chatbots: [] },
    );
  }
  await context.route('https://search1.kakaocdn.net/test-*', (route) => route.request().url() === coverUrl
    ? route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="80"><rect width="200" height="80" fill="green"/></svg>' })
    : route.abort());
  let libraryError = mode === 'library-error';
  let librarySaves = 0;
  const records = new Map();
  await context.route(/\/api\/library(?:\?|$)/, (route) => {
    const params = new URL(route.request().url()).searchParams;
    if (route.request().method() === 'POST') {
      const body = route.request().postDataJSON();
      const { action, book } = body;
      if (action === 'createRecord' || action === 'updateRecord') {
        const previous = records.get(body.recordId);
        const record = {
          ...previous, id: body.recordId, bookId: body.bookId ?? previous?.bookId ?? 'existing',
          kind: body.kind ?? previous?.kind, answers: body.answers, rating: body.rating,
          createdAt: previous?.createdAt ?? Date.now(), updatedAt: Date.now(), sharedClassIds: body.sharedClassIds,
        };
        if (body.chatbotId) {
          assert.equal(body.confirmBook, true);
          record.characterName = card.characterName;
          record.creatorNickname = card.creatorNickname;
        }
        records.set(record.id, record);
        return route.fulfill({ json: { id: record.id, bookId: record.bookId } });
      }
      if (action === 'deleteRecord') {
        records.delete(body.recordId);
        return route.fulfill({ json: { ok: true } });
      }
      assert.equal(action, 'register');
      librarySaves++;
      const manual = book.kind === 'manual';
      const record = {
        id: String(librarySaves), title: manual ? book.title : card.bookTitle,
        author: manual ? book.author : '생텍쥐페리', source: manual ? 'manual' : 'search',
        addedAt: librarySaves, sharedClassIds: [], chatbotCount: 0, chatbots: [],
      };
      localBooks.unshift(record);
      return route.fulfill({ json: { id: record.id, duplicate: false } });
    }
    if (params.get('action') === 'covers') {
      const requested = params.get('isbns').split(',');
      coverLookups.push(requested);
      return route.fulfill({ json: Object.fromEntries(requested.map((value) =>
        [value, value === isbn ? coverUrl : 'https://search1.kakaocdn.net/test-broken'])) });
    }
    if (params.get('action') === 'reflectionContext') {
      return route.fulfill({ json: { bookTitle: card.bookTitle, needsBook: true, className: '4학년 1반' } });
    }
    if (params.has('classId')) {
      const item = { id: 'isbn_9780156012195', title: card.bookTitle, author: '생텍쥐페리', friendCount: 1, chatbotCount: 1,
        ...(mode === 'covers' ? { isbn } : {}) };
      return route.fulfill({ json: params.has('bookId') ? { ...item, friends: [card.creatorNickname], chatbots: [card], records: [...records.values()]
        .filter((record) => record.sharedClassIds.includes(classId)).map((record) => ({ ...record, nickname: '별친구' })) } : [item] });
    }
    if (params.get('action') === 'search') {
      if (params.get('q') === '오류') return route.fulfill({ status: 503, json: { error: '지금은 책 검색을 사용할 수 없어요.' } });
      if (params.get('q') === '없음') return route.fulfill({ json: { books: [], nextPage: null } });
      if (params.get('page') === '2') return route.fulfill({ json: {
        books: [{ title: '다른 책', author: '다른 작가', publisher: '', cover: '', selection: 'second' }], nextPage: null,
      } });
      return route.fulfill({ json: {
        books: [{ title: card.bookTitle, author: '생텍쥐페리', publisher: '테스트 출판사', cover: '', selection: 'first' }],
        nextPage: 2,
      } });
    }
    if (libraryError) {
      return route.fulfill({ status: 503, json: { error: '서재를 연결하지 못했어요.' } });
    }
    const book = localBooks.find(({ id }) => id === params.get('bookId'));
    return route.fulfill({ json: params.has('bookId')
      ? { ...book, records: [...records.values()].filter((item) => item.bookId === book?.id).reverse() } : localBooks });
  });
  if (mode === 'teacher') {
    await context.route('**/api/teacher?**', (route) => route.fulfill({ json: {
      classes: [{ id: classId, name: '4학년 1반', code: 'TEST22' }],
      selectedClass: { id: classId, name: '4학년 1반', code: 'TEST22' },
      period: 'all', students: [], recentActivities: [],
      cumulativeSummary: { studentCount: 0, recordCount: 0, chatbotCount: 0, sessionCount: 0 },
      periodSummary: { recordCount: 0, chatbotCount: 0, sessionCount: 0 },
    } }));
  }
  const pastSession = { ...sharedProfile, id: 'past-session', characterName: card.characterName, bookTitle: card.bookTitle, lastMessageAt: Date.now(), turnCount: 1 };
  if (mode === 'unjoined') {
    await context.route('**/api/chat', (route) => route.fulfill({ status: 403, json: {
      code: AI_CLASS_REQUIRED, error: AI_CLASS_REQUIRED_MESSAGE,
    } }));
  }
  await context.route('**/api/chat?**', (route) => {
    const params = new URL(route.request().url()).searchParams;
    if (params.get('action') === 'profile') {
      profileCalls++;
      if (mode === 'unjoined') return route.fulfill({ status: 403, json: { code: AI_CLASS_REQUIRED, error: AI_CLASS_REQUIRED_MESSAGE } });
      if (mode === 'profile-unavailable') return route.fulfill({ status: 429, json: { error: '지금은 첫인사 생성 한도를 다 썼어요.' } });
      return route.fulfill({ json: {
        avatarEmoji: '🦊', openingMessage: profileCalls === 1 ? '친구가 되려면 시간이 필요해.' : '오늘은 네 마음 이야기가 궁금해.',
      } });
    }
    if (params.get('action') === 'sessions' && !params.has('chatbotId')) {
      return route.fulfill({ json: mode === 'unjoined' ? [pastSession] : mode === 'footprint' ? [
        { participantUid: uid, turnCount: 2 }, { participantUid: uid, turnCount: 0 }, { participantUid: 'other', turnCount: 1 },
      ] : [] });
    }
    if (!params.has('classId') && params.get('chatbotId') === card.id) return route.fulfill({ json: { allowed: true } });
    if (params.get('action') === 'session') {
      assert.equal(params.get('sessionId'), pastSession.id);
      return route.fulfill({ json: {
        session: pastSession, messages: [{ id: 'first', role: 'assistant', content: '지난 대화에서 남긴 답변' }],
      } });
    }
    assert.equal(params.get('classId'), classId);
    assert.equal(params.get('chatbotId'), card.id);
    if (params.get('action') === 'sessions') return route.fulfill({ json: [pastSession] });
    if (mode === 'teacher') assert.equal(params.get('mode'), 'teacherPreview');
    if (mode === 'blocked' || mode === 'records') return route.fulfill({ status: 403, json: { error: '테스트 계정 전용' } });
    if (route.request().method() === 'POST') {
      const { sessionId, turnId, ...payload } = route.request().postDataJSON();
      assert.deepEqual(payload, { chatbotId: card.id, history: [], question: '무슨 생각을 했니?' });
      const uuid = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/;
      assert.match(sessionId, uuid);
      assert.match(turnId, uuid);
      chatTurns++;
      return route.fulfill({ json: { reply: conversation } });
    }
    return route.fulfill({ json: { allowed: true, ...sharedProfile } });
  });
  return {
    context, page: await context.newPage(), coverLookups, profileCalls: () => profileCalls,
    interpretationReads: () => interpretationReads, chatTurns: () => chatTurns, librarySaves: () => librarySaves, recoverLibrary: () => { libraryError = false; },
  };
}

test('shared chatbot cards and panels preserve chat state and keep interpretations behind a separate action', async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    const allowed = await fixture(browser, 'allowed');
    const { page } = allowed;
    await page.goto(origin + '/chat');
    await page.getByText('비공개', { exact: true }).waitFor();
    await page.getByRole('button', { name: '학급에 공유' }).click();
    let dialog = page.getByRole('dialog');
    await dialog.getByRole('checkbox', { name: '4학년 1반' }).check();
    await dialog.getByRole('checkbox', { name: '4학년 2반' }).check();
    await dialog.getByRole('button', { name: '공유 상태 저장' }).click();
    await page.getByText('2개 학급에 공유 중').waitFor();
    await page.getByRole('button', { name: '학급에 공유' }).click();
    dialog = page.getByRole('dialog');
    await dialog.getByRole('checkbox', { name: '4학년 1반 (공유 중)' }).uncheck();
    await dialog.getByRole('button', { name: '공유 상태 저장' }).click();
    await page.getByText('1개 학급에 공유 중').waitFor();
    await page.goto(origin + classUrl);
    const gallery = page.getByRole('region', { name: '친구들의 챗봇' });
    await gallery.getByText('책친구').waitFor();
    assert.equal(await gallery.getByRole('link').count(), 2);
    assert.equal(await gallery.getByText(original, { exact: true }).count(), 0);
    for (const term of ['어린 왕자', '여우', '책친구']) {
      await gallery.getByRole('searchbox').fill(term);
      assert.equal(await gallery.getByRole('link').count(), term === '책친구' ? 1 : 2);
    }
    await gallery.getByRole('heading', { name: card.characterName }).click();
    await page.waitForURL(`**${classUrl}/chatbots/fox`);
    await page.getByText('등장인물에게 궁금한 점을 질문해 보세요.', { exact: false }).waitFor();
    assert.equal(allowed.interpretationReads(), 0);
    assert.equal(await page.getByRole('button', { name: /수정|삭제/ }).count(), 0);
    const open = page.getByRole('button', { name: '친구의 해석 확인하기' });
    await open.click();
    const text = page.locator('.shared-interpretation-text');
    await text.waitFor();
    assert.equal(await text.textContent(), original);
    assert.equal(allowed.chatTurns(), 0);
    await page.getByText('내가 생각한 등장인물과 친구가 생각한 등장인물은 어떤 점이 같고 다른가요?').waitFor();
    await page.getByRole('button', { name: '다시 대화하기' }).click();
    await page.getByText(sharedProfile.openingMessage, { exact: true }).waitFor();
    assert.equal(allowed.chatTurns(), 0);
    const question = page.getByRole('textbox', { name: '인물에게 묻고 싶은 말' });
    await question.fill('무슨 생각을 했니?');
    await page.getByRole('button', { name: '보내기' }).click();
    const reply = page.getByText(conversation, { exact: true });
    await reply.waitFor();
    await open.click();
    await text.waitFor();
    await reply.waitFor({ state: 'hidden' });
    await page.getByRole('button', { name: '다시 대화하기' }).click();
    await reply.waitFor();
    await page.getByRole('button', { name: '지난 대화 기록' }).click();
    await page.getByRole('button', { name: /질문 1회/ }).click();
    await page.getByText('지난 대화에서 남긴 답변').waitFor();
    assert.equal(await page.getByText(sharedProfile.openingMessage, { exact: true }).count(), 1);

    const blocked = await fixture(browser, 'blocked');
    try {
      await blocked.page.goto(origin + classUrl + '/chatbots/fox');
      await blocked.page.getByText('이 계정은 아직 AI 대화를 이용할 수 없어요.', { exact: false }).waitFor();
      assert.equal(await blocked.page.getByText(conversation, { exact: true }).count(), 0);
      await blocked.page.getByRole('button', { name: '친구의 해석 확인하기' }).click();
      await blocked.page.locator('.shared-interpretation-text').waitFor();
      assert.equal(await blocked.page.locator('.shared-interpretation-text').textContent(), original);
    } finally {
      await blocked.context.close();
    }

    const outsider = await fixture(browser, 'outsider');
    try {
      await outsider.page.goto(origin + classUrl + '/chatbots/fox');
      await outsider.page.getByRole('alert').getByText('볼 수 있는 학급을 찾지 못했어요.').waitFor();
      assert.equal(await outsider.page.getByRole('button', { name: '친구의 해석 확인하기' }).count(), 0);
    } finally {
      await outsider.context.close();
    }

    const teacher = await fixture(browser, 'teacher');
    try {
      await teacher.page.goto(origin + '/teacher' + classUrl + '/chatbots/fox');
      await teacher.page.getByRole('heading', { name: '친구가 해석한 등장인물' }).waitFor();
      await teacher.page.getByRole('button', { name: '이 학급에서 공유 해제' }).waitFor();
      assert.equal(teacher.chatTurns(), 0);
      await teacher.page.getByRole('button', { name: '대화하기', exact: true }).click();
      await teacher.page.getByRole('textbox', { name: '인물에게 묻고 싶은 말' }).waitFor();
      await teacher.page.getByText(sharedProfile.openingMessage, { exact: true }).waitFor();
    } finally {
      await teacher.context.close();
    }
    await allowed.context.close();
  } finally {
    await browser.close();
  }
});

test('library handles lookup errors, book registration, preselected creation, and class book navigation', async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    const { page, librarySaves, recoverLibrary } = await fixture(browser, 'library-error');
    await page.goto(origin + '/library');
    await page.getByRole('alert').getByText('서재를 연결하지 못했어요.').waitFor();
    recoverLibrary();
    await page.getByRole('button', { name: '다시 시도' }).click();
    await page.getByText('아직 등록한 책이 없어요').waitFor();

    await page.getByRole('button', { name: '책 등록하기' }).click();
    let dialog = page.getByRole('dialog');
    const query = dialog.getByRole('searchbox', { name: '검색어' });
    await query.fill('오류');
    await query.press('Enter');
    await dialog.getByRole('alert').getByText('지금은 책 검색을 사용할 수 없어요.').waitFor();
    await query.fill('없음');
    await query.press('Enter');
    await dialog.getByText('검색한 책을 찾지 못했어요.', { exact: false }).waitFor();
    await dialog.getByRole('tab', { name: '직접 입력하기' }).click();
    await dialog.getByRole('textbox', { name: '책 제목' }).fill('처음 읽은 책');
    await dialog.getByRole('textbox', { name: '작가 이름 (선택)' }).fill('첫 작가');
    await dialog.getByRole('button', { name: '이 책 선택' }).click();
    await page.getByText('나의 서재에 책을 등록했어요.').waitFor();

    await page.getByRole('button', { name: '책 등록하기' }).click();
    dialog = page.getByRole('dialog');
    await dialog.getByRole('searchbox', { name: '검색어' }).fill(card.bookTitle);
    await dialog.getByRole('button', { name: '검색하기' }).click();
    await dialog.getByText('테스트 출판사').waitFor();
    await dialog.getByRole('button', { name: '더 보기' }).click();
    await dialog.getByText('다른 작가').waitFor();
    await dialog.getByRole('listitem').filter({ hasText: card.bookTitle }).getByRole('button', { name: '이 책 선택' }).click();
    await page.getByText('등록한 책 2권').waitFor();
    const bookLinks = page.getByRole('link').filter({ has: page.locator('.library-cover') });
    assert.match(await bookLinks.first().textContent(), /어린 왕자/);
    await page.getByRole('searchbox').fill('첫 작가');
    assert.equal(await bookLinks.count(), 1);
    await bookLinks.first().click();
    await page.getByRole('heading', { name: '처음 읽은 책' }).waitFor();
    await page.getByRole('link', { name: '이 책으로 챗봇 만들기' }).click();
    assert.equal(await page.getByRole('textbox', { name: '책 제목' }).inputValue(), '처음 읽은 책');
    assert.equal(librarySaves(), 2, 'starting creation does not register a book');

    await page.goto(origin + classUrl);
    await page.getByRole('tab', { name: '우리들의 서재' }).click();
    await page.getByRole('link', { name: /어린 왕자.*공유한 친구 1명/ }).click();
    await page.getByRole('heading', { name: '공유한 친구 1명' }).waitFor();
    assert.equal(await page.getByText(original, { exact: true }).count(), 0);
    await page.getByRole('link', { name: /여우.*대화하기/ }).click();
    await page.waitForURL(`**${classUrl}/chatbots/fox`);
    await page.getByRole('button', { name: '친구의 해석 확인하기' }).waitFor();
  } finally {
    await browser.close();
  }
});

test('ISBN covers are shared across shelf views and failed images show the default', async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    const { page, coverLookups } = await fixture(browser, 'covers');
    await page.goto(origin + '/library');
    const image = page.getByRole('img', { name: '어린 왕자 표지' });
    await image.waitFor();
    await page.waitForFunction(() => document.querySelector('img[alt="어린 왕자 표지"]')?.naturalWidth === 200);
    assert.equal(await image.evaluate((node) => getComputedStyle(node).objectFit), 'contain');
    await page.getByRole('link', { name: /깨진 표지/ }).locator('.library-cover svg').waitFor();
    await page.getByRole('link', { name: /직접 입력한 책/ }).locator('.library-cover svg').waitFor();
    await page.getByRole('link', { name: /어린 왕자.*등장인물 챗봇/ }).click();
    await page.getByRole('heading', { name: '어린 왕자' }).waitFor();
    await image.waitFor();
    await page.getByRole('link', { name: /나의 서재/ }).filter({ has: page.locator('svg.lucide-arrow-left') }).click();
    await page.getByRole('link', { name: '학급의 우리들의 서재 보기' }).click();
    await page.getByRole('link', { name: '4학년 1반' }).click();
    await image.waitFor();
    await page.getByRole('link', { name: /어린 왕자.*공유한 친구/ }).click();
    await image.waitFor();
    assert.deepEqual(coverLookups.flat().sort(), ['9780061120084', '9780156012195']);
    assert.equal(coverLookups.length, 1);
  } finally {
    await browser.close();
  }
});

test('reading records and reflections support drafting, consent, sharing and owner management', async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    const { page, chatTurns } = await fixture(browser, 'records');
    await page.goto(origin + '/library/existing');
    await page.getByRole('tab', { name: '독서 기록 (0)' }).click();
    await page.getByRole('button', { name: '독서 기록 쓰기' }).click();
    const fourStars = page.getByRole('radio', { name: '별 4개' });
    await fourStars.check();
    assert.equal(await fourStars.isChecked(), true);
    await fourStars.press('ArrowLeft');
    assert.equal(await page.getByRole('radio', { name: '별 3개' }).isChecked(), true);
    const noRating = page.getByRole('radio', { name: '별점 남기지 않기' });
    await noRating.check();
    assert.equal(await noRating.isChecked(), true);

    const scene = page.getByRole('textbox', { name: /가장 기억에 남는 장면/ });
    await scene.fill('여우와 별을 보는 장면이 기억나요.');
    await page.getByRole('link', { name: '나의 서재', exact: true }).last().click();
    await page.getByText('아직 저장하지 않은 내용이 있어요.', { exact: false }).waitFor();
    await page.getByRole('button', { name: '계속 작성하기' }).click();
    assert.equal(await scene.inputValue(), '여우와 별을 보는 장면이 기억나요.');
    await page.getByRole('button', { name: '기록 저장하기' }).click();
    await page.getByRole('tab', { name: '독서 기록 (1)' }).waitFor();
    await page.getByText('나와 선생님만 보기', { exact: true }).waitFor();
    await page.getByRole('button', { name: '수정 및 공개 범위 변경' }).click();
    await page.getByRole('radio', { name: '학급 친구들과 함께 보기' }).check();
    await page.getByRole('checkbox', { name: '4학년 1반' }).check();
    await page.getByRole('button', { name: '기록 저장하기' }).click();
    await page.getByText('공유 중 · 4학년 1반').waitFor();
    assert.equal(await page.getByRole('button', { name: '서재에서 책 삭제' }).isDisabled(), true);

    await page.goto(origin + classUrl + '/books/isbn_9780156012195');
    const shared = page.getByRole('region', { name: '친구들의 독서 기록' });
    await shared.getByText(/별친구 · 작성일/).waitFor();
    await shared.getByText('기록 읽기').click();
    await shared.getByText('여우와 별을 보는 장면이 기억나요.').waitFor();

    await page.goto(origin + classUrl + '/chatbots/fox');
    assert.equal(await page.getByRole('button', { name: '나의 생각 돌아보기' }).count(), 0);
    await page.getByText('이 계정은 아직 AI 대화를 이용할 수 없어요.', { exact: false }).waitFor();
    await page.getByRole('button', { name: '친구의 해석 확인하기' }).click();
    await page.getByRole('button', { name: '나의 생각 돌아보기' }).click();
    await page.getByRole('textbox', { name: /친구의 해석을 접한 후/ }).fill('내 해석을 계속 이어가고 싶어요.');
    await page.getByRole('button', { name: '기록 저장하기' }).click();
    await page.getByRole('alert').getByText(/등록하는 데 동의/).waitFor();
    await page.getByRole('checkbox', { name: /나의 서재에 함께 등록/ }).check();
    await page.getByRole('button', { name: '기록 저장하기' }).click();
    await page.getByRole('link', { name: '나의 서재에서 보기' }).click();
    await page.getByRole('tab', { name: '해석 탐색 기록 (1)' }).waitFor();
    await page.getByRole('button', { name: '삭제', exact: true }).click();
    await page.getByRole('button', { name: '기록 삭제하기' }).click();
    await page.getByText('기록을 삭제했어요.').waitFor();
    assert.equal(chatTurns(), 0);
  } finally {
    await browser.close();
  }
});

test('student and teacher navigation omit retired activity and bookmarked URLs return home', async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    const paths = (locator) => locator.evaluateAll((links) => links.map((link) => link.getAttribute('href')));
    const student = await fixture(browser, 'student');
    await student.page.goto(origin + '/hot-seating');
    await student.page.waitForURL(origin + '/');
    const studentLinks = ['/', '/create', '/chat', '/library', '/classes', '/mypage'];
    const studentNav = student.page.getByRole('navigation', { name: '모바일 빠른 메뉴' }).getByRole('link');
    await studentNav.first().waitFor();
    assert.deepEqual(await paths(studentNav), studentLinks);
    assert.deepEqual(await paths(student.page.locator('.activity-grid a')), ['/create', '/chat', '/library']);
    await student.page.setViewportSize({ width: 1440, height: 900 });
    assert.deepEqual(await paths(student.page.locator('.app-sidebar nav a')), studentLinks);

    const teacher = await fixture(browser, 'teacher');
    await teacher.page.goto(origin + '/teacher/hot-seating');
    await teacher.page.waitForURL(origin + '/');
    await teacher.page.goto(origin + '/teacher');
    const teacherLinks = ['/teacher', '/teacher/classes', '/teacher/students', '/teacher/chatbots', '/teacher/records'];
    const teacherNav = teacher.page.getByRole('navigation', { name: '모바일 빠른 메뉴' }).getByRole('link');
    await teacherNav.first().waitFor();
    assert.deepEqual(await paths(teacherNav), teacherLinks);
    const summaryLinks = teacher.page.locator('.teacher-stats-grid a');
    await summaryLinks.first().waitFor();
    assert.deepEqual(await paths(summaryLinks), [
      `/teacher/students?classId=${classId}`,
      `/teacher/records?classId=${classId}`,
      `/teacher/chatbots?classId=${classId}`,
      `/teacher/chatbots?classId=${classId}&sort=sessions`,
    ]);
    await teacher.page.setViewportSize({ width: 1440, height: 900 });
    assert.deepEqual(await paths(teacher.page.locator('.app-sidebar nav a')), teacherLinks);
  } finally {
    await browser.close();
  }
});


test('portrait tablet menu preserves keyboard focus and protects chatbot drafts when navigating', async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    const { page } = await fixture(browser, 'student');
    await page.setViewportSize({ width: 820, height: 1180 });
    await page.goto(origin + '/create');
    assert.equal(await page.locator('.app-sidebar').isVisible(), false);
    const menu = page.getByRole('button', { name: '전체 메뉴 열기' });
    await menu.click();
    const drawer = page.getByRole('dialog', { name: '전체 메뉴' });
    await drawer.waitFor();
    assert.equal(await drawer.getByRole('button', { name: '메뉴 닫기' }).evaluate((button) => button === document.activeElement), true);
    await page.keyboard.press('Escape');
    await drawer.waitFor({ state: 'hidden' });
    assert.equal(await menu.evaluate((button) => button === document.activeElement), true);

    const book = page.getByRole('textbox', { name: /책 제목/ });
    await book.fill('어린 왕자');
    await menu.click();
    await drawer.getByRole('link', { name: '나의 서재' }).click();
    const warning = page.getByRole('dialog', { name: '챗봇 작성을 그만할까요?' });
    await warning.getByRole('button', { name: '계속 작성하기' }).click();
    assert.equal(await book.inputValue(), '어린 왕자');
    await menu.click();
    await drawer.getByRole('link', { name: '나의 서재' }).click();
    await warning.getByRole('button', { name: '저장 없이 나가기' }).click();
    await page.waitForURL(origin + '/library');

    await page.setViewportSize({ width: 1180, height: 820 });
    assert.equal(await page.locator('.app-sidebar').isVisible(), true);
    assert.equal(await menu.isVisible(), false);

    await page.goto(origin + '/create');
    await fillDemoDraft(page);
    await page.getByRole('button', { name: '챗봇 저장하기' }).click();
    await page.waitForURL(origin + '/chat');
  } finally {
    await browser.close();
  }
});

async function fillDemoDraft(page) {
  for (const [label, value] of [
    [/책 제목/, '어린 왕자'], [/등장인물 이름/, '여우'], [/이 인물을 선택한 이유/, '친구를 소중하게 생각해서요.'],
  ]) await page.getByRole('textbox', { name: label }).fill(value);
  await page.getByRole('button', { name: '다음 단계' }).click();
  for (const [label, value] of [
    [/어떤 성격/, '다정해요.'], [/어떤 말투/, '천천히 말해요.'], [/어떤 일을/, '어린 왕자를 만났어요.'],
    [/어떤 생각이나 마음/, '친구가 생겨 기뻤어요.'], [/왜 그렇게/, '매일 같은 시각에 오라고 했어요.'],
  ]) await page.getByRole('textbox', { name: label }).fill(value);
  await page.getByRole('button', { name: '인물 프로필 보기' }).click();
}


test('character profile can be regenerated, manually customized, saved and read after reload', async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    const { page, profileCalls } = await fixture(browser, 'profile-student');
    await page.goto(origin + '/create');
    await fillDemoDraft(page);
    await page.getByText('친구가 되려면 시간이 필요해.', { exact: true }).waitFor();
    await page.getByRole('button', { name: '이모지 변경' }).click();
    await page.getByRole('button', { name: '고양이', exact: true }).click();
    await page.getByRole('button', { name: '이전 단계', exact: true }).click();
    await page.getByRole('button', { name: '인물 프로필 보기' }).click();
    await page.getByText('친구가 되려면 시간이 필요해.', { exact: true }).waitFor();
    assert.equal(profileCalls(), 1);
    await page.getByRole('button', { name: '첫인사 다시 만들기' }).click();
    await page.getByText('오늘은 네 마음 이야기가 궁금해.', { exact: true }).waitFor();
    assert.equal(profileCalls(), 2);
    await page.getByRole('button', { name: '첫인사 직접 수정' }).click();
    await page.getByRole('textbox', { name: /첫인사 직접 쓰기/ }).fill('반가워. 밀밭에서 함께 기다리자.');
    await page.getByRole('button', { name: '챗봇 저장하기' }).click();
    await page.waitForURL(origin + '/chat');
    await page.goto(origin + '/chat/fox');
    await page.reload();
    await page.getByText('반가워. 밀밭에서 함께 기다리자.', { exact: true }).waitFor();
    assert.equal(await page.locator('.draft-chat__header .character-emoji').textContent(), '🐱');
    await page.goto(origin + '/create?edit=fox');
    await page.getByRole('button', { name: '다음 단계' }).click();
    await page.getByRole('button', { name: '인물 프로필 보기' }).click();
    await page.getByText('반가워. 밀밭에서 함께 기다리자.', { exact: true }).waitFor();
    assert.equal(profileCalls(), 2);
    await page.getByRole('button', { name: '이모지 변경' }).click();
    await page.getByRole('button', { name: '부엉이', exact: true }).click();
    await page.getByRole('button', { name: '챗봇 저장하기' }).click();
    await page.waitForURL(origin + '/chat');
    await page.goto(origin + '/chat/fox');
    await page.getByText('반가워. 밀밭에서 함께 기다리자.', { exact: true }).waitFor();
    assert.equal(await page.locator('.draft-chat__header .character-emoji').textContent(), '🦉');
  } finally {
    await browser.close();
  }
});

test('a profile quota error leaves the local emoji and default greeting available to save', async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    const { page, profileCalls } = await fixture(browser, 'profile-unavailable');
    await page.goto(origin + '/create');
    await fillDemoDraft(page);
    await page.getByText(/지금은 첫인사 생성 한도를 다 썼어요/).waitFor();
    assert.equal(profileCalls(), 1);
    assert.equal(await page.locator('.character-profile-preview .character-emoji').textContent(), '🦊');
    await page.getByRole('button', { name: '챗봇 저장하기' }).click();
    await page.waitForURL(origin + '/chat');
    const stored = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)), draftStorageKey);
    assert.equal(stored.avatarEmoji, '🦊');
    assert.match(stored.openingMessage, /어서 와/);
  } finally {
    await browser.close();
  }
});


test('student footprint counts unique recorded books and completed sessions and distinguishes errors from zero', async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    const { context, page } = await fixture(browser, 'footprint');
    const entries = [{ id: 'one', isbn: '9780156012195' }, { id: 'duplicate', isbn: '9780156012195' }, { id: 'reflection-only' }];
    let fail = true;
    let showBooks = true;
    await context.route('**/api/library**', (route) => {
      const bookId = new URL(route.request().url()).searchParams.get('bookId');
      if (!bookId) return route.fulfill({ json: showBooks ? entries : [] });
      if (fail) return route.fulfill({ status: 503, json: { error: '테스트 오류' } });
      const book = entries.find(({ id }) => id === bookId);
      return route.fulfill({ json: { ...book, records: bookId === 'reflection-only'
        ? [{ kind: 'reflection' }] : [{ kind: 'reading' }, { kind: 'reading' }] } });
    });
    await page.goto(origin + '/');
    const stats = page.getByRole('region', { name: '나의 독서 발자취' });
    const books = stats.locator('.reading-stat-card').filter({ hasText: '기록한 책' });
    await books.getByText('조회 실패').waitFor();
    await stats.locator('.reading-stat-card').filter({ hasText: '인물과의 대화' }).getByText('1', { exact: true }).waitFor();
    fail = false;
    await stats.getByRole('button', { name: '다시 불러오기' }).click();
    await books.getByText('1', { exact: true }).waitFor();
    await stats.locator('.reading-stat-card').filter({ hasText: '만든 챗봇' }).getByText('1', { exact: true }).waitFor();
    showBooks = false;
    await page.reload();
    await books.getByText('0', { exact: true }).waitFor();
  } finally {
    await browser.close();
  }
});


test('unjoined students can create locally and read personal chat history without AI generation', async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    const { page } = await fixture(browser, 'unjoined');
    await page.goto(origin + '/create');
    await fillDemoDraft(page);
    const preview = page.locator('.character-profile-preview');
    await preview.getByText(AI_CLASS_REQUIRED_MESSAGE, { exact: false }).waitFor();
    const join = preview.getByRole('link', { name: '학급 참여하기' });
    assert.equal(await join.getAttribute('href'), '/classes');
    assert.equal(await preview.getByRole('button', { name: '첫인사 다시 만들기' }).isDisabled(), true);
    await preview.getByRole('button', { name: '첫인사 직접 수정' }).click();
    await preview.getByRole('textbox', { name: /첫인사 직접 쓰기/ }).fill('오늘도 이야기를 들려줄게.');
    await page.getByRole('button', { name: '챗봇 저장하기' }).click();
    await page.waitForURL(origin + '/chat');
    await page.getByRole('tab', { name: '지난 대화 기록' }).click();
    const history = page.getByRole('region', { name: '나의 지난 대화' });
    await history.getByRole('button', { name: /여우.*질문 1회/ }).click();
    await history.getByText('지난 대화에서 남긴 답변').waitFor();
  } finally {
    await browser.close();
  }
});
