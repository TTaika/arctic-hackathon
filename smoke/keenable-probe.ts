// Manual probe of the Keenable client: live search, dated search and page fetch.
// Run: npx tsx smoke/keenable-probe.ts "your query"
import '../shared/env.ts';
import { fetchPages, search, timeMachineStatus } from '../shared/keenable.ts';

const q = process.argv[2] ?? 'best privacy friendly web analytics';
const live = await search(q, { maxResults: 5 });
console.log(live.method, live.hits.map((h) => `${h.rank} ${h.domain}`).join(' | '));
for (const asOf of ['2026-06-01', '2025-06-01', '2024-06-01']) {
  const r = await search(q, { maxResults: 5, asOf });
  console.log(asOf, r.method, r.hits.map((h) => `${h.rank} ${h.domain} ${(h.publishedAt ?? '').slice(0, 10)}`).join(' | '));
}
console.log('time machine enabled:', timeMachineStatus());
const [p] = await fetchPages([live.hits[0]?.url ?? 'https://example.com'], { maxChars: 300 });
console.log('fetch', p.ok, p.title, p.content.slice(0, 100).replace(/\n/g, ' '), p.error ?? '');
