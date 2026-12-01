import assert from 'node:assert/strict';
import { test } from 'node:test';

const { chromium } = await import(process.env.BOOKIVERSE_PLAYWRIGHT_MODULE ?? 'playwright');
const origin = process.env.BOOKIVERSE_BROWSER_ORIGIN ?? 'http://127.0.0.1:5173';
const classId = 'TestClass00000000001';
const card = { id: 'fox', characterName: '여우', bookTitle: '어린 왕자', creatorNickname: '책친구' };
const original = '조용히 기다려요.\n친구를 오래 생각해요.';
const conversation = '서로 기다리는 시간이 소중했어.';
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
    body: `export const listOwnChatbots = async () => ${JSON.stringify([{ ...card, personality: original }])};
      export const getOwnChatbot = async () => ({});
      export const saveOwnChatbot = async () => {};
      export const deleteOwnChatbot = async () => {};`,
  }));
  await context.route('**/src/services/firebase.ts*', (route) => route.fulfill({
    contentType: 'text/javascript',
    body: 'export const firebaseAuth = { currentUser: {} }, firestoreDb = null, googleAuthProvider = null, isFirebaseConfigured = true;',
  }));
  let interpretationReads = 0;
  let chatTurns = 0;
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
    if (operation === 'card') return route.fulfill({ json: card });
    if (operation === 'interpretation') {
      interpretationReads++;
      return route.fulfill({ json: { card, draft: { personality: original } } });
    }
    return route.fulfill({ json: { id: classId, name: '4학년 1반', ...(role === 'teacher' ? { code: 'TEST22' } : {}) } });
  });
  const localBooks = [];
  let libraryError = mode === 'library-error';
  let librarySaves = 0;
  await context.route(/\/api\/library(?:\?|$)/, (route) => {
    const params = new URL(route.request().url()).searchParams;
    if (route.request().method() === 'POST') {
      const { action, book } = route.request().postDataJSON();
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
    if (params.has('classId')) {
      const item = { id: 'isbn_9780156012195', title: card.bookTitle, author: '생텍쥐페리', friendCount: 1, chatbotCount: 1 };
      return route.fulfill({ json: params.has('bookId') ? { ...item, friends: [card.creatorNickname], chatbots: [card] } : [item] });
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
    return route.fulfill({ json: params.has('bookId')
      ? localBooks.find(({ id }) => id === params.get('bookId')) : localBooks });
  });
  await context.route('**/api/chat?**', (route) => {
    const params = new URL(route.request().url()).searchParams;
    assert.equal(params.get('classId'), classId);
    assert.equal(params.get('chatbotId'), card.id);
    if (mode === 'blocked') return route.fulfill({ status: 403, json: { error: '테스트 계정 전용' } });
    if (route.request().method() === 'POST') {
      assert.deepEqual(route.request().postDataJSON(), { chatbotId: card.id, history: [], question: '무슨 생각을 했니?' });
      chatTurns++;
      return route.fulfill({ json: { reply: conversation } });
    }
    return route.fulfill({ json: { allowed: true } });
  });
  return {
    context, page: await context.newPage(),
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
