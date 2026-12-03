import { describe, expect, it } from 'vitest';
import { DEMO_PRICE_CENTS, demoInvites, demoSales } from '../shared/demo-affiliates.ts';
import type { InviteRequest, RankedSource, RankingResult } from '../shared/types.ts';

function source(domain: string, score: number, appearances: number, kind: RankedSource['kind'], pct = 20): RankedSource {
  return {
    domain,
    class: 'independent',
    classReason: '',
    kind,
    score,
    breakdown: [],
    reasons: [],
    evidence: [],
    topPages: [],
    offer: { tier: 'silver', commissionPct: pct, reasoning: '' },
    metrics: { appearances } as RankedSource['metrics'],
  };
}
const ranking = {
  sources: [
    source('a.com', 60, 30, 'review-site', 30),
    source('b.com', 50, 10, 'blog'),
    source('c.com', 40, 5, 'blog'),
    source('d.com', 30, 20, 'review-site'),
  ],
} as RankingResult;
const reqs: InviteRequest[] = ranking.sources.map((s) => ({ domain: s.domain, name: s.domain, sendTo: `me+${s.domain}@x.com`, offer: s.offer! }));

describe('demo affiliate data', () => {
  it('marks every invitation as demo test data and sends nothing', () => {
    const invites = demoInvites(reqs);
    expect(invites).toHaveLength(4);
    for (const i of invites) expect(i).toMatchObject({ status: 'pending', mode: 'test', source: 'demo' });
  });

  it('makes sales that are labelled, deterministic and follow the ranking', () => {
    const first = demoSales(demoInvites(reqs), ranking);
    const second = demoSales(demoInvites(reqs), ranking);
    expect(first.sales.map((s) => [s.domain, s.clicks, s.conversions])).toEqual(second.sales.map((s) => [s.domain, s.clicks, s.conversions]));
    for (const s of first.sales) expect(s).toMatchObject({ testData: true, source: 'demo', referralLink: '' });

    // every fourth invitee by score stays pending and has no sales
    expect(first.sales.map((s) => s.domain)).toEqual(['a.com', 'b.com', 'c.com']);
    expect(first.invites.find((i) => i.domain === 'd.com')?.status).toBe('pending');
    expect(first.invites.find((i) => i.domain === 'a.com')?.status).toBe('accepted');

    const a = first.sales[0];
    expect(a.clicks).toBe(20 + 30 * 6);
    expect(a.conversions).toBe(Math.round(a.clicks * 0.04));
    expect(a.earningsCents).toBe(a.conversions * Math.round(DEMO_PRICE_CENTS * 0.3));
    expect(a.commissions).toHaveLength(a.conversions);
  });

  it('ignores invitations that came from CREEM', () => {
    const real = demoInvites(reqs).map((i) => ({ ...i, source: 'creem' as const }));
    expect(demoSales(real, ranking).sales).toEqual([]);
  });
});
