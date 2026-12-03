// v4 simulated purchases: citations per source, the influence factor, the weights and Visibility.purchases.
import { describe, expect, it } from 'vitest';
import type { AgentDecision, SourceMetrics } from '../../shared/types.ts';
import { citationsBySource, computePurchases } from './decisions.ts';
import { loadPlausibleFixture } from './fixtures.ts';
import { plausibleDecisions, withDecisions } from './fixtures-decisions.ts';
import type { ScoreInput } from './internal.ts';
import { aggregate } from './metrics.ts';
import { DEFAULT_WEIGHTS, INFLUENCE_BONUS, INFLUENCE_FULL_SHARE, influenceFactor, scoreSource, weightsFor } from './score.ts';
import { computeVisibility } from './visibility.ts';

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

describe('citationsBySource', () => {
  it('groups citations by the hit domain, once per decision, with github.com/<owner> kept apart', () => {
    const cited = citationsBySource(withDecisions(loadPlausibleFixture()));
    expect(cited.get('escapeanalytics.com')).toEqual({ count: 2, queryIds: ['q06', 'q13'] });
    expect(cited.get('analyticsvs.com')).toEqual({ count: 2, queryIds: ['q06', 'q08'] });
    // Two citations of the same repo owner in one decision count once; "#readme" is no hit URL.
    expect(cited.get('github.com/seuros')).toEqual({ count: 1, queryIds: ['q05'] });
    expect(cited.get('github.com/plausible')?.count).toBe(1);
    expect(cited.has('github.com')).toBe(false);
    // A "www." URL that matches no hit falls back to domainOf.
    expect(cited.get('foresite.dev')?.count).toBe(1);
  });

  it('is empty without decisions', () => {
    expect(citationsBySource(loadPlausibleFixture()).size).toBe(0);
    expect(citationsBySource(withDecisions(loadPlausibleFixture(), [])).size).toBe(0);
  });
});

describe('aggregate with decisions', () => {
  it('sets citedIn on every source and the decision total', () => {
    const { aggregates, totals } = aggregate(withDecisions(loadPlausibleFixture()));
    expect(totals.decisions).toBe(7);
    const by = new Map(aggregates.map((a) => [a.domain, a]));
    expect(by.get('escapeanalytics.com')?.metrics.citedIn).toBe(2);
    expect(by.get('escapeanalytics.com')?.citedBy).toEqual([
      'best privacy-friendly web analytics tools',
      'cheap privacy analytics for small websites under $10 a month',
    ]);
    expect(by.get('wordpress.org')?.metrics.citedIn).toBe(0);
    expect(by.get('wordpress.org')?.citedBy).toEqual([]);
  });

  it('adds nothing without decisions', () => {
    const plain = aggregate(loadPlausibleFixture());
    const empty = aggregate(withDecisions(loadPlausibleFixture(), []));
    expect(JSON.stringify(empty)).toBe(JSON.stringify(plain));
    expect('decisions' in plain.totals).toBe(false);
    for (const a of plain.aggregates) {
      expect('citedIn' in a.metrics).toBe(false);
      expect('citedBy' in a).toBe(false);
    }
  });
});

describe('weightsFor with decisions', () => {
  it('without sales or decisions equals the defaults', () => {
    expect(weightsFor(false, false)).toEqual({ ...DEFAULT_WEIGHTS });
    expect(weightsFor(false)).toEqual({ ...DEFAULT_WEIGHTS });
  });

  it('adds influence as a bonus on top and leaves the other weights untouched, with and without sales', () => {
    for (const hasSales of [false, true]) {
      const w = weightsFor(hasSales, true);
      const { influence, ...base } = w;
      expect(base).toEqual(weightsFor(hasSales, false));
      expect(sum(Object.values(base))).toBeCloseTo(1, 10);
      expect(influence).toBeCloseTo(INFLUENCE_BONUS / 100, 10);
      expect('sales' in w).toBe(hasSales);
    }
  });
});

function metrics(over: Partial<SourceMetrics> = {}): SourceMetrics {
  return {
    appearances: 12,
    reach: 6 / 16,
    queriesHit: 6,
    avgRank: 3,
    bestRank: 1,
    position: 0.8,
    persistence: 6 / 8,
    trend: 'steady',
    timeline: [1, 2, 0, 2, 2, 0, 2, 3],
    firstSeen: '2026-05-01',
    lastSeen: '2026-12-01',
    relevance: 0.8,
    mentionsCustomer: true,
    mentionsCompetitors: [],
    partnerFit: 0.6,
    ...over,
  };
}

function input(m: Partial<SourceMetrics> = {}, decisions = 20): ScoreInput & { citedQueries: string[] } {
  return {
    domain: 'reviews.example',
    kind: 'review-site',
    metrics: metrics(m),
    gapCoverage: 0.3,
    gapAppearances: 4,
    totals: { searches: 128, queries: 16, dates: 8, gapSearches: 35, decisions },
    inspected: true,
    citedQueries: ['best privacy analytics', 'cheap analytics', 'GA alternative', 'cookieless analytics'],
  };
}

describe('influence factor', () => {
  it('is the share of purchases that cite the source, full at INFLUENCE_FULL_SHARE', () => {
    expect(influenceFactor(0, 20).value).toBe(0);
    expect(influenceFactor(5, 20).value).toBeCloseTo(0.25 / INFLUENCE_FULL_SHARE, 10);
    expect(influenceFactor(15, 20).value).toBe(1);
    expect(influenceFactor(3, 0).value).toBe(0);
    expect(influenceFactor(3, 20).explanation).toBe('The buying agent relied on it in 3 of 20 simulated purchases (15 %).');
    expect(influenceFactor(0, 20).explanation).toBe(
      'Not among the pages the buying agent read on the latest date; this bonus adds nothing and takes nothing away.',
    );
  });

  it('with citedIn 0, score, tier, reasons and base factors equal those without decisions', () => {
    // Over many generated sources, so the tier boundaries are crossed too.
    for (let i = 0; i < 120; i++) {
      const r = (k: number) => ((i * 7919 + k * 104729) % 1000) / 1000;
      const m: Partial<SourceMetrics> = {
        appearances: 1 + Math.floor(r(1) * 20),
        reach: r(2),
        queriesHit: Math.floor(r(2) * 16),
        position: r(3),
        persistence: r(4),
        trend: (['steady', 'rising', 'fading', 'new', 'one-off'] as const)[i % 5],
        timeline: Array.from({ length: 8 }, (_, k) => (r(k + 5) > 0.3 ? 1 : 0)),
        relevance: r(13),
        partnerFit: r(14),
        citedIn: 0,
      };
      for (const hasSales of [false, true]) {
        const without = scoreSource(input(m, 0), weightsFor(hasSales, false));
        const withDecisions = scoreSource(input(m, 22), weightsFor(hasSales, true));
        expect(withDecisions.score).toBe(without.score);
        expect(withDecisions.offer).toEqual(without.offer);
        expect(withDecisions.reasons).toEqual(without.reasons);
        const influence = withDecisions.breakdown.find((b) => b.factor === 'influence')!;
        expect(influence.points).toBe(0);
        expect(withDecisions.breakdown.filter((b) => b.factor !== 'influence')).toEqual(without.breakdown);
      }
    }
  });

  it('lifts a cited source by at most INFLUENCE_BONUS points and can raise its tier', () => {
    const base = scoreSource(input({ citedIn: 0, timeline: [1, 1, 1, 1, 1, 1, 1, 1] }), weightsFor(false, true));
    const cited = scoreSource(input({ citedIn: 10, timeline: [1, 1, 1, 1, 1, 1, 1, 1] }), weightsFor(false, true));
    expect(cited.score - base.score).toBeGreaterThan(0);
    expect(cited.score - base.score).toBeLessThanOrEqual(INFLUENCE_BONUS);
    expect(cited.breakdown.find((b) => b.factor === 'influence')!.points).toBeCloseTo(INFLUENCE_BONUS, 5);
    const rank = { bronze: 1, silver: 2, gold: 3 } as const;
    expect(rank[cited.offer!.tier]).toBeGreaterThanOrEqual(rank[base.offer?.tier ?? 'bronze']);
    // Never above 100.
    const top = scoreSource(
      input({ citedIn: 20, reach: 1, position: 1, persistence: 1, relevance: 1, partnerFit: 1, timeline: [3, 3, 3, 3, 3, 3, 3, 3], appearances: 24 }),
      weightsFor(false, true),
    );
    expect(top.score).toBeLessThanOrEqual(100);
  });

  it('raises the score of a cited source and names the queries when it is a top factor', () => {
    const weights = weightsFor(false, true);
    const cited = scoreSource(input({ citedIn: 8 }), weights);
    const uncited = scoreSource(input({ citedIn: 0 }), weights);
    expect(cited.score).toBeGreaterThan(uncited.score);

    const f = cited.breakdown.find((b) => b.factor === 'influence')!;
    expect(f.value).toBeCloseTo(0.8, 3);
    expect(f.points).toBeCloseTo(f.weight * 0.8 * 100, 1);
    expect(f.explanation).toBe('The buying agent relied on it in 8 of 20 simulated purchases (40 %).');
    expect(cited.reasons).toContain(
      'The buying agent relied on it in 8 of 20 simulated purchases, for "best privacy analytics", "cheap analytics", "GA alternative" and 1 more.',
    );
    expect(uncited.reasons.some((r) => r.includes('buying agent'))).toBe(false);
    expect(sum(cited.breakdown.map((b) => b.weight))).toBeCloseTo(1 + INFLUENCE_BONUS / 100, 3);
  });

  it('is absent from the breakdown without decisions', () => {
    const out = scoreSource(input({}, 0), weightsFor(false));
    expect(out.breakdown.some((b) => b.factor === 'influence')).toBe(false);
  });
});

describe('Visibility.purchases', () => {
  it('counts only decisions whose query does not name the customer', () => {
    const sim = withDecisions(loadPlausibleFixture());
    const p = computePurchases(sim)!;
    expect(p.total).toBe(6);
    expect(p.customerConsidered).toBe(4);
    expect(p.customerChosen).toBe(2);
    // Names are grouped regardless of case and spacing; ties sort by name.
    expect(p.topChosen).toEqual([
      { product: 'Fathom Analytics', domain: 'usefathom.com', count: 2 },
      { product: 'Plausible Analytics', domain: 'plausible.io', count: 2 },
      { product: 'PostHog', domain: 'posthog.com', count: 1 },
    ]);
    expect(p.summary).toBe(
      'In 6 simulated purchases on searches that do not name Plausible Analytics, the buying agent considered it 4 times and chose it twice. ' +
        'Plausible Analytics tied with Fathom Analytics for the most choices (twice each).',
    );
  });

  it('names the competitor when it leads and says when the customer never won', () => {
    const lost: AgentDecision[] = plausibleDecisions().map((d) =>
      d.customerChosen ? { ...d, chosenProduct: 'Fathom Analytics', chosenDomain: 'usefathom.com', customerChosen: false } : d,
    );
    const p = computePurchases(withDecisions(loadPlausibleFixture(), lost))!;
    expect(p.customerChosen).toBe(0); // the q08 win is on a query that names the product, so it does not count
    expect(p.topChosen[0]).toEqual({ product: 'Fathom Analytics', domain: 'usefathom.com', count: 4 });
    expect(p.summary).toBe(
      'In 6 simulated purchases on searches that do not name Plausible Analytics, the buying agent considered it 4 times but never chose it. ' +
        'It chose Fathom Analytics most often (4 times).',
    );
  });

  it('counts several product names on one vendor domain as one vendor, named as in the profile', () => {
    // The PostHog pick becomes "Fathom MCP server" on a Fathom subdomain: Fathom 3, Plausible 2.
    const split: AgentDecision[] = plausibleDecisions().map((d) =>
      d.chosenProduct === 'PostHog' ? { ...d, chosenProduct: 'Fathom MCP server', chosenDomain: 'app.usefathom.com' } : d,
    );
    const p = computePurchases(withDecisions(loadPlausibleFixture(), split))!;
    expect(p.topChosen).toEqual([
      { product: 'Fathom Analytics', domain: 'usefathom.com', count: 3 },
      { product: 'Plausible Analytics', domain: 'plausible.io', count: 2 },
    ]);
    expect(p.summary).toBe(
      'In 6 simulated purchases on searches that do not name Plausible Analytics, the buying agent considered it 4 times and chose it twice. ' +
        'It chose Fathom Analytics most often (3 times), more often than Plausible Analytics (twice).',
    );
  });

  it('keys on the product name only when the domain is unknown', () => {
    const named: AgentDecision[] = plausibleDecisions().map((d) =>
      d.chosenProduct === 'PostHog' ? { ...d, chosenProduct: 'Some New Tool', chosenDomain: null } : d,
    );
    const p = computePurchases(withDecisions(loadPlausibleFixture(), named))!;
    expect(p.topChosen).toContainEqual({ product: 'Some New Tool', domain: null, count: 1 });
  });

  it('explains when every decision names the customer', () => {
    const named = plausibleDecisions().filter((d) => d.queryId === 'q08');
    const p = computePurchases(withDecisions(loadPlausibleFixture(), named))!;
    expect(p.total).toBe(0);
    expect(p.topChosen).toEqual([]);
    expect(p.summary).toBe(
      'The only simulated purchase came from a search that names Plausible Analytics, so it does not show how Plausible Analytics fares against competitors.',
    );
  });

  it('is absent from the visibility without decisions', () => {
    const classOf = () => 'independent' as const;
    expect('purchases' in computeVisibility(loadPlausibleFixture(), classOf)).toBe(false);
    expect('purchases' in computeVisibility(withDecisions(loadPlausibleFixture(), []), classOf)).toBe(false);
    expect(computeVisibility(withDecisions(loadPlausibleFixture()), classOf).purchases?.total).toBe(6);
  });
});
