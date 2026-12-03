// Mock API with the same interface as realApi in ../api.js. Variant: '1' (full), 'thin', 'error'.
// Backed by fixture.js. State lives in memory for the page's lifetime.
import { PRODUCT, PROFILE, DATES, TODAY, SALES_DOMAINS, buildSimulation, rankSources, makeSales, makeFocus } from './fixture.js';

const RUN_MS = 8000;
const STAGES = [
  ['queued', 0.06],
  ['profiling', 0.18],
  ['generating-queries', 0.34],
  ['searching', 0.78],
  ['ranking', 1],
];

const clone = (x) => structuredClone(x);
const delay = (ms = 120) => new Promise((r) => setTimeout(r, ms));
const slug = (d) => d.replace(/[^a-z0-9]+/g, '-');

const OPTIONS = { queryCount: 24, months: 12, maxResults: 10 };
const THIN_DOMAINS = ['plausible.io', 'google.com', 'matomo.org', 'alternativeto.net', 'g2.com', 'indiehackers.com', 'growthlines.substack.com', 'hostingpill.com', 'saasworthy.com'];

export function createMockApi(variant) {
  const thin = variant === 'thin';
  const errorVariant = variant === 'error';

  /** id -> record. A record is a finished analysis plus, while it runs, a start time. */
  const store = new Map();
  let counter = 0;

  function fullAnalysis(id, { round = 1, parentId, withSales = false, createdAt, input = PRODUCT, thinData = thin } = {}) {
    const sales = withSales ? makeSales() : undefined;
    const focus = withSales ? makeFocus(round, sales) : undefined;
    const sim = thinData
      ? buildSimulation({ queryCount: 8, sourceDomains: THIN_DOMAINS, density: 0.4, method: 'published-before', seed: 11 })
      : buildSimulation({ focus: round > 1 ? makeFocus(round, makeSales()) : undefined, seed: round > 1 ? 9 : 7 });
    const ranking = rankSources(sim, sales);
    if (thinData) {
      // Some independent sources have no offer: too little evidence to suggest a tier.
      let i = 0;
      for (const s of ranking.sources) if (s.class === 'independent' && s.offer && i++ % 2 === 1) delete s.offer;
    }
    return {
      id,
      createdAt: createdAt || new Date().toISOString(),
      input,
      options: thinData ? { ...OPTIONS, queryCount: 8 } : { ...OPTIONS },
      status: 'done',
      progress: { done: sim.stats.planned, total: sim.stats.planned, label: 'Done' },
      round,
      ...(parentId ? { parentId } : {}),
      profile: PROFILE,
      simulation: sim,
      ranking,
      invites: [],
      ...(sales ? { sales, focus } : {}),
      // keep the sales-linked invites consistent with the sales shown
      ...(sales ? { invites: sales.map((s) => acceptedInvite(s.domain)) } : {}),
    };
  }

  function acceptedInvite(domain) {
    return { domain, sentTo: `invites+${slug(domain)}@example.com`, inviteId: `inv_mock_${slug(domain)}`, status: 'accepted', mode: 'test', createdAt: '2026-11-28T09:30:00Z' };
  }

  function errorAnalysis(id) {
    return {
      id,
      createdAt: '2026-12-01T08:15:00Z',
      input: { name: 'Cal.com', url: 'https://cal.com' },
      options: { ...OPTIONS },
      status: 'error',
      progress: { done: 41, total: 288, label: 'Searching "open source scheduling" as of 2026-02' },
      error: 'Keenable search failed 12 times in a row (HTTP 429, rate limit). The run stopped at 41 of 288 searches.',
      round: 1,
      invites: [],
    };
  }

  // Seed data.
  const seedIds = { r1: 'a-plausible-r1', r2: 'a-plausible-r2', third: 'a-calcom-error' };
  if (thin) {
    store.set('a-thin-r1', { analysis: fullAnalysis('a-thin-r1', { createdAt: '2026-12-02T16:00:00Z', input: { name: 'Plausible Analytics', url: 'https://plausible.io' } }) });
  } else if (errorVariant) {
    store.set('a-calcom-error', { analysis: errorAnalysis('a-calcom-error') });
    store.set(seedIds.r1, { analysis: fullAnalysis(seedIds.r1, { createdAt: '2026-11-26T10:00:00Z' }) });
  } else {
    store.set(seedIds.r1, { analysis: fullAnalysis(seedIds.r1, { createdAt: '2026-11-26T10:00:00Z' }) });
    store.set(seedIds.r2, { analysis: fullAnalysis(seedIds.r2, { round: 2, parentId: seedIds.r1, withSales: true, createdAt: '2026-11-30T14:20:00Z' }) });
    store.set(seedIds.third, { analysis: errorAnalysis(seedIds.third) });
  }

  function summary(a) {
    return { id: a.id, createdAt: a.createdAt, name: a.input.name, status: a.status, round: a.round, ...(a.parentId ? { parentId: a.parentId } : {}) };
  }

  function lookup(id) {
    const rec = store.get(id);
    if (!rec) throw new Error(`Analysis ${id} not found`);
    return rec;
  }

  /** The analysis as seen now: a running one is a partial view of its final form. */
  function view(rec) {
    const final = rec.analysis;
    if (!rec.startedAt || final.status === 'error') return clone(final);
    const t = Math.min(1, (Date.now() - rec.startedAt) / RUN_MS);
    const total = final.simulation.stats.planned;
    const base = { id: final.id, createdAt: final.createdAt, input: final.input, options: final.options, round: final.round, ...(final.parentId ? { parentId: final.parentId } : {}), invites: [] };
    if (rec.failAt && t >= rec.failAt) {
      return { ...base, status: 'error', progress: { done: Math.round(total * 0.3), total, label: 'Searching' }, error: 'Mock failure: the search service stopped answering (HTTP 503).' };
    }
    if (t >= 1) {
      rec.startedAt = null;
      return clone(final);
    }
    const stage = STAGES.find(([, end]) => t < end);
    const [status] = stage;
    const idx = STAGES.indexOf(stage);
    const start = idx ? STAGES[idx - 1][1] : 0;
    const f = (t - start) / (stage[1] - start);
    const q = final.simulation.queries;
    const out = { ...base, status, progress: { done: 0, total: 1, label: 'Waiting to start' } };
    if (status === 'profiling') {
      out.progress = { done: Math.floor(f * 3), total: 3, label: `Reading ${final.profile.domain}` };
    } else if (status === 'generating-queries') {
      const n = Math.round(f * q.length);
      out.progress = { done: n, total: q.length, label: 'Writing buyer questions' };
      out.profile = final.profile;
    } else if (status === 'searching') {
      const n = Math.round(f * total);
      const qi = Math.min(q.length - 1, Math.floor(f * q.length));
      out.progress = { done: n, total, label: `Searching "${q[qi].text}" as of ${DATES[Math.min(DATES.length - 1, Math.floor(((f * total) % DATES.length)))]}` };
      out.profile = final.profile;
      const ran = final.simulation.runs.slice(0, n);
      out.simulation = {
        ...final.simulation,
        runs: ran,
        stats: { ...final.simulation.stats, planned: total, done: ran.filter((r) => !r.error).length, failed: ran.filter((r) => r.error).length, empty: ran.filter((r) => !r.error && !r.hits.length).length, byMethod: { [Object.keys(final.simulation.stats.byMethod)[0]]: ran.filter((r) => !r.error).length } },
      };
    } else if (status === 'ranking') {
      const n = final.ranking.sources.length;
      out.progress = { done: Math.round(f * n), total: n, label: 'Scoring sources' };
      out.profile = final.profile;
      out.simulation = final.simulation;
    }
    return out;
  }

  function startRun(parent, { rerun = false } = {}) {
    counter++;
    const id = `a-mock-${counter}`;
    const input = parent ? clone(parent.input) : PRODUCT;
    const round = rerun ? parent.round + 1 : 1;
    const fromSales = rerun && Boolean(parent.sales && parent.sales.length);
    const analysis = fullAnalysis(id, {
      round,
      ...(rerun ? { parentId: parent.id } : {}),
      withSales: fromSales,
      input,
      thinData: thin,
      createdAt: new Date().toISOString(),
    });
    // A rerun without synced sales has no new direction: it still moves, a little.
    if (rerun && !fromSales) analysis.simulation.notes.push('No sales were synced for the parent round, so this run repeats it with a different sample.');
    analysis.status = 'done';
    store.set(id, { analysis, startedAt: Date.now(), failAt: errorVariant ? 0.45 : 0 });
    return { id };
  }

  return {
    health: async () => {
      await delay(60);
      return {
        ok: true,
        keenable: { key: true, timeMachine: !thin },
        llm: true,
        creem: await creemStatus(),
        inviteInbox: 'invites@example.com',
      };
    },

    listAnalyses: async () => {
      await delay();
      return [...store.values()].map((r) => summary(view(r))).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
    },

    createAnalysis: async (product, options) => {
      await delay();
      if (!product || !product.name || !product.url) throw new Error('product.name and product.url are required');
      counter++;
      const id = `a-mock-${counter}`;
      const base = fullAnalysis(id, { input: product, thinData: thin, createdAt: new Date().toISOString() });
      base.options = { ...base.options, ...(options || {}) };
      store.set(id, { analysis: base, startedAt: Date.now(), failAt: errorVariant ? 0.45 : 0 });
      return { id };
    },

    getAnalysis: async (id) => {
      await delay(80);
      return view(lookup(id));
    },

    sendInvites: async (id, domains) => {
      await delay(300);
      const rec = lookup(id);
      const a = rec.analysis;
      const results = [];
      for (const domain of domains || []) {
        const prev = a.invites.find((i) => i.domain === domain);
        if (prev) {
          results.push({ domain, sentTo: prev.sentTo, status: 'duplicate', mode: 'test', error: 'An invitation to this address already exists in CREEM.' });
          continue;
        }
        const inv = { domain, sentTo: `invites+${slug(domain)}@example.com`, inviteId: `inv_mock_${slug(domain)}_${Date.now() % 100000}`, status: 'pending', mode: 'test', createdAt: new Date().toISOString() };
        a.invites.push(inv);
        results.push(clone(inv));
      }
      return results;
    },

    syncSales: async (id) => {
      await delay(500);
      if (errorVariant) throw new Error('CREEM did not answer (mock error): the sales sync failed. Try again.');
      const rec = lookup(id);
      const a = rec.analysis;
      const sales = makeSales(SALES_DOMAINS);
      // Sales come from invited sources: make sure the two affiliates are on the invite list as accepted.
      for (const s of sales) {
        const i = a.invites.findIndex((x) => x.domain === s.domain);
        if (i >= 0) a.invites[i] = { ...a.invites[i], status: 'accepted' };
        else a.invites.push(acceptedInvite(s.domain));
      }
      a.sales = sales;
      a.focus = makeFocus(a.round + 1, sales);
      a.ranking = rankSources(a.simulation, sales);
      return clone({ invites: a.invites, sales: a.sales, focus: a.focus, ranking: a.ranking });
    },

    rerun: async (id) => {
      await delay(200);
      const rec = lookup(id);
      return startRun(rec.analysis, { rerun: true });
    },

    creemStatus,

    testCheckout: async (affiliateCode) => {
      await delay(300);
      if (!affiliateCode) throw new Error('affiliateCode is required');
      return { checkoutUrl: `https://www.creem.io/test/checkout/mock_${encodeURIComponent(affiliateCode)}`, mode: 'test' };
    },
  };

  async function creemStatus() {
    await delay(60);
    return { configured: true, mode: 'test', product: { id: 'prod_mock_plausible', name: 'Plausible Analytics (demo product)', priceCents: 900, currency: 'EUR' } };
  }
}

export { TODAY };
