// Keenable Monitors: watch a product's category for new pages.
// Docs: docs/keenable-notes.md (Monitors) and https://docs.keenable.ai/products/monitors
import { createHash } from 'node:crypto';
import { sleep } from '../../shared/cache.ts';
import { domainOf } from '../../shared/domains.ts';
import { env } from '../../shared/env.ts';
import type { ProductProfile, QueryIntent, SimQuery } from '../../shared/types.ts';

// UNVERIFIED: from docs not yet read. Every path and field name the HTTP layer relies on
// lives here. The base URL and X-API-Key header match shared/keenable.ts (verified there).
// Fix these once the Monitors REST reference is in docs/.
export const API = {
  base: 'https://api.keenable.ai',
  createPath: '/v1/monitors', // POST
  listPath: '/v1/monitors', // GET
  resultsPath: (id: string) => `/v1/monitors/${encodeURIComponent(id)}/results`, // GET
  /** Create body: the kind of monitor and the plain-words topic. */
  typeField: 'type',
  typeSearch: 'search',
  topicField: 'query',
  /** Where a monitor object might keep its topic, first match wins. */
  topicKeys: ['query', 'topic', 'description', 'prompt'],
  idKeys: ['id', 'monitor_id'],
  statusKey: 'status',
  /** Statuses a monitor can be reused from. 'disabled' and 'completed' get a new monitor. */
  reusableStatuses: ['active', 'paused'],
  /** Wrappers a list response might use, first array found wins. A bare array also works. */
  listKeys: ['data', 'monitors', 'results', 'items'],
  /** Pagination cursor in a list response and the query param that sends it back. */
  cursorKeys: ['next_cursor', 'cursor', 'next'],
  cursorParam: 'cursor',
  /** Wrappers a results response might use. */
  resultKeys: ['data', 'results', 'items'],
  /** A result may be a run holding several pages under one of these keys. */
  nestedPageKeys: ['items', 'pages', 'results'],
  /** A page may sit under one of these keys inside a result. */
  pageObjectKeys: ['page', 'document'],
  urlKeys: ['url', 'link'],
  titleKeys: ['title', 'name'],
  timeKeys: ['found_at', 'detected_at', 'created_at', 'published_at', 'acquired_at'],
} as const;

/** Safety cap when paging through the monitor list. The org limit is 100 active monitors. */
const MAX_LIST_PAGES = 10;

/** Intents in the order we prefer them for a topic. 'brand' never goes into a topic. */
const INTENT_ORDER: QueryIntent[] = ['need', 'use-case', 'alternative', 'comparison', 'category', 'budget'];

/**
 * The 3 or 4 strongest queries for a category monitor: never ones that name the product,
 * and spread across intents (one per intent first, then a second round if needed).
 */
export function topicQueries(queries: SimQuery[], max = 4): SimQuery[] {
  const byIntent = new Map<QueryIntent, SimQuery[]>();
  for (const q of queries) {
    if (q.namesProduct || q.intent === 'brand') continue;
    const list = byIntent.get(q.intent) ?? [];
    if (!list.some((x) => x.text.toLowerCase() === q.text.toLowerCase())) list.push(q);
    byIntent.set(q.intent, list);
  }
  const picked: SimQuery[] = [];
  for (let round = 0; picked.length < max; round++) {
    let added = false;
    for (const intent of INTENT_ORDER) {
      const q = byIntent.get(intent)?.[round];
      if (q && picked.length < max) {
        picked.push(q);
        added = true;
      }
    }
    if (!added) break;
  }
  return picked;
}

/** Plain-words topic for a search monitor: the category plus example questions buyers ask. */
export function buildTopic(profile: ProductProfile, queries: SimQuery[]): string {
  const examples = topicQueries(queries).map((q) => q.text.trim().replace(/[.?!]+$/, ''));
  const head = `New pages about ${profile.category.trim()}`;
  return examples.length ? `${head}, such as: ${examples.join('; ')}.` : `${head}.`;
}

/** Same product domain and topic always give the same key, so a retried create is safe. */
export function idempotencyKey(domain: string, topic: string): string {
  const hash = createHash('sha256').update(`${domain.toLowerCase()}\n${topic}`).digest('hex').slice(0, 32);
  return `lifo-monitor-${hash}`;
}

// ---------- HTTP ----------

export class MonitorError extends Error {
  constructor(
    message: string,
    public status?: number,
  ) {
    super(message);
  }
}

type Json = Record<string, unknown>;

/** Reads the error text from the likely shapes: {error: "..."}, {error: {message}}, {message}, {detail}. */
function errorText(body: string): string {
  try {
    const p = JSON.parse(body) as Json;
    const e = p.error;
    if (typeof e === 'string') return e;
    if (e && typeof e === 'object' && typeof (e as Json).message === 'string') return (e as Json).message as string;
    if (typeof p.message === 'string') return p.message;
    if (typeof p.detail === 'string') return p.detail;
  } catch {
    // not JSON
  }
  return body.slice(0, 200) || '(empty body)';
}

async function request(
  method: 'GET' | 'POST',
  path: string,
  opts: { body?: unknown; headers?: Record<string, string> } = {},
): Promise<unknown> {
  const key = env('KEENABLE_API_KEY');
  if (!key) throw new MonitorError('Keenable monitors need KEENABLE_API_KEY (there is no keyless tier). Add it to .env.');
  const headers: Record<string, string> = { 'X-API-Key': key, ...opts.headers };
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json';

  for (let attempt = 0; ; attempt++) {
    const res = await fetch(API.base + path, {
      method,
      headers,
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
    });
    const text = await res.text();
    if (res.ok) {
      if (!text) return {};
      try {
        return JSON.parse(text);
      } catch {
        throw new MonitorError(`Keenable monitors ${method} ${path}: response is not JSON: ${text.slice(0, 200)}`, res.status);
      }
    }
    // 429 and 5xx are worth a few retries. A replayed create is safe thanks to the Idempotency-Key.
    if ((res.status === 429 || res.status >= 500) && attempt < 3) {
      await sleep((Number(res.headers.get('Retry-After')) || 2 ** attempt) * 1000);
      continue;
    }
    throw new MonitorError(`Keenable monitors ${method} ${path} failed with HTTP ${res.status}: ${errorText(text)}`, res.status);
  }
}

// ---------- defensive readers ----------

function asObject(v: unknown): Json | undefined {
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as Json) : undefined;
}

function pickString(obj: Json, keys: readonly string[]): string | undefined {
  for (const k of keys) {
    const v = obj[k];
    if (typeof v === 'string' && v.trim()) return v;
    if (typeof v === 'number') return String(v);
  }
  return undefined;
}

function objects(arr: unknown[]): Json[] {
  return arr.map(asObject).filter((o): o is Json => Boolean(o));
}

/** The array in a list response: a bare array or the first array under a known wrapper key. */
function listOf(body: unknown, keys: readonly string[], what: string): Json[] {
  if (Array.isArray(body)) return objects(body);
  const obj = asObject(body);
  if (obj) for (const k of keys) if (Array.isArray(obj[k])) return objects(obj[k] as unknown[]);
  throw new MonitorError(`Keenable monitors: ${what} response has no list under ${keys.join(' / ')}`);
}

function monitorId(m: Json, what: string): string {
  const id = pickString(m, API.idKeys) ?? pickString(asObject(m.monitor) ?? {}, API.idKeys);
  if (!id) throw new MonitorError(`Keenable monitors: ${what} has no ${API.idKeys.join(' / ')} field`);
  return id;
}

function monitorTopic(m: Json): string | undefined {
  const direct = pickString(m, API.topicKeys);
  if (direct) return direct;
  // The definition may be nested, e.g. {search: {query}} or {config: {query}}.
  for (const k of ['search', 'config', 'params']) {
    const inner = asObject(m[k]);
    const t = inner && pickString(inner, API.topicKeys);
    if (t) return t;
  }
  return undefined;
}

// ---------- monitors ----------

async function findMonitorByTopic(topic: string): Promise<string | undefined> {
  let cursor: string | undefined;
  for (let page = 0; page < MAX_LIST_PAGES; page++) {
    const path = cursor ? `${API.listPath}?${API.cursorParam}=${encodeURIComponent(cursor)}` : API.listPath;
    const body = await request('GET', path);
    for (const m of listOf(body, API.listKeys, 'list monitors')) {
      if (monitorTopic(m)?.trim() !== topic) continue;
      const status = m[API.statusKey];
      if (typeof status === 'string' && !(API.reusableStatuses as readonly string[]).includes(status)) continue;
      return monitorId(m, 'a listed monitor');
    }
    const wrapper = asObject(body);
    const next = wrapper && pickString(wrapper, API.cursorKeys);
    if (!next || next === cursor) return undefined;
    cursor = next;
  }
  return undefined;
}

/**
 * One Keenable search monitor for the product's category. Idempotent: it reuses an existing
 * active or paused monitor with the same topic, and the create carries an Idempotency-Key
 * derived from the product domain and the topic.
 */
export async function watchCategory(profile: ProductProfile, queries: SimQuery[]): Promise<{ id: string; topic: string }> {
  const topic = buildTopic(profile, queries);
  const existing = await findMonitorByTopic(topic);
  if (existing) return { id: existing, topic };

  const body = await request('POST', API.createPath, {
    body: { [API.typeField]: API.typeSearch, [API.topicField]: topic },
    headers: { 'Idempotency-Key': idempotencyKey(profile.domain, topic) },
  });
  const obj = asObject(body);
  if (!obj) throw new MonitorError('Keenable monitors: create response is not an object');
  return { id: monitorId(obj, 'the create response'), topic };
}

export interface MonitorPage {
  url: string;
  /** domainOf(url) from shared/domains.ts. */
  domain: string;
  title: string;
  /** ISO time the monitor found the page (or the run time, or publish time: whichever the API gives). */
  foundAt: string;
}

function toPage(item: Json, runTime: string | undefined): MonitorPage {
  const page = API.pageObjectKeys.map((k) => asObject(item[k])).find(Boolean) ?? item;
  const url = pickString(page, API.urlKeys) ?? pickString(item, API.urlKeys);
  if (!url) throw new MonitorError(`Keenable monitors: a result has no ${API.urlKeys.join(' / ')} field`);
  const foundAt = pickString(item, API.timeKeys) ?? pickString(page, API.timeKeys) ?? runTime;
  if (!foundAt) throw new MonitorError(`Keenable monitors: result ${url} has no ${API.timeKeys.join(' / ')} field`);
  const title = pickString(page, API.titleKeys) ?? pickString(item, API.titleKeys) ?? '';
  return { url, domain: domainOf(url), title, foundAt };
}

/**
 * New pages the monitor has found since it was created. Monitors only match pages published
 * after creation, so an empty list right after creating one is normal, not an error.
 */
export async function monitorResults(id: string): Promise<MonitorPage[]> {
  const body = await request('GET', API.resultsPath(id));
  const out: MonitorPage[] = [];
  const seen = new Set<string>();
  for (const item of listOf(body, API.resultKeys, 'monitor results')) {
    // A result may be one page, or a run holding several pages.
    const nestedKey = API.nestedPageKeys.find((k) => Array.isArray(item[k]));
    const pages = nestedKey ? objects(item[nestedKey] as unknown[]) : [item];
    const runTime = nestedKey ? pickString(item, API.timeKeys) : undefined;
    for (const p of pages) {
      const page = toPage(p, runTime);
      if (seen.has(page.url)) continue;
      seen.add(page.url);
      out.push(page);
    }
  }
  return out;
}
