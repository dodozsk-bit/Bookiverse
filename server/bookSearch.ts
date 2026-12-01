import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import type { Firestore } from 'firebase-admin/firestore';
import { BOOK_COVER_BATCH_SIZE, type BookCoverResults, type BookSearchPage } from '../src/types/library.ts';
import { ClassError } from './classes.ts';

const MINUTE = 60_000;

export function isbn13(raw: unknown) {
  if (typeof raw !== 'string') return undefined;
  return raw.split(/\s+/).map((value) => value.replaceAll('-', '')).find((value) =>
    /^(978|979)\d{10}$/.test(value)
    && [...value].reduce((sum, digit, index) => sum + Number(digit) * (index % 2 ? 3 : 1), 0) % 10 === 0);
}

function clean(value: unknown, limit: number) {
  return typeof value === 'string' ? value.trim().slice(0, limit) : '';
}

function coverUrl(value: unknown) {
  if (typeof value !== 'string' || value.length > 2048) return '';
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password && !url.port
      && ['daumcdn.net', 'kakaocdn.net'].some((host) => url.hostname.endsWith(`.${host}`))
      ? url.href : '';
  } catch { return ''; }
}

function sign(value: string, key: string) {
  return createHmac('sha256', key).update(`book-selection:${value}`).digest('base64url');
}

export function readBookSelection(uid: string, token: unknown, key = process.env.KAKAO_REST_API_KEY?.trim()) {
  const invalid = () => new ClassError(400, '도서 선택 시간이 지났어요. 책을 다시 검색해 주세요.');
  if (!key || typeof token !== 'string' || token.length > 6000) throw invalid();
  const parts = token.split('.');
  if (parts.length !== 2 || !/^[\w-]{43}$/.test(parts[1])) throw invalid();
  if (!timingSafeEqual(Buffer.from(parts[1]), Buffer.from(sign(parts[0], key)))) throw invalid();
  const value = JSON.parse(Buffer.from(parts[0], 'base64url').toString()) as {
    uid: string; expires: number; title: string; author: string; isbn?: string; fingerprint: string;
  };
  if (uid !== value.uid || Date.now() >= value.expires) throw invalid();
  return value;
}

export async function reserveBookSearch(db: Firestore, uid: string) {
  await reserveCalls(db, uid, 'times', 1, 12, 60);
}

export async function reserveBookCovers(db: Firestore, uid: string, count: number) {
  await reserveCalls(db, uid, 'coverTimes', count, 30, 120);
}

async function reserveCalls(db: Firestore, uid: string, field: 'times' | 'coverTimes', count: number,
  minuteLimit: number, hourLimit: number) {
  const ref = db.collection('_bookSearchLimits').doc(uid);
  await db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(ref);
    const now = Date.now();
    const recent = ((snapshot.get(field) ?? []) as number[]).filter((time) => time > now - 60 * MINUTE);
    if (recent.length + count > hourLimit || recent.filter((time) => time > now - MINUTE).length + count > minuteLimit) {
      throw new ClassError(429, '책을 여러 번 검색했어요. 잠시 기다렸다가 다시 검색해 주세요.');
    }
    transaction.set(ref, { [field]: [...recent, ...Array<number>(count).fill(now)] }, { merge: true });
  });
}

async function fetchKakaoBooks(params: URLSearchParams, provider: typeof fetch, key: string) {
  const url = new URL('https://dapi.kakao.com/v3/search/book');
  url.search = params.toString();
  const unavailable = () => new ClassError(502, '책 검색에 연결하지 못했어요. 다시 시도하거나 직접 입력해 주세요.');
  const response = await provider(url, {
    headers: { Authorization: `KakaoAK ${key}` }, redirect: 'error',
    cache: 'no-store', signal: AbortSignal.timeout(5000),
  }).catch(() => { throw unavailable(); });
  if (response.status === 429) throw new ClassError(429, '도서 검색 이용 한도에 도달했어요. 잠시 후 다시 검색하거나 직접 입력해 주세요.');
  if (!response.ok) throw unavailable();
  const data = await response.json().catch(() => null) as {
    meta?: { is_end?: boolean }; documents?: unknown[];
  } | null;
  if (typeof data?.meta?.is_end !== 'boolean' || !Array.isArray(data.documents)) throw unavailable();
  return { documents: data.documents, isEnd: data.meta.is_end };
}

export async function lookupBookCovers(raw: string | null, reserve: (count: number) => Promise<void>,
  provider: typeof fetch = fetch, key = process.env.KAKAO_REST_API_KEY?.trim()): Promise<BookCoverResults> {
  const inputs = (raw ?? '').split(',');
  if (inputs.length > BOOK_COVER_BATCH_SIZE || inputs.some((isbn) => !isbn || isbn13(isbn) !== isbn)) {
    throw new ClassError(400, '책의 ISBN을 확인해 주세요.');
  }
  if (!key) return {};
  const isbns = [...new Set(inputs)];
  await reserve(isbns.length);
  const results = await Promise.allSettled(isbns.map(async (isbn) => {
    const params = new URLSearchParams({ query: isbn, target: 'isbn', size: '10' });
    const { documents } = await fetchKakaoBooks(params, provider, key);
    for (const item of documents.slice(0, 10)) {
      if (!item || typeof item !== 'object') continue;
      const row = item as Record<string, unknown>;
      if (isbn13(row.isbn) !== isbn) continue;
      const cover = coverUrl(row.thumbnail);
      if (cover) return [isbn, cover] as const;
    }
    return [isbn, null] as const;
  }));
  return Object.fromEntries(results.flatMap((result) => result.status === 'fulfilled' ? [result.value] : []));
}

export async function searchBooks(uid: string, params: URLSearchParams, reserve: () => Promise<void>,
  provider: typeof fetch = fetch, key = process.env.KAKAO_REST_API_KEY?.trim()): Promise<BookSearchPage> {
  const query = (params.get('q') ?? '').trim();
  const pageArg = params.get('page') ?? '1';
  const target = params.get('target') ?? 'title';
  if (!query || query.length > 100 || [...query].some((character) => character.charCodeAt(0) < 32)
    || /[\w.+-]+@[\w.-]+\.[a-z]{2,}|(?:\d[ -]?){9,}/i.test(query)
    || !/^(?:[1-9]|[1-4][0-9]|50)$/.test(pageArg) || (target !== 'title' && target !== 'person')
    || ['q', 'page', 'target'].some((param) => params.getAll(param).length > 1)) {
    throw new ClassError(400, '책 제목이나 작가 이름으로 다시 검색해 주세요.');
  }
  if (!key) throw new ClassError(503, '지금은 책 검색을 사용할 수 없어요. 직접 입력해 주세요.');
  await reserve();
  const { documents, isEnd } = await fetchKakaoBooks(
    new URLSearchParams({ query, target, page: pageArg, size: '10' }), provider, key);
  return {
    books: documents.slice(0, 10).flatMap((item) => {
      if (!item || typeof item !== 'object') return [];
      const row = item as Record<string, unknown>;
      const title = clean(row.title, 200);
      if (!title) return [];
      const author = Array.isArray(row.authors)
        ? row.authors.slice(0, 10).map((name) => clean(name, 80)).filter(Boolean).join(', ').slice(0, 200) : '';
      const publisher = clean(row.publisher, 120);
      const isbn = isbn13(row.isbn);
      const fingerprint = createHash('sha256').update(JSON.stringify([
        title, author, publisher, clean(row.datetime, 40), clean(row.url, 2048),
      ])).digest('hex');
      const value = Buffer.from(JSON.stringify({ uid, expires: Date.now() + 60 * MINUTE, title, author, isbn, fingerprint })).toString('base64url');
      return [{ title, author, publisher, cover: coverUrl(row.thumbnail), isbn, selection: `${value}.${sign(value, key)}` }];
    }),
    nextPage: isEnd || pageArg === '50' ? null : Number(pageArg) + 1,
  };
}
