// Offline integration test of the ranking pipeline on the recorded Plausible simulation.
// classify.ts and partner.ts are replaced with deterministic fakes: no LLM, no page fetches.
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { AffiliateSales, RankingResult, Simulation } from '../../shared/types.ts';
import type { Classification, PartnerResult } from './internal.ts';
import { isGone } from './metrics.ts';

/** Set by the fake inspectPartners: the candidate it reports as a vendor. */
let vendorDomain = '';

vi.mock('./classify.ts', async (importOriginal) => {
  const real = await importOriginal<typeof import('./classify.ts')>();
  return {
    ...real,
    // Real rules (owned, competitors, platforms); everything else is a relevant independent blog.
    classifySources: vi.fn(async (profile, aggregates) => {
      const out = new Map<string, Classification>();
      for (const a of aggregates as { domain: string }[]) {
        out.set(
          a.domain,
          real.classifyByRules(profile, a.domain) ?? {
            class: 'independent',
            classReason: 'Fake classifier: independent.',
            kind: 'blog',
            relevance: 0.6,
            mentionsCustomer: true,
            mentionsCompetitors: [],
            decidedBy: 'llm',
          },
        );
      }
      return out;
    }),
  };
});

vi.mock('./partner.ts', async (importOriginal) => {
  const real = await importOriginal<typeof import('./partner.ts')>();
  return {
    ...real,
    // The first candidate's pages show it sells its own analytics product (an unlisted competitor).
    inspectPartners: vi.fn(async (_profile, candidates) => {
      const out = new Map<string, PartnerResult>();
      const list = candidates as { domain: string }[];
      vendorDomain ||= list[0]?.domain ?? '';
      list.forEach((c) => {
        if (c.domain === vendorDomain) {
          out.set(c.domain, {
            partnerFit: real.VENDOR_MAX_FIT,
            inspected: true,
            signals: {
              hasIdentifiableOwner: true,
              recommendsProducts: true,
              usesAffiliateLinks: false,
              disclosesAffiliation: false,
              note: `${real.VENDOR_NOTE_PREFIX} It sells its own web analytics service.`,
            },
          });
        } else out.set(c.domain, { partnerFit: 0.5, inspected: true });
      });
      return out;
    }),
  };
});

const { rankSources, computeFocus, INSPECT_TOP } = await import('./index.ts');
const { loadPlausibleFixture } = await import('./fixtures.ts');

let sim: Simulation;
let result: RankingResult;

beforeAll(async () => {
  sim = loadPlausibleFixture();
  result = await rankSources(sim);
});

describe('rankSources on the Plausible fixture (offline)', () => {
  it('puts independents first: those agents read now by score, then the gone ones by score', () => {
    const classes = result.sources.map((s) => s.class);
    const firstOther = classes.findIndex((c) => c !== 'independent');
    expect(firstOther).toBeGreaterThan(0);
    expect(classes.slice(firstOther).includes('independent')).toBe(false);
    const indep = result.sources.slice(0, firstOther);
    const gone = indep.map((s) => isGone(s.metrics.timeline));
    const firstGone = gone.indexOf(true);
    if (firstGone >= 0) expect(gone.slice(firstGone).every(Boolean)).toBe(true);
    for (const group of [indep.filter((_, i) => !gone[i]), indep.filter((_, i) => gone[i])]) {
      for (let i = 1; i < group.length; i++) expect(group[i]!.score).toBeLessThanOrEqual(group[i - 1]!.score);
    }
    for (const s of indep.filter((_, i) => gone[i])) expect(s.offer).toBeUndefined();
  });

  it('reads pages only for independent candidates', () => {
    // The fake gives inspected candidates a fit of 0.5; everything else keeps the assumed 0.3.
    const inspected = result.sources.filter((s) => s.metrics.partnerFit === 0.5);
    expect(inspected.length).toBeGreaterThan(0);
    expect(inspected.length).toBeLessThanOrEqual(INSPECT_TOP);
    for (const s of inspected) expect(s.class).toBe('independent');
    expect(result.sources.filter((s) => s.metrics.partnerSignals).map((s) => s.domain)).toEqual([vendorDomain]);
  });

  it('moves a candidate whose pages show it sells its own product to out-of-reach as a vendor', () => {
    const v = result.sources.find((s) => s.domain === vendorDomain)!;
    expect(v.class).toBe('out-of-reach');
    expect(v.kind).toBe('vendor');
    expect(v.classReason).toContain('competitor, not a partner');
    expect(v.classReason).toContain('It sells its own web analytics service.');
    expect(v.offer).toBeUndefined();
    expect(result.notes.some((n) => n.includes(vendorDomain) && n.includes('out-of-reach'))).toBe(true);
  });

  it('gives every independent a breakdown whose weights sum to 1 and points to about the score', () => {
    const independents = result.sources.filter((s) => s.class === 'independent');
    expect(independents.length).toBeGreaterThan(0);
    for (const s of independents) {
      expect(s.breakdown.length).toBeGreaterThan(0);
      const w = s.breakdown.reduce((a, f) => a + f.weight, 0);
      const p = s.breakdown.reduce((a, f) => a + f.points, 0);
      expect(w).toBeCloseTo(1, 3);
      expect(Math.abs(p - s.score)).toBeLessThanOrEqual(0.6);
    }
    const total = Object.values(result.weights).reduce((a, b) => a + b, 0);
    expect(total).toBeCloseTo(1, 6);
  });

  it('only cites evidence that matches a real hit in the runs', () => {
    const hits = new Set<string>();
    for (const r of sim.runs) for (const h of r.hits) hits.add(`${r.queryId}|${r.asOf}|${h.rank}|${h.url}|${h.domain}`);
    let checked = 0;
    for (const s of result.sources) {
      expect(s.evidence.length).toBeGreaterThan(0);
      for (const e of s.evidence) {
        expect(hits.has(`${e.queryId}|${e.asOf}|${e.rank}|${e.url}|${s.domain}`)).toBe(true);
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(0);
  });

  it('owns github.com/plausible but no other github.com repo', () => {
    const github = result.sources.filter((s) => s.domain.startsWith('github.com/'));
    expect(github.length).toBeGreaterThan(1);
    for (const s of github) expect(s.class === 'owned').toBe(s.domain === 'github.com/plausible');
    expect(result.sources.find((s) => s.domain === 'plausible.io')?.class).toBe('owned');
  });

  it('matches the report: owned in 93 of 128 searches, comparison 1 of 24', () => {
    expect(result.visibility.ownedShare).toBeCloseTo(93 / 128, 6);
    const comparison = result.visibility.byIntent.find((i) => i.intent === 'comparison');
    expect(comparison?.searches).toBe(24);
    expect(comparison?.ownedShare).toBeCloseTo(1 / 24, 6);
  });
});

describe('rankSources with CREEM sales (offline)', () => {
  it('adds the sales weight, carries testData and raises the seller topics in computeFocus', async () => {
    const seller = result.sources.find((s) => s.class === 'independent')!;
    const sales: AffiliateSales[] = [
      {
        affiliateId: 'aff_1',
        email: 'partner@example.com',
        name: seller.domain,
        domain: seller.domain,
        status: 'active',
        referralCode: 'CODE1',
        referralLink: 'https://example.com/?ref=CODE1',
        clicks: 40,
        conversions: 3,
        earningsCents: 2700,
        currency: 'EUR',
        commissions: [],
        testData: true,
      },
    ];
    const withSales = await rankSources(loadPlausibleFixture(), { sales });

    expect(withSales.weights.sales).toBeGreaterThan(0);
    expect(Object.values(withSales.weights).reduce((a, b) => a + b, 0)).toBeCloseTo(1, 6);
    const src = withSales.sources.find((s) => s.domain === seller.domain)!;
    expect(src.metrics.sales?.testData).toBe(true);
    expect(src.metrics.sales?.conversions).toBe(3);
    expect(src.breakdown.some((f) => f.factor === 'sales' && f.value > 0)).toBe(true);
    for (const s of withSales.sources.filter((x) => x.class === 'independent')) {
      expect(s.breakdown.reduce((a, f) => a + f.weight, 0)).toBeCloseTo(1, 3);
    }
    expect(withSales.notes.some((n) => n.includes('test mode'))).toBe(true);

    const focus = computeFocus(loadPlausibleFixture(), withSales, sales, 2);
    const topicOf = new Map(sim.queries.map((q) => [q.id, q.topic]));
    const sellerTopics = new Set(src.evidence.map((e) => topicOf.get(e.queryId)!));
    expect(sellerTopics.size).toBeGreaterThan(0);
    for (const t of sellerTopics) expect(focus.topics[t]).toBeGreaterThan(1);
    for (const [t, w] of Object.entries(focus.topics)) if (!sellerTopics.has(t)) expect(w).toBe(1);
    expect(focus.testData).toBe(true);
    expect(focus.basedOn).toEqual([{ domain: seller.domain, conversions: 3, earningsCents: 2700 }]);
  });
});
