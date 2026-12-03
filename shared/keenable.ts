// Keenable client: search, Time Machine search, page fetch. Cached and rate limited.
// Docs: docs/keenable-notes.md and https://docs.keenable.ai
import { cached, limiter, sleep } from './cache.ts';
import { domainOf } from './domains.ts';
import { env } from './env.ts';
import type { SearchHit, SearchMethod } from './types.ts';

const BASE = 'https://api.keenable.ai';
const APP_TITLE = 'LIFO agent visibility';
// The organization limit is 10 requests per second. Stay under it.
const limit = limiter(8, 8);

/** null = not tried yet, true = works, false = the organization does not have the feature. */
let timeMachineEnabled: boolean | null = null;

export class KeenableError extends Error {
  constructor(
    message: string,
    public status: number,
    public code?: string,
  ) {
    super(message);
  }
}

async function post<T>(path: string, body: unknown): Promise<T> {
  const key = env('KEENABLE_API_KEY');
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (key) headers['X-API-Key'] = key;
  else headers['X-Keenable-Title'] = APP_TITLE;

  for (let attempt = 0; ; attempt++) {
    const res = await limit(() => fetch(BASE + path, { method: 'POST', headers, body: JSON.stringify(body) }));
    if (res.ok) return (await res.json()) as T;
    const text = await res.text();
    let parsed: { error?: string; code?: string; retry_after_seconds?: number } = {};
    try {
      parsed = JSON.parse(text);
    } catch {
      // not JSON
    }
    const retryable = res.status === 429 || res.status >= 500;
    if (retryable && attempt < 4) {
      const wait = Number(res.headers.get('Retry-After')) || parsed.retry_after_seconds || 2 ** attempt;
      await sleep(wait * 1000);
      continue;
    }
    throw new KeenableError(`Keenable ${path} ${res.status}: ${parsed.error ?? text.slice(0, 200)}`, res.status, parsed.code);
  }
}

interface RawResult {
  title?: string;
  url: string;
  snippet?: string;
  published_at?: string;
  acquired_at?: string;
}

function toHits(results: RawResult[] | undefined): SearchHit[] {
  return (results ?? []).map((r, i) => ({
    rank: i + 1,
    url: r.url,
    domain: domainOf(r.url),
    title: r.title ?? '',
    snippet: r.snippet ?? '',
    publishedAt: r.published_at,
    acquiredAt: r.acquired_at,
  }));
}

export interface SearchOptions {
  /** 'YYYY-MM-DD'. Omit for today's web. */
  asOf?: string;
  maxResults?: number;
  snippetMaxLength?: number;
}

export interface SearchResult {
  method: SearchMethod;
  hits: SearchHit[];
}

/**
 * Searches the web the way an agent would.
 * With `asOf` it uses Time Machine (the web as captured on that date). If the organization
 * does not have Time Machine, it falls back to a normal search limited to pages published
 * before that date and reports method 'published-before'. Callers must show which one ran.
 */
export async function search(query: string, opts: SearchOptions = {}): Promise<SearchResult> {
  const maxResults = opts.maxResults ?? 10;
  const snippetMaxLength = opts.snippetMaxLength ?? 300;
  const hasKey = Boolean(env('KEENABLE_API_KEY'));

  if (!opts.asOf) {
    // Live results change, so the cache key carries today's date.
    const today = new Date().toISOString().slice(0, 10);
    return cached('keenable-live', { query, maxResults, snippetMaxLength, today }, async () => {
      const r = await post<{ results: RawResult[] }>(hasKey ? '/v1/search' : '/v1/search/public', {
        query,
        max_results: maxResults,
        snippet_max_length: snippetMaxLength,
      });
      return { method: 'live' as const, hits: toHits(r.results) };
    });
  }

  const asOfTime = `${opts.asOf}T00:00:00Z`;
  if (hasKey && timeMachineEnabled !== false) {
    try {
      const result = await cached('keenable-tm', { query, asOf: opts.asOf, maxResults, snippetMaxLength }, async () => {
        const r = await post<{ results: RawResult[] }>('/v1/time-machine/search', {
          query,
          as_of: asOfTime,
          max_results: maxResults,
          snippet_max_length: snippetMaxLength,
        });
        return { method: 'time-machine' as const, hits: toHits(r.results) };
      });
      timeMachineEnabled = true;
      return result;
    } catch (e) {
      if (e instanceof KeenableError && e.status === 403) timeMachineEnabled = false;
      else throw e;
    }
  }

  return cached('keenable-before', { query, asOf: opts.asOf, maxResults, snippetMaxLength }, async () => {
    const r = await post<{ results: RawResult[] }>(hasKey ? '/v1/search' : '/v1/search/public', {
      query,
      published_before: asOfTime,
      max_results: maxResults,
      snippet_max_length: snippetMaxLength,
    });
    return { method: 'published-before' as const, hits: toHits(r.results) };
  });
}

/** Whether Time Machine works for this key. null until the first dated search has run. */
export function timeMachineStatus(): boolean | null {
  return timeMachineEnabled;
}

export interface FetchedPage {
  url: string;
  ok: boolean;
  title?: string;
  author?: string;
  publishedAt?: string;
  /** Markdown text of the page, cut to maxChars. '' when the fetch failed. */
  content: string;
  error?: string;
}

/** Reads pages as markdown. Failed pages come back with ok=false, never as an exception. */
export async function fetchPages(urls: string[], opts: { maxChars?: number } = {}): Promise<FetchedPage[]> {
  const maxChars = opts.maxChars ?? 8000;
  const hasKey = Boolean(env('KEENABLE_API_KEY'));
  const batchSize = hasKey ? 20 : 10;
  const out: FetchedPage[] = [];
  const batches: string[][] = [];
  for (let i = 0; i < urls.length; i += batchSize) batches.push(urls.slice(i, i + batchSize));

  await Promise.all(
    batches.map(async (batch, bi) => {
      const pages = await cached('keenable-fetch', { batch, maxChars }, async () => {
        try {
          const r = await post<{ results: any[] }>(hasKey ? '/v1/fetch' : '/v1/fetch/public', {
            urls: batch,
            content: { max_chars: maxChars },
          });
          return batch.map((url, i): FetchedPage => {
            const p = r.results?.[i];
            if (!p || p.error) return { url, ok: false, content: '', error: p?.error?.message ?? 'no result' };
            return { url, ok: true, title: p.title, author: p.author, publishedAt: p.published_at, content: p.content ?? '' };
          });
        } catch (e) {
          return batch.map((url): FetchedPage => ({ url, ok: false, content: '', error: (e as Error).message }));
        }
      });
      pages.forEach((p, i) => (out[bi * batchSize + i] = p));
    }),
  );
  return out;
}
