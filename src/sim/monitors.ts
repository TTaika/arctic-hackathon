// Keenable Monitors: watch a product's category for new pages.
// Built on the official `keenable` SDK; field names come from node_modules/keenable/dist/index.d.ts.
// Docs: docs/keenable-notes.md (Monitors) and https://docs.keenable.ai/products/monitors
import { createHash } from 'node:crypto';
import { Keenable, type Monitor, type MonitorResult, type Monitors } from 'keenable';
import { domainOf } from '../../shared/domains.ts';
import { env } from '../../shared/env.ts';
import type { ProductProfile, QueryIntent, SimQuery } from '../../shared/types.ts';

/** Results a monitor run returns at most (the API allows 1 to 100). */
const MAX_RESULTS_PER_RUN = 20;
/** Without a schedule a search monitor runs only on trigger(), so give it a daily run. */
const SCHEDULE = { type: 'interval', value: '1d' } as const;
/** Statuses a monitor can be reused from. 'disabled' and 'completed' get a new monitor. */
const REUSABLE: readonly string[] = ['active', 'paused'];
/**
 * Safety cap when paging through lists. The org limit is 100 active monitors, so this is
 * far more pages than a real monitor list needs.
 */
const MAX_LIST_PAGES = 10;
/** Tag on every monitor we make, so list() can find ours by metadata. */
const APP_TAG = 'lifo';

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

// ---------- client ----------

/** The part of the SDK's `client.monitors` we use. Tests pass a fake. */
export type MonitorsClient = Pick<Monitors, 'create' | 'list' | 'results'>;

export class MonitorError extends Error {}

let defaultClient: MonitorsClient | undefined;

/** `new Keenable({ apiKey }).monitors`, with the key from the same env var shared/keenable.ts uses. */
function monitorsClient(): MonitorsClient {
  if (defaultClient) return defaultClient;
  const apiKey = env('KEENABLE_API_KEY');
  if (!apiKey) throw new MonitorError('Keenable monitors need KEENABLE_API_KEY (there is no keyless tier). Add it to .env.');
  defaultClient = new Keenable({ apiKey }).monitors;
  return defaultClient;
}

// ---------- monitors ----------

/** Our active or paused search monitor for this key and topic, via list() filtered by our metadata. */
async function findMonitor(client: MonitorsClient, key: string, topic: string): Promise<Monitor | undefined> {
  let cursor: string | undefined;
  for (let page = 0; page < MAX_LIST_PAGES; page++) {
    const list = await client.list({ metadata: { app: APP_TAG, key }, ...(cursor ? { cursor } : {}) });
    const hit = list.data.find(
      (m) => m.type === 'search' && m.search?.query.trim() === topic && REUSABLE.includes(m.status),
    );
    if (hit) return hit;
    if (!list.hasMore || !list.nextCursor || list.nextCursor === cursor) return undefined;
    cursor = list.nextCursor;
  }
  return undefined;
}

/**
 * One Keenable search monitor for the product's category, run daily. Idempotent: it reuses
 * an active or paused monitor with the same topic (found by its metadata), and the create
 * carries an idempotency key derived from the product domain and the topic.
 * Mind the org limit of 100 active monitors: every new category topic makes one more.
 */
export async function watchCategory(
  profile: ProductProfile,
  queries: SimQuery[],
  client: MonitorsClient = monitorsClient(),
): Promise<{ id: string; topic: string }> {
  const topic = buildTopic(profile, queries);
  const key = idempotencyKey(profile.domain, topic);
  const existing = await findMonitor(client, key, topic);
  if (existing) return { id: existing.id, topic };

  const created = await client.create({
    type: 'search',
    search: { query: topic, maxResults: MAX_RESULTS_PER_RUN },
    name: `LIFO: ${profile.name} / ${profile.category}`.slice(0, 200),
    schedule: SCHEDULE,
    metadata: { app: APP_TAG, key, domain: profile.domain.toLowerCase() },
    idempotencyKey: key,
  });
  return { id: created.id, topic };
}

export interface MonitorPage {
  url: string;
  /** domainOf(url) from shared/domains.ts. */
  domain: string;
  title: string;
  /** ISO time the monitor accepted the page (matchedAt), else when it was read or published; null if the API gave none. */
  foundAt: string | null;
}

function toPage(r: MonitorResult): MonitorPage {
  return {
    url: r.url,
    domain: domainOf(r.url),
    title: r.title ?? '',
    foundAt: r.matchedAt ?? r.acquiredAt ?? r.publishedAt ?? null,
  };
}

/**
 * New pages the monitor has found, newest first, one per story. Monitors only match pages
 * published after creation, so an empty list right after creating one is normal.
 */
export async function monitorResults(id: string, client: MonitorsClient = monitorsClient()): Promise<MonitorPage[]> {
  const out: MonitorPage[] = [];
  const seen = new Set<string>();
  let cursor: string | undefined;
  for (let page = 0; page < MAX_LIST_PAGES; page++) {
    const list = await client.results(id, cursor ? { cursor } : {});
    for (const r of list.data) {
      if (!r.url || seen.has(r.url)) continue;
      seen.add(r.url);
      out.push(toPage(r));
    }
    if (!list.hasMore || !list.nextCursor || list.nextCursor === cursor) break;
    cursor = list.nextCursor;
  }
  return out;
}
