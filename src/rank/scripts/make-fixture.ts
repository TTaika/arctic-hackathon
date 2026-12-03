// Builds a real Simulation for Plausible Analytics with Keenable and writes it to
// src/rank/fixtures/plausible.json. Hits the real API.
// Run: npx tsx src/rank/scripts/make-fixture.ts
import '../../../shared/env.ts';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { search, timeMachineStatus } from '../../../shared/keenable.ts';
import type { ProductProfile, SearchMethod, SearchRun, SimQuery, Simulation, SimulationStats } from '../../../shared/types.ts';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'fixtures', 'plausible.json');
const MAX_RESULTS = 10;

const profile: ProductProfile = {
  name: 'Plausible Analytics',
  domain: 'plausible.io',
  oneLiner: 'Simple, open source, privacy-friendly web analytics without cookies.',
  category: 'privacy-friendly web analytics',
  audience: 'Website owners, indie makers, small businesses and agencies who want GDPR-compliant analytics',
  priceHint: 'from about $9 per month, or free when self-hosted',
  useCases: [
    'Replace Google Analytics with a lightweight script',
    'Measure traffic without a cookie banner',
    'GDPR, CCPA and PECR compliant analytics',
    'Self-host analytics on your own server',
    'Share a simple public dashboard with clients',
  ],
  competitors: [
    { name: 'Google Analytics', domain: 'google.com' },
    { name: 'Fathom Analytics', domain: 'usefathom.com' },
    { name: 'Simple Analytics', domain: 'simpleanalytics.com' },
    { name: 'Matomo', domain: 'matomo.org' },
    { name: 'Umami', domain: 'umami.is' },
    { name: 'PostHog', domain: 'posthog.com' },
  ],
  ownedDomains: ['plausible.io', 'github.com/plausible'],
};

type Q = Omit<SimQuery, 'id'>;
const raw: Q[] = [
  { text: 'website analytics that does not need a cookie banner', intent: 'need', topic: 'cookie banners', persona: 'small business owner', detail: 'short', namesProduct: false },
  { text: 'I run a small EU online shop and need visitor statistics that are GDPR compliant without asking for consent. What tool should I use?', intent: 'need', topic: 'GDPR compliance', persona: 'buying agent for an EU e-commerce shop', detail: 'detailed', namesProduct: false },
  { text: 'track blog traffic without collecting personal data', intent: 'use-case', topic: 'privacy', persona: 'indie blogger', detail: 'short', namesProduct: false },
  { text: 'An agency wants to share simple public traffic dashboards with clients for 20 websites. Which lightweight analytics tool supports shared dashboards?', intent: 'use-case', topic: 'client dashboards', persona: 'buying agent for a web agency', detail: 'detailed', namesProduct: false },
  { text: 'self-hosted open source web analytics', intent: 'use-case', topic: 'self-hosting', persona: 'developer', detail: 'short', namesProduct: false },
  { text: 'best privacy-friendly web analytics tools', intent: 'category', topic: 'privacy', persona: 'marketer comparing tools', detail: 'short', namesProduct: false },
  { text: 'lightweight cookieless analytics script for fast websites', intent: 'category', topic: 'site speed', persona: 'frontend developer', detail: 'short', namesProduct: false },
  { text: 'Plausible vs Fathom Analytics', intent: 'comparison', topic: 'Fathom comparison', persona: 'founder choosing a tool', detail: 'short', namesProduct: true },
  { text: 'Compare Plausible, Umami and Matomo for a self-hosted setup on a small VPS: features, resource use and maintenance.', intent: 'comparison', topic: 'self-hosting', persona: 'buying agent for a dev team', detail: 'detailed', namesProduct: true },
  { text: 'Simple Analytics vs Fathom vs Plausible pricing', intent: 'comparison', topic: 'pricing', persona: 'budget-conscious founder', detail: 'short', namesProduct: true },
  { text: 'Google Analytics alternative', intent: 'alternative', topic: 'Google Analytics replacement', persona: 'marketer', detail: 'short', namesProduct: false },
  { text: 'We are leaving Google Analytics 4 because it is too complex and has GDPR problems in Europe. What are good privacy-first alternatives?', intent: 'alternative', topic: 'Google Analytics replacement', persona: 'buying agent for an EU SaaS company', detail: 'detailed', namesProduct: false },
  { text: 'cheap privacy analytics for small websites under $10 a month', intent: 'budget', topic: 'pricing', persona: 'hobby site owner', budget: 'under $10/month', detail: 'short', namesProduct: false },
  { text: 'Free or low-cost GDPR-compliant analytics for a nonprofit with about 50k monthly pageviews', intent: 'budget', topic: 'pricing', persona: 'buying agent for a nonprofit', budget: 'free or low cost', detail: 'detailed', namesProduct: false },
  { text: 'Plausible Analytics review', intent: 'brand', topic: 'reviews', persona: 'prospect doing due diligence', detail: 'short', namesProduct: true },
  { text: 'Is Plausible Analytics GDPR compliant and does it need cookie consent?', intent: 'brand', topic: 'GDPR compliance', persona: 'buying agent checking compliance', detail: 'detailed', namesProduct: true },
];
const queries: SimQuery[] = raw.map((q, i) => ({ id: `q${String(i + 1).padStart(2, '0')}`, ...q }));

/** `count` monthly dates ending at `last`, ascending, 'YYYY-MM-DD'. */
function monthlyDates(last: string, count: number): string[] {
  const [y, m, d] = last.split('-').map(Number);
  const out: string[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const dt = new Date(Date.UTC(y, m - 1 - i, d));
    out.push(dt.toISOString().slice(0, 10));
  }
  return out;
}
const dates = monthlyDates('2026-12-01', 8);

async function main() {
  const jobs = queries.flatMap((q) => dates.map((asOf) => ({ q, asOf })));
  console.log(`running ${jobs.length} searches (${queries.length} queries x ${dates.length} dates)`);
  let n = 0;
  const runs: SearchRun[] = await Promise.all(
    jobs.map(async ({ q, asOf }): Promise<SearchRun> => {
      try {
        const r = await search(q.text, { asOf, maxResults: MAX_RESULTS });
        if (++n % 16 === 0) console.log(`${n}/${jobs.length}`);
        return { queryId: q.id, asOf, method: r.method, hits: r.hits };
      } catch (e) {
        n++;
        // A failed search has no method of its own; record what the client would have used.
        const method: SearchMethod = timeMachineStatus() === false ? 'published-before' : 'time-machine';
        return { queryId: q.id, asOf, method, hits: [], error: (e as Error).message };
      }
    }),
  );

  const failed = runs.filter((r) => r.error).length;
  const empty = runs.filter((r) => !r.error && r.hits.length === 0).length;
  const byMethod: SimulationStats['byMethod'] = {};
  for (const r of runs) if (!r.error) byMethod[r.method] = (byMethod[r.method] ?? 0) + 1;
  const stats: SimulationStats = { planned: jobs.length, done: jobs.length - failed, failed, empty, byMethod };

  const notes: string[] = [
    'Fixture for the ranking sector: hand-written profile and queries for Plausible Analytics, real Keenable results.',
    `${stats.done} of ${stats.planned} searches worked, ${failed} failed, ${empty} returned no results.`,
  ];
  if (byMethod['published-before']) {
    notes.push('Time Machine was not available for some or all searches; those used a normal search limited to pages published before the date (method published-before), which is a weaker stand-in for the web as it was.');
  }
  if (byMethod['time-machine']) notes.push(`${byMethod['time-machine']} searches used Keenable Time Machine (the web as captured on each date).`);
  if (failed) {
    const sample = [...new Set(runs.filter((r) => r.error).map((r) => r.error))].slice(0, 3);
    notes.push(`Failure messages: ${sample.join(' | ')}`);
  }

  const sim: Simulation = { profile, queries, dates, runs, stats, notes };
  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, JSON.stringify(sim, null, 2) + '\n');
  console.log(`wrote ${OUT}`);
  console.log(JSON.stringify(stats));
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
