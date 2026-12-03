// App entry: HTTP API, the analysis pipeline and the static UI. Owner: leader.
import '../shared/env.ts';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { Hono } from 'hono';
import { ROOT, readJson, writeJson } from '../shared/cache.ts';
import { demoInvites, demoSales } from '../shared/demo-affiliates.ts';
import { domainOf } from '../shared/domains.ts';
import { env } from '../shared/env.ts';
import { timeMachineStatus } from '../shared/keenable.ts';
import { llmConfigured } from '../shared/llm.ts';
import { computeOpportunity, purchaseRates } from '../shared/opportunity.ts';
import type { Analysis, AnalysisOptions, AnalysisSummary, Focus, InviteRequest, ProductInput, Watch } from '../shared/types.ts';
import * as creem from './creem/index.ts';
import * as rank from './rank/index.ts';
import * as sim from './sim/index.ts';
import { monitorResults, watchCategory } from './sim/monitors.ts';

/**
 * 'demo' (default): invitations and sales are test data made by the app, labelled as such.
 * CREEM's affiliate program exists in live mode only. 'creem' calls the CREEM affiliate API.
 */
export function affiliateMode(): 'creem' | 'demo' {
  return env('AFFILIATE_MODE') === 'creem' ? 'creem' : 'demo';
}

const analyses = new Map<string, Analysis>();
const index = readJson<string[]>('analyses/index.json') ?? [];
for (const id of index) {
  const a = readJson<Analysis>(`analyses/${id}.json`);
  if (!a) continue;
  // A run that was in flight when the server stopped cannot continue.
  if (a.status !== 'done' && a.status !== 'error') {
    a.status = 'error';
    a.error = 'The server restarted during this run. Start it again.';
  }
  analyses.set(id, a);
}

/** Before this process has made a dated search: true when a stored analysis already used Time Machine, else null. */
function timeMachineSeen(): boolean | null {
  for (const a of analyses.values()) if ((a.simulation?.stats.byMethod['time-machine'] ?? 0) > 0) return true;
  return null;
}

/** Pooled purchase rates over the newest finished round-1 analysis of each product. Recomputed after a save. */
let ratesMemo: { value: ReturnType<typeof purchaseRates> } | null = null;
function pooledRates() {
  if (!ratesMemo) {
    const newest = new Map<string, Analysis>();
    for (const a of analyses.values()) {
      if (a.status !== 'done' || a.round !== 1 || !a.simulation?.decisions?.length || !a.ranking) continue;
      const key = a.input.name.trim().toLowerCase();
      const seen = newest.get(key);
      if (!seen || a.createdAt > seen.createdAt) newest.set(key, a);
    }
    ratesMemo = {
      value: purchaseRates([...newest.values()].map((a) => ({ simulation: a.simulation!, ranking: a.ranking!, history: a.history }))),
    };
  }
  return ratesMemo.value;
}

function save(a: Analysis) {
  ratesMemo = null;
  analyses.set(a.id, a);
  writeJson(`analyses/${a.id}.json`, a);
  writeJson('analyses/index.json', [...analyses.keys()]);
}

/** Monthly snapshot dates, ascending, ending today. */
export function snapshotDates(months: number, today = new Date()): string[] {
  const dates: string[] = [];
  for (let i = months - 1; i >= 1; i--) {
    const d = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - i, 1));
    dates.push(d.toISOString().slice(0, 10));
  }
  dates.push(today.toISOString().slice(0, 10));
  return dates;
}

function newAnalysis(input: ProductInput, options: AnalysisOptions = {}, parent?: Analysis, focus?: Focus): Analysis {
  return {
    id: randomUUID().slice(0, 8),
    createdAt: new Date().toISOString(),
    input,
    options: {
      queryCount: options.queryCount ?? 24,
      months: options.months ?? 12,
      maxResults: options.maxResults ?? 10,
    },
    status: 'queued',
    progress: { done: 0, total: 1, label: 'Queued' },
    round: parent ? parent.round + 1 : 1,
    parentId: parent?.id,
    invites: parent?.invites ?? [],
    sales: parent?.sales,
    affiliateMode: parent?.affiliateMode,
    focus,
  };
}

async function runAnalysis(a: Analysis) {
  const step = (status: Analysis['status'], label: string) => {
    a.status = status;
    a.progress = { done: 0, total: 1, label };
    save(a);
  };
  try {
    step('profiling', 'Reading the product');
    // v9: extra owned domains (a former brand's site, say) are added after profiling, so the
    // profile itself, and with it the cached searches, stay the same.
    const { ownedDomains: extraOwned = [], ...productInput } = a.input;
    a.profile = await sim.buildProfile(productInput);
    const owned = new Set([...a.profile.ownedDomains, ...extraOwned.map((d) => domainOf(d))]);
    a.profile.ownedDomains = [...owned].filter(Boolean);

    step('generating-queries', 'Writing the searches a buying agent would make');
    const queries = await sim.generateQueries(a.profile, { count: a.options.queryCount, focus: a.focus });

    step('searching', 'Searching Keenable across queries and dates');
    let lastSave = 0;
    a.simulation = await sim.runSimulation(a.profile, queries, {
      dates: snapshotDates(a.options.months),
      maxResults: a.options.maxResults,
      focus: a.focus,
      onProgress: (p) => {
        a.progress = p;
        if (Date.now() - lastSave > 1000) {
          lastSave = Date.now();
          analyses.set(a.id, a);
        }
      },
    });

    step('searching', 'Buying agents read the results and decide what to buy');
    a.simulation.decisions = await sim.simulateDecisions(a.simulation, {
      onProgress: (p) => {
        a.progress = p;
      },
    });

    step('ranking', 'Classifying and ranking the sources');
    a.ranking = await rank.rankSources(a.simulation, {
      sales: a.sales,
      onProgress: (p) => {
        a.progress = p;
      },
    });

    a.status = 'done';
    a.progress = { done: 1, total: 1, label: 'Done' };
    save(a);
  } catch (e) {
    a.status = 'error';
    a.error = (e as Error).message;
    save(a);
    console.error(`[analysis ${a.id}]`, e);
  }
}

/** you@example.com + "some-blog.com" -> you+some-blog-com@example.com */
export function inviteAddress(inbox: string, domain: string): string {
  const [local, host] = inbox.split('@');
  const slug = domain.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return `${local.split('+')[0]}+${slug}@${host}`;
}

export const app = new Hono();

app.onError((err, c) => {
  console.error(err);
  return c.json({ error: err.message }, 500);
});

app.get('/api/health', async (c) =>
  c.json({
    ok: true,
    keenable: { key: Boolean(env('KEENABLE_API_KEY')), timeMachine: timeMachineStatus() ?? timeMachineSeen() },
    llm: llmConfigured(),
    creem: await creem.status().catch((e) => ({ configured: false, mode: 'test', error: (e as Error).message })),
    inviteInbox: Boolean(env('INVITE_INBOX')),
    affiliateMode: affiliateMode(),
  }),
);

app.get('/api/analyses', (c) => {
  const list: AnalysisSummary[] = [...analyses.values()]
    .map((a) => ({ id: a.id, createdAt: a.createdAt, name: a.input.name, status: a.status, round: a.round, parentId: a.parentId }))
    .sort((x, y) => y.createdAt.localeCompare(x.createdAt));
  return c.json(list);
});

app.post('/api/analyses', async (c) => {
  const body = (await c.req.json()) as { product?: ProductInput; options?: AnalysisOptions };
  if (!body.product?.name || !body.product?.url) return c.json({ error: 'product.name and product.url are required' }, 400);
  const a = newAnalysis(body.product, body.options);
  save(a);
  void runAnalysis(a);
  return c.json({ id: a.id }, 201);
});

app.get('/api/analyses/:id', (c) => {
  const a = analyses.get(c.req.param('id'));
  if (!a) return c.json({ error: 'not found' }, 404);
  // v8: the headline numbers are counted on each request, so stored analyses get them too.
  if (a.simulation && a.ranking) {
    const opportunity = computeOpportunity(a.simulation, a.ranking, { rates: pooledRates(), history: a.history });
    return c.json({ ...a, opportunity });
  }
  return c.json(a);
});

// Sends CREEM affiliate invitations for the chosen sources. Mail goes to INVITE_INBOX aliases.
app.post('/api/analyses/:id/invites', async (c) => {
  const a = analyses.get(c.req.param('id'));
  if (!a?.ranking) return c.json({ error: 'analysis not found or not ranked yet' }, 404);
  const { domains } = (await c.req.json()) as { domains: string[] };
  const demo = affiliateMode() === 'demo';
  const inbox = env('INVITE_INBOX') ?? (demo ? 'demo@example.invalid' : undefined);
  if (!inbox) return c.json({ error: 'INVITE_INBOX is not set. Invitations go only to an inbox of ours.' }, 400);

  const reqs: InviteRequest[] = [];
  for (const domain of domains ?? []) {
    const s = a.ranking.sources.find((x) => x.domain === domain);
    if (!s?.offer) continue;
    reqs.push({
      domain,
      name: s.metrics.partnerSignals?.ownerName ?? domain,
      realContact: s.metrics.partnerSignals?.contactEmail ?? s.metrics.partnerSignals?.contactUrl,
      sendTo: inviteAddress(inbox, domain),
      offer: s.offer,
    });
  }
  if (!reqs.length) return c.json({ error: 'none of these domains has an offer' }, 400);
  // Demo mode sends nothing: the records are test data and say so.
  const results = demo ? demoInvites(reqs) : await creem.sendInvites(reqs);
  a.affiliateMode = demo ? 'demo' : 'creem';
  const byDomain = new Map(a.invites.map((i) => [i.domain, i]));
  for (const r of results) byDomain.set(r.domain, r);
  a.invites = [...byDomain.values()];
  save(a);
  return c.json(results);
});

// Pulls invitation states and sales from CREEM, re-ranks with the sales evidence and computes the next focus.
app.post('/api/analyses/:id/sync-sales', async (c) => {
  const a = analyses.get(c.req.param('id'));
  if (!a?.ranking || !a.simulation) return c.json({ error: 'analysis not found or not ranked yet' }, 404);
  let sales;
  if (affiliateMode() === 'demo') {
    // Test data made by the app from the ranking. No CREEM call, no sale happened.
    const made = demoSales(a.invites, a.ranking);
    a.invites = made.invites;
    sales = made.sales;
    a.affiliateMode = 'demo';
  } else {
    const [invites, real] = await Promise.all([creem.listInvites(), creem.getSales()]);
    const known = new Map(a.invites.map((i) => [i.domain, i]));
    for (const i of invites) if (known.has(i.domain)) known.set(i.domain, { ...known.get(i.domain)!, ...i });
    a.invites = [...known.values()];
    sales = real;
    a.affiliateMode = 'creem';
  }
  a.sales = sales;
  a.ranking = await rank.rankSources(a.simulation, { sales });
  a.focus = rank.computeFocus(a.simulation, a.ranking, sales, a.round + 1);
  save(a);
  return c.json({ invites: a.invites, sales: a.sales, focus: a.focus, ranking: a.ranking });
});

// v12. Simulated purchases on earlier dates: the buying agent reads the results of each search as they
// stood on that date and decides. Runs in the background; the decisions land in `analysis.history`.
const historyRunning = new Set<string>();
app.post('/api/analyses/:id/history', async (c) => {
  const a = analyses.get(c.req.param('id'));
  if (!a?.simulation?.decisions) return c.json({ error: 'analysis not found or without purchases yet' }, 404);
  if (historyRunning.has(a.id)) return c.json({ error: 'already running for this analysis' }, 409);
  const body = (await c.req.json().catch(() => ({}))) as { dates?: number };
  const want = Math.max(1, Math.min(24, body.dates ?? 5));
  const have = new Set([...(a.history ?? []).map((d) => d.asOf), a.simulation.dates[a.simulation.dates.length - 1]]);
  const past = a.simulation.dates.filter((d) => !have.has(d));
  // Evenly spaced over the simulated period, newest first.
  const step = Math.max(1, Math.floor(past.length / want));
  const dates = past.reverse().filter((_, i) => i % step === step - 1).slice(0, want);
  const simulation = a.simulation;
  historyRunning.add(a.id);
  void (async () => {
    try {
      for (const asOf of dates) {
        const decisions = await sim.simulateDecisions({ ...simulation, dates: [asOf] });
        a.history = [...(a.history ?? []), ...decisions];
        save(a);
        console.log(`[history ${a.id}] ${asOf}: ${decisions.length} purchases`);
      }
    } catch (e) {
      console.error(`[history ${a.id}]`, e);
    } finally {
      historyRunning.delete(a.id);
    }
  })();
  return c.json({ dates }, 202);
});

// Adds simulated purchases to a stored simulation (agents read the latest results and decide), then ranks again.
app.post('/api/analyses/:id/decide', async (c) => {
  const a = analyses.get(c.req.param('id'));
  if (!a?.simulation) return c.json({ error: 'analysis not found or not simulated yet' }, 404);
  a.simulation.decisions = await sim.simulateDecisions(a.simulation);
  a.ranking = await rank.rankSources(a.simulation, { sales: a.sales });
  save(a);
  return c.json({ ok: true, decisions: a.simulation.decisions.length });
});

// Ranks the stored simulation again with the current ranking code. No new searches.
app.post('/api/analyses/:id/rerank', async (c) => {
  const a = analyses.get(c.req.param('id'));
  if (!a?.simulation) return c.json({ error: 'analysis not found or not simulated yet' }, 404);
  a.ranking = await rank.rankSources(a.simulation, { sales: a.sales });
  save(a);
  return c.json({ ok: true, sources: a.ranking.sources.length });
});

// Starts the next round: the same product, steered by the focus learned from sales.
app.post('/api/analyses/:id/rerun', (c) => {
  const parent = analyses.get(c.req.param('id'));
  if (!parent) return c.json({ error: 'not found' }, 404);
  if (!parent.focus) return c.json({ error: 'no focus yet. Call sync-sales first.' }, 400);
  const a = newAnalysis(parent.input, parent.options, parent, parent.focus);
  save(a);
  void runAnalysis(a);
  return c.json({ id: a.id }, 201);
});

// Keeps watching: creates (or reuses) one Keenable monitor for the category and reads what it found.
// Safe to call again; it is also the refresh.
app.post('/api/analyses/:id/watch', async (c) => {
  const a = analyses.get(c.req.param('id'));
  if (!a?.profile || !a.simulation) return c.json({ error: 'analysis not found or not simulated yet' }, 404);
  const { id, topic } = await watchCategory(a.profile, a.simulation.queries);
  const pages = await monitorResults(id);
  const classOf = new Map((a.ranking?.sources ?? []).map((s) => [s.domain, s.class]));
  const watch: Watch = {
    monitorId: id,
    topic,
    checkedAt: new Date().toISOString(),
    pages: pages.map((p) => ({ ...p, knownAs: classOf.get(p.domain) ?? null })),
  };
  a.watch = watch;
  save(a);
  return c.json(watch);
});

// Drafts the personal message that goes with a CREEM invitation. A human sends it.
app.post('/api/analyses/:id/outreach', async (c) => {
  const a = analyses.get(c.req.param('id'));
  if (!a?.ranking || !a.profile) return c.json({ error: 'analysis not found or not ranked yet' }, 404);
  const { domain } = (await c.req.json()) as { domain: string };
  const source = a.ranking.sources.find((x) => x.domain === domain);
  if (!source?.offer) return c.json({ error: 'this source has no offer' }, 400);
  return c.json(await creem.draftOutreach(a.profile, source));
});

// A CREEM checkout for our own subscription.
app.post('/api/creem/subscribe-checkout', async (c) => c.json(await creem.createSubscriptionCheckout()));

app.get('/api/creem/status', async (c) => c.json(await creem.status()));

app.post('/api/creem/test-checkout', async (c) => {
  const { affiliateCode } = (await c.req.json()) as { affiliateCode: string };
  if (!affiliateCode) return c.json({ error: 'affiliateCode is required' }, 400);
  return c.json(await creem.createTestCheckout(affiliateCode));
});

app.use('/*', serveStatic({ root: join(ROOT, 'src/web/public').replace(process.cwd(), '.') }));

export function start(port = Number(env('PORT') ?? 3000)) {
  return serve({ fetch: app.fetch, port }, (info) => {
    console.log(`LIFO agent visibility on http://localhost:${info.port}`);
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) start();
