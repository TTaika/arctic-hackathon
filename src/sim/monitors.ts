// Keenable Monitors: watch a product's category for new pages.
// Docs: docs/keenable-notes.md (Monitors) and https://docs.keenable.ai/products/monitors
import { createHash } from 'node:crypto';
import type { ProductProfile, QueryIntent, SimQuery } from '../../shared/types.ts';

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
