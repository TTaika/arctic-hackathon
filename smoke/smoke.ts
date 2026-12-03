// Smoke test of the demo path: server up, UI served, one tiny real analysis end to end.
// The analysis part needs ANTHROPIC_API_KEY; without it that part is skipped loudly.
import '../shared/env.ts';
import type { AddressInfo } from 'node:net';
import { env } from '../shared/env.ts';
import { start } from '../src/main.ts';
import type { Analysis } from '../shared/types.ts';

const server = start(0);
await new Promise((r) => setTimeout(r, 300));
const base = `http://localhost:${(server.address() as AddressInfo).port}`;
let failed = false;
const fail = (msg: string) => {
  failed = true;
  console.error(`FAIL ${msg}`);
};
const pass = (msg: string) => console.log(`ok   ${msg}`);

try {
  const health = await (await fetch(`${base}/api/health`)).json();
  health.ok ? pass('GET /api/health') : fail('GET /api/health');

  const html = await (await fetch(`${base}/`)).text();
  html.includes('<html') ? pass('GET / serves the UI') : fail('GET / did not serve HTML');

  if (!env('ANTHROPIC_API_KEY')) {
    console.log('SKIP analysis run: ANTHROPIC_API_KEY is not set');
  } else {
    const res = await fetch(`${base}/api/analyses`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        product: { name: 'Plausible Analytics', url: 'https://plausible.io' },
        options: { queryCount: 4, months: 3, maxResults: 5 },
      }),
    });
    const { id } = (await res.json()) as { id: string };
    let a: Analysis | undefined;
    for (let i = 0; i < 240; i++) {
      a = (await (await fetch(`${base}/api/analyses/${id}`)).json()) as Analysis;
      if (a.status === 'done' || a.status === 'error') break;
      await new Promise((r) => setTimeout(r, 1000));
    }
    if (a?.status !== 'done') fail(`analysis ended as ${a?.status}: ${a?.error ?? a?.progress.label}`);
    else {
      pass(`analysis done: ${a.simulation?.stats.done} searches, ${a.ranking?.sources.length} sources`);
      const independents = a.ranking?.sources.filter((s) => s.class === 'independent') ?? [];
      independents.length ? pass(`${independents.length} independent sources ranked`) : fail('no independent sources');
      independents.some((s) => s.offer && s.reasons.length) ? pass('offers with reasons present') : fail('no offer with reasons');
      const o = a.opportunity;
      o && o.results.total > 0
        ? pass(`headline numbers: found in ${Math.round(o.found.nowShare * 100)} % of searches, up to ${Math.round(o.found.withAffiliatesShare * 100)} % with ${o.found.affiliates} affiliates`)
        : fail('no opportunity numbers on the analysis');
    }
  }
} catch (e) {
  fail((e as Error).message);
} finally {
  server.close();
}
process.exit(failed ? 1 : 0);
