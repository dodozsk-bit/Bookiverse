import assert from 'node:assert/strict';
import { test } from 'node:test';
import libraryApi from '../api/library.ts';
import { isbn13, readBookSelection, searchBooks } from '../server/bookSearch.ts';

const params = (values = {}) => new URLSearchParams({ q: '어린 왕자', ...values });
const noLimit = async () => {};
const key = 'mock-book-provider-key';
const response = (documents: object[], end = true) =>
  Response.json({ meta: { is_end: end }, documents });

test('Kakao search validates and projects provider data, uses safe pagination, and signs choices', async () => {
  const provider: typeof fetch = async (input, init) => {
    const url = new URL(String(input));
    assert.equal(url.origin + url.pathname, 'https://dapi.kakao.com/v3/search/book');
    assert.deepEqual(Object.fromEntries(url.searchParams), { query: '어린 왕자', page: '2', size: '10', target: 'person' });
    assert.equal(new Headers(init?.headers).get('Authorization'), `KakaoAK ${key}`);
    return response([{
      title: '어린 왕자', authors: ['생텍쥐페리'], publisher: '출판사', isbn: '0156012197 9780156012195',
      thumbnail: 'https://search1.daumcdn.net/cover.png', contents: '책 소개', secret: key,
    }, { title: '다른 책', thumbnail: 'https://example.test/forbidden.png' }], false);
  };
  const result = await searchBooks('student', params({ page: '2', target: 'person' }), noLimit, provider, key);
  assert.equal(result.nextPage, 3);
  assert.deepEqual(result.books.map(({ selection, ...book }) => {
    assert.ok(selection);
    return book;
  }), [
    { title: '어린 왕자', author: '생텍쥐페리', publisher: '출판사', isbn: '9780156012195', cover: 'https://search1.daumcdn.net/cover.png' },
    { title: '다른 책', author: '', publisher: '', isbn: undefined, cover: '' },
  ]);
  assert.equal(JSON.stringify(result).includes(key), false);
  const selection = result.books[0].selection;
  assert.equal(readBookSelection('student', selection, key).isbn, '9780156012195');
  assert.throws(() => readBookSelection('outsider', selection, key), { status: 400 });
  assert.throws(() => readBookSelection('student', 'x' + selection, key), { status: 400 });
  assert.equal(isbn13('0156012197 9780156012194'), undefined);
  assert.deepEqual(await searchBooks('student', params({ page: '50' }), noLimit, async () => response([], false), key),
    { books: [], nextPage: null });
});

test('prevents unauthenticated and invalid searches and maps provider errors without secrets', async () => {
  assert.equal((await libraryApi.fetch(new Request('http://local/api/library?action=search&q=book'))).status, 401);
  const never: typeof fetch = async () => { assert.fail('unexpected provider call'); };
  for (const invalid of [
    params({ q: ' ' }), params({ page: '51' }), params({ q: 'x'.repeat(101) }), params({ target: 'isbn' }),
    params({ q: 'student@example.test' }), params({ q: '010-1111-2222' }), new URLSearchParams('q=one&q=two'),
  ]) {
    await assert.rejects(searchBooks('student', invalid, noLimit, never, key), { status: 400 });
  }
  await assert.rejects(searchBooks('student', params(), noLimit, never, ''), { status: 503 });
  await assert.rejects(searchBooks('student', params(), noLimit, async () => new Response(key, { status: 429 }), key), {
    status: 429, message: /이용 한도/,
  });
  for (const downstream of [
    async () => new Response(key, { status: 401 }),
    async () => Response.json({ broken: key }),
    async () => { throw new Error(key); },
  ]) {
    await assert.rejects(searchBooks('student', params(), noLimit, downstream, key), {
      status: 502, message: /책 검색에 연결하지 못했어요/,
    });
  }
});
