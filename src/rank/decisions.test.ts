// v4 simulated purchases: citations per source, the influence factor, the weights and Visibility.purchases.
import { describe, expect, it } from 'vitest';
import type { AgentDecision, SourceMetrics } from '../../shared/types.ts';
import { citationsBySource, computePurchases } from './decisions.ts';
import { loadPlausibleFixture } from './fixtures.ts';
import { plausibleDecisions, withDecisions } from './fixtures-decisions.ts';
import type { ScoreInput } from './internal.ts';
import { aggregate } from './metrics.ts';
import { DEFAULT_WEIGHTS, INFLUENCE_FULL_SHARE, influenceFactor, scoreSource, weightsFor } from './score.ts';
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

  it('adds influence and renormalizes to 1, with and without sales', () => {
    for (const hasSales of [false, true]) {
      const w = weightsFor(hasSales, true);
      expect(sum(Object.values(w))).toBeCloseTo(1, 10);
      expect(w.influence).toBeGreaterThan(0);
      expect('sales' in w).toBe(hasSales);
      // Proportions of the default factors are kept.
      expect(w.reach / w.relevance).toBeCloseTo(DEFAULT_WEIGHTS.reach / DEFAULT_WEIGHTS.relevance, 10);
      expect(w.reach).toBeLessThan(DEFAULT_WEIGHTS.reach);
    }
    // Influence weighs as much as sales.
    const both = weightsFor(true, true);
    expect(both.influence).toBeCloseTo(both.sales, 10);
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
    expect(influenceFactor(0, 20).explanation).toContain('did not rely on it in any of 20');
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
    expect(sum(cited.breakdown.map((b) => b.weight))).toBeCloseTo(1, 3);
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
