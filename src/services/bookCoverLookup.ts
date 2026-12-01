import { BOOK_COVER_BATCH_SIZE, type BookCoverResults } from '../types/library';
import { readBookCovers } from './libraryService';

interface CoverEntry {
  value: Promise<string | null>;
  expires: number;
}

const MAX_CACHED_COVERS = 200;
const MINUTE = 60_000;
const entries = new Map<string, CoverEntry>();
type CoverBatch = Map<string, (cover: string | null, ttl: number) => void>;
const batches = new Map<string, CoverBatch>();

async function flush(uid: string, batch: CoverBatch) {
  batches.delete(uid);
  const isbns = [...batch.keys()];
  for (let offset = 0; offset < isbns.length; offset += BOOK_COVER_BATCH_SIZE) {
    const group = isbns.slice(offset, offset + BOOK_COVER_BATCH_SIZE);
    const results: BookCoverResults = await readBookCovers(uid, group).catch(() => ({}));
    for (const isbn of group) {
      const cover = results[isbn];
      batch.get(isbn)?.(cover ?? null, cover ? 5 * MINUTE : cover === null ? MINUTE : 30_000);
    }
  }
}

export function loadBookCover(uid: string, isbn: string): Promise<string | null> {
  const key = `${uid}:${isbn}`;
  const cached = entries.get(key);
  if (cached && cached.expires > Date.now()) return cached.value;
  entries.delete(key);
  const entry = { value: Promise.resolve<string | null>(null), expires: Infinity };
  entry.value = new Promise((resolve) => {
    let batch = batches.get(uid);
    if (!batch) {
      const next: CoverBatch = new Map();
      batches.set(uid, next);
      batch = next;
      setTimeout(() => void flush(uid, next), 25);
    }
    batch.set(isbn, (cover, ttl) => {
      entry.expires = Date.now() + ttl;
      resolve(cover);
      if (entries.size <= MAX_CACHED_COVERS) return;
      for (const [cachedKey, item] of entries) {
        if (item.expires !== Infinity) entries.delete(cachedKey);
        if (entries.size <= MAX_CACHED_COVERS) break;
      }
    });
  });
  entries.set(key, entry);
  return entry.value;
}
