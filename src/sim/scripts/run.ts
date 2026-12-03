// Real simulation run against the live APIs (Keenable, and the LLM unless --fixture).
// Usage:
//   npx tsx src/sim/scripts/run.ts --fixture --months 12 --out sim-run.md
//   npx tsx src/sim/scripts/run.ts --name Plausible --url https://plausible.io --queries 24 --months 12
//   add --decisions to let a buying agent read the latest results of each query and pick a product
import '../../../shared/env.ts';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { writeJson } from '../../../shared/cache.ts';
import type { AgentDecision, ProductProfile, SimQuery, Simulation } from '../../../shared/types.ts';
import { buildProfile, generateQueries, runSimulation, simulateDecisions } from '../index.ts';

/** Monthly snapshots: the 1st of each of the previous months-1 months, then today. Same as snapshotDates in main.ts. */
export function monthlyDates(months: number, today = new Date()): string[] {
  const dates: string[] = [];
  for (let i = months - 1; i >= 1; i--) {
    const d = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - i, 1));
    dates.push(d.toISOString().slice(0, 10));
  }
  dates.push(today.toISOString().slice(0, 10));
  return dates;
}

export const FIXTURE_PROFILE: ProductProfile = {
  name: 'Plausible Analytics',
  domain: 'plausible.io',
  oneLiner: 'Lightweight, open-source, cookie-free web analytics that respects visitor privacy.',
  category: 'privacy-friendly web analytics',
  audience: 'Website owners, indie makers and small businesses who want simple GDPR-compliant analytics',
  priceHint: 'from $9/month',
  useCases: ['replace Google Analytics', 'GDPR-compliant site analytics without cookie banners', 'simple traffic dashboards'],
  competitors: [
    { name: 'Google Analytics', domain: 'google.com' },
    { name: 'Fathom Analytics', domain: 'usefathom.com' },
    { name: 'Matomo', domain: 'matomo.org' },
    { name: 'Simple Analytics', domain: 'simpleanalytics.com' },
  ],
  ownedDomains: ['plausible.io', 'github.com/plausible'],
};

const fq = (id: string, text: string, intent: SimQuery['intent'], topic: string, persona: string): SimQuery => ({
  id,
  text,
  intent,
  topic,
  persona,
  detail: 'short',
  namesProduct: /plausible/i.test(text),
});

export const FIXTURE_QUERIES: SimQuery[] = [
  fq('q01', 'best privacy-friendly alternative to Google Analytics', 'alternative', 'GA alternative', 'shopping agent'),
  fq('q02', 'GDPR compliant web analytics without cookie banner', 'need', 'GDPR compliance', 'research agent'),
  fq('q03', 'Plausible vs Fathom analytics comparison', 'comparison', 'head-to-head', 'buyer'),
  fq('q04', 'cheap simple website analytics for small business', 'budget', 'pricing', 'shopping agent'),
  fq('q05', 'open source self-hosted web analytics tools', 'category', 'self-hosting', 'developer agent'),
  fq('q06', 'lightweight analytics script that does not slow down my site', 'use-case', 'performance', 'developer agent'),
];

interface Args {
  name?: string;
  url?: string;
  queries: number;
  months: number;
  out?: string;
  fixture: boolean;
  decisions: boolean;
}

function parse(argv: string[]): Args {
  const { values } = parseArgs({
    args: argv,
    options: {
      name: { type: 'string' },
      url: { type: 'string' },
      queries: { type: 'string', default: '24' },
      months: { type: 'string', default: '12' },
      out: { type: 'string' },
      fixture: { type: 'boolean', default: false },
      decisions: { type: 'boolean', default: false },
    },
  });
  const queries = Number(values.queries);
  const months = Number(values.months);
  if (!Number.isInteger(queries) || queries < 1) throw new Error('--queries must be a positive integer');
  if (!Number.isInteger(months) || months < 1) throw new Error('--months must be a positive integer');
  if (!values.fixture && (!values.name || !values.url)) throw new Error('Pass --name and --url, or --fixture');
  return { name: values.name, url: values.url, queries, months, out: values.out, fixture: values.fixture ?? false, decisions: values.decisions ?? false };
}

export function topDomains(sim: Simulation, n: number): { domain: string; appearances: number }[] {
  const counts = new Map<string, number>();
  for (const r of sim.runs) for (const h of r.hits) counts.set(h.domain, (counts.get(h.domain) ?? 0) + 1);
  return [...counts]
    .map(([domain, appearances]) => ({ domain, appearances }))
    .sort((a, b) => b.appearances - a.appearances || a.domain.localeCompare(b.domain))
    .slice(0, n);
}

export function summaryMarkdown(sim: Simulation, wallMs: number, fixture: boolean): string {
  const s = sim.stats;
  const lines: string[] = [];
  lines.push(`# Simulation run: ${sim.profile.name}${fixture ? ' (fixture profile and queries)' : ''}`);
  lines.push('');
  lines.push(`- Wall time: ${(wallMs / 1000).toFixed(1)} s`);
  lines.push(`- Dates: ${sim.dates.length} (${sim.dates[0]} to ${sim.dates[sim.dates.length - 1]})`);
  lines.push(`- Planned ${s.planned}, done ${s.done}, failed ${s.failed}, empty ${s.empty}`);
  const methods = Object.entries(s.byMethod).map(([m, c]) => `${m} ${c}`);
  lines.push(`- By method: ${methods.length ? methods.join(', ') : 'none'}`);
  lines.push('');
  lines.push('## Notes');
  lines.push('');
  if (sim.notes.length) for (const n of sim.notes) lines.push(`- ${n}`);
  else lines.push('- (none)');
  lines.push('');
  lines.push('## Queries');
  lines.push('');
  for (const q of sim.queries) lines.push(`- ${q.id} [${q.intent} / ${q.topic}] ${q.text}`);
  lines.push('');
  lines.push('## Top 15 domains by appearances');
  lines.push('');
  const top = topDomains(sim, 15);
  if (top.length) top.forEach((d, i) => lines.push(`${i + 1}. ${d.domain}: ${d.appearances}`));
  else lines.push('(no hits)');
  lines.push('');
  return lines.join('\n');
}

/** Per query: the chosen product (or "none"), whether it was the customer, and the cited domains. */
export function decisionsMarkdown(sim: Simulation, decisions: AgentDecision[]): string {
  const lines: string[] = [];
  const asOf = sim.dates[sim.dates.length - 1];
  const chosen = decisions.filter((d) => d.customerChosen).length;
  const considered = decisions.filter((d) => d.customerConsidered).length;
  lines.push(`## Simulated purchases (${asOf})`);
  lines.push('');
  lines.push(
    `- ${decisions.length} decisions; customer chosen in ${chosen}, considered in ${considered}; ` +
      `${decisions.filter((d) => !d.chosenProduct).length} with no choice`,
  );
  lines.push('');
  const byId = new Map(decisions.map((d) => [d.queryId, d]));
  for (const q of sim.queries) {
    const d = byId.get(q.id);
    if (!d) {
      lines.push(`- ${q.id} ${q.text}: no decision (no results or failed)`);
      continue;
    }
    const who = d.customerChosen ? 'CUSTOMER' : d.customerConsidered ? 'customer considered, not chosen' : 'not the customer';
    const cited = d.citations.map((c) => c.domain).join(', ') || 'none';
    lines.push(`- ${q.id} ${q.text}: ${d.chosenProduct ?? 'none'} (${who}); cited: ${cited}`);
  }
  lines.push('');
  return lines.join('\n');
}

async function main(): Promise<void> {
  const args = parse(process.argv.slice(2));
  const started = Date.now();

  let profile: ProductProfile;
  let queries: SimQuery[];
  if (args.fixture) {
    profile = FIXTURE_PROFILE;
    queries = FIXTURE_QUERIES;
  } else {
    console.error(`Building profile for ${args.name} (${args.url})...`);
    profile = await buildProfile({ name: args.name!, url: args.url! });
    console.error(`Generating ${args.queries} queries...`);
    queries = await generateQueries(profile, { count: args.queries });
  }

  const dates = monthlyDates(args.months);
  console.error(`Running ${queries.length} queries x ${dates.length} dates...`);
  let lastPrint = 0;
  const sim = await runSimulation(profile, queries, {
    dates,
    maxResults: 10,
    onProgress: (p) => {
      if (p.done === p.total || Date.now() - lastPrint > 1000) {
        lastPrint = Date.now();
        console.error(`  ${p.done}/${p.total} ${p.label}`);
      }
    },
  });
  if (args.decisions) {
    console.error(`Simulating purchases on ${sim.dates[sim.dates.length - 1]}...`);
    sim.decisions = await simulateDecisions(sim, {
      onProgress: (p) => console.error(`  ${p.done}/${p.total} ${p.label}`),
    });
  }
  const wallMs = Date.now() - started;

  let md = summaryMarkdown(sim, wallMs, args.fixture);
  if (sim.decisions) md += `\n${decisionsMarkdown(sim, sim.decisions)}`;
  console.log(md);

  if (args.out) {
    mkdirSync(dirname(resolve(args.out)), { recursive: true });
    writeFileSync(args.out, md);
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const slug = profile.domain.replace(/[^a-z0-9]+/gi, '-');
    const jsonFile = `sim-runs/${stamp}-${slug}.json`;
    writeJson(jsonFile, sim);
    console.error(`Wrote ${args.out} and data/${jsonFile}`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  });
}
