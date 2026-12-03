import { describe, expect, it } from 'vitest';
import { computeOpportunity } from '../shared/opportunity.ts';
import type { RankingResult, Simulation } from '../shared/types.ts';

const hit = (rank: number, domain: string) => ({ rank, url: `https://${domain}/p`, domain, title: '', snippet: '' });
const source = (domain: string, cls: string, score: number, offer = false) =>
  ({ domain, class: cls, score, offer: offer ? { tier: 'silver', commissionPct: 20, reasoning: '' } : undefined }) as never;

const sim = {
  queries: [
    { id: 'q01', intent: 'need', namesProduct: false },
    { id: 'q02', intent: 'brand', namesProduct: true },
  ],
  runs: [
    { queryId: 'q01', asOf: '2026-01-01', method: 'time-machine', hits: [hit(1, 'rival.com'), hit(2, 'blog.com')] },
    { queryId: 'q01', asOf: '2026-02-01', method: 'time-machine', hits: [hit(1, 'rival.com'), hit(2, 'other.org')] },
    { queryId: 'q02', asOf: '2026-01-01', method: 'time-machine', hits: [hit(1, 'mine.com'), hit(2, 'blog.com')] },
    { queryId: 'q02', asOf: '2026-02-01', method: 'time-machine', hits: [hit(1, 'rival.com'), hit(2, 'unknown.net')] },
    { queryId: 'q02', asOf: '2026-03-01', method: 'time-machine', hits: [], error: 'failed' },
  ],
  decisions: [
    { queryId: 'q01', readUrls: ['https://rival.com/p', 'https://blog.com/p'], customerChosen: false, customerConsidered: false },
    { queryId: 'q01', readUrls: ['https://rival.com/p'], customerChosen: true, customerConsidered: true },
    { queryId: 'q02', readUrls: ['https://mine.com/p'], customerChosen: true, customerConsidered: true },
  ],
} as unknown as Simulation;

const ranking = {
  sources: [source('mine.com', 'owned', 0), source('blog.com', 'independent', 60, true), source('other.org', 'independent', 20), source('rival.com', 'out-of-reach', 0)],
} as unknown as RankingResult;

describe('computeOpportunity', () => {
  const o = computeOpportunity(sim, ranking);

  it('splits every result slot by class, unknown domains out of reach, shares summing to 1', () => {
    expect(o.results).toMatchObject({ total: 8, owned: 1, independent: 3, outOfReach: 4 });
    expect(o.results.ownedShare + o.results.independentShare + o.results.outOfReachShare).toBeCloseTo(1);
  });

  it('counts searches found now, with the offered sources, and with all independent ones; failed searches are left out', () => {
    expect(o.found).toMatchObject({ searches: 4, now: 1, affiliates: 1, withAffiliates: 2, withAllIndependent: 3 });
    expect(o.found.withAffiliatesShare).toBe(0.5);
  });

  it('lists only sources with an offer and the searches each adds', () => {
    expect(o.best).toHaveLength(1);
    expect(o.best[0]).toMatchObject({ domain: 'blog.com', tier: 'silver', searches: 2, addedSearches: 1, addedShare: 0.25 });
  });

  it('counts purchases on searches that do not name the product', () => {
    expect(o.bought).toMatchObject({ total: 2, now: 1, notConsidered: 1, reachable: 1 });
    // Today: weighed in 1 of 2 and bought in that one. Best case: weighed in both, bought at the same rate.
    expect(o.bought).toMatchObject({ considered: 1, consideredShare: 0.5 });
    expect(o.bought?.optimal).toEqual({ considered: 2, consideredShare: 1, bought: 2, boughtShare: 1 });
    // The offered source adds 1 of 4 searches (0.25): weighed in 0.5 + 0.25 of purchases, bought at the same rate.
    expect(o.bought?.withAffiliates).toEqual({ considered: 2, consideredShare: 0.75, bought: 2, boughtShare: 0.75 });
  });

  it('gives zero shares, not NaN, for an empty simulation', () => {
    const empty = computeOpportunity({ queries: [], runs: [] } as unknown as Simulation, { sources: [] } as unknown as RankingResult);
    expect(empty.results.ownedShare).toBe(0);
    expect(empty.found.nowShare).toBe(0);
    expect(empty.bought).toBeUndefined();
  });
});
