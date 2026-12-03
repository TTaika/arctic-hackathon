import { describe, expect, it } from 'vitest';
import type { AffiliateSales, RankedSource, RankingResult, Simulation, SimQuery } from '../../shared/types.ts';
import { computeFocus } from './focus.ts';

function q(id: string, topic: string, intent: SimQuery['intent']): SimQuery {
  return { id, text: `${topic} ${intent}`, intent, topic, persona: 'buyer', detail: 'short', namesProduct: false };
}

const queries = [
  q('q01', 'GDPR compliance', 'need'),
  q('q02', 'GDPR compliance', 'comparison'),
  q('q03', 'pricing', 'budget'),
  q('q04', 'self-hosting', 'use-case'),
];

const sim = {
  profile: { name: 'Acme', domain: 'acme.io', oneLiner: '', category: 'analytics', audience: '', useCases: [], competitors: [], ownedDomains: ['acme.io'] },
  queries,
  dates: ['2026-11-01', '2026-12-01'],
  runs: [
    {
      queryId: 'q04',
      asOf: '2026-12-01',
      method: 'live',
      hits: [{ rank: 1, url: 'https://forumonly.org/t/1', domain: 'forumonly.org', title: 't', snippet: '' }],
    },
  ],
  stats: { planned: 8, done: 8, failed: 0, empty: 0, byMethod: { live: 8 } },
  notes: [],
} as Simulation;

function source(domain: string, kind: RankedSource['kind'], queryIds: string[]): RankedSource {
  return {
    domain,
    class: 'independent',
    classReason: '',
    kind,
    metrics: {} as RankedSource['metrics'],
    score: 50,
    breakdown: [],
    reasons: [],
    evidence: queryIds.map((id, i) => ({ queryId: id, queryText: id, asOf: '2026-12-01', rank: i + 1, url: `https://${domain}/`, title: '' })),
    topPages: [],
  };
}

const ranking = {
  sources: [source('gdprblog.com', 'blog', ['q01', 'q02', 'q01']), source('dealsite.com', 'review-site', ['q03'])],
} as RankingResult;

function aff(domain: string | undefined, conversions: number, earningsCents: number, testData = true): AffiliateSales {
  return {
    affiliateId: domain ?? 'x',
    email: 'inbox+x@example.com',
    name: domain ?? 'x',
    domain,
    status: 'active',
    referralCode: 'X',
    referralLink: 'https://acme.io/?ref=X',
    clicks: 10,
    conversions,
    earningsCents,
    currency: 'EUR',
    commissions: [],
    testData,
  };
}

describe('computeFocus', () => {
  it('no sales: everything neutral, with a reason saying so', () => {
    const f = computeFocus(sim, ranking, [], 2);
    expect(f.round).toBe(2);
    expect(Object.values(f.topics).every((w) => w === 1)).toBe(true);
    expect(Object.values(f.intents).every((w) => w === 1)).toBe(true);
    expect(Object.values(f.sourceKinds).every((w) => w === 1)).toBe(true);
    expect(f.basedOn).toEqual([]);
    expect(f.reasons).toHaveLength(1);
    expect(f.reasons[0]).toMatch(/neutral/);
  });

  it('affiliates without conversions also stay neutral', () => {
    const f = computeFocus(sim, ranking, [aff('gdprblog.com', 0, 0)], 2);
    expect(Object.values(f.topics).every((w) => w === 1)).toBe(true);
    expect(f.reasons[0]).toMatch(/no sales yet.*test data/);
    expect(f.testData).toBe(true);
  });

  it('moves weight toward the topics, intents and kind of the source that sold', () => {
    const f = computeFocus(sim, ranking, [aff('gdprblog.com', 3, 4500)], 2);
    expect(f.topics['GDPR compliance']).toBeGreaterThan(1);
    expect(f.topics['pricing']).toBe(1);
    expect(f.topics['self-hosting']).toBe(1);
    expect(f.intents.need!).toBeGreaterThan(f.intents.comparison!);
    expect(f.intents.comparison!).toBeGreaterThan(1);
    expect(f.intents.budget).toBe(1);
    expect(f.sourceKinds.blog!).toBeGreaterThan(1);
    expect(f.sourceKinds['review-site']).toBe(1);
    for (const w of [...Object.values(f.topics), ...Object.values(f.intents), ...Object.values(f.sourceKinds)]) {
      expect(w).toBeLessThanOrEqual(3);
    }
    expect(f.basedOn).toEqual([{ domain: 'gdprblog.com', conversions: 3, earningsCents: 4500 }]);
    expect(f.testData).toBe(true);
    const text = f.reasons.join(' ');
    expect(text).toContain('gdprblog.com');
    expect(text).toContain('3 sales');
    expect(text).toContain('test data');
    expect(text).toContain('GDPR compliance');
  });

  it('labels demo sales (v7) as test data, not a real sale; CREEM test sales keep their label', () => {
    const demo = computeFocus(sim, ranking, [{ ...aff('gdprblog.com', 3, 4500), source: 'demo' }], 2);
    const text = demo.reasons.join(' ');
    expect(text).toContain('3 sales worth');
    expect(text).toContain('(test data, not a real sale)');
    expect(text).not.toContain('CREEM');
    const creem = computeFocus(sim, ranking, [{ ...aff('gdprblog.com', 3, 4500), source: 'creem' }], 2).reasons.join(' ');
    expect(creem).toContain('(CREEM test data)');
    expect(computeFocus(sim, ranking, [aff('gdprblog.com', 3, 4500)], 2).reasons.join(' ')).toContain('(CREEM test data)');
    const none = computeFocus(sim, ranking, [{ ...aff('gdprblog.com', 0, 0), source: 'demo' }], 2).reasons[0];
    expect(none).not.toContain('CREEM');
  });

  it('never steers toward brand searches: credit goes to the non-brand appearances only', () => {
    const brandQ: SimQuery = { ...q('q05', 'Acme brand', 'brand'), namesProduct: true };
    const namedQ: SimQuery = { ...q('q06', 'Acme pricing', 'budget'), namesProduct: true };
    const bsim = { ...sim, queries: [...queries, brandQ, namedQ] } as Simulation;
    const branded = { sources: [source('mixed.com', 'blog', ['q05', 'q05', 'q06', 'q02']), source('brandonly.com', 'blog', ['q05', 'q06'])] } as RankingResult;
    const f = computeFocus(bsim, branded, [aff('mixed.com', 3, 3000)], 2);
    expect(f.topics['GDPR compliance']).toBeGreaterThan(1);
    expect(f.intents.comparison!).toBeGreaterThan(1);
    expect(f.intents.brand).toBe(1);
    expect(f.intents.budget).toBe(1);
    expect(f.topics['Acme brand']).toBe(1);
    expect(f.topics['Acme pricing']).toBe(1);
    expect(f.reasons.join(' ')).not.toMatch(/brand ×|Acme brand/);

    const only = computeFocus(bsim, branded, [aff('brandonly.com', 2, 2000)], 2);
    expect(Object.values(only.topics).every((w) => w === 1)).toBe(true);
    expect(Object.values(only.intents).every((w) => w === 1)).toBe(true);
    expect(only.reasons[0]).toContain('it appeared only in searches that name the product, so it gives no direction');
  });

  it('splits the push by earnings share', () => {
    const f = computeFocus(sim, ranking, [aff('gdprblog.com', 3, 3000), aff('dealsite.com', 1, 1000)], 3);
    expect(f.topics['GDPR compliance']).toBeGreaterThan(f.topics['pricing']);
    expect(f.topics['pricing']).toBeGreaterThan(1);
    expect(f.sourceKinds.blog!).toBeGreaterThan(f.sourceKinds['review-site']!);
    expect(f.basedOn.map((b) => b.domain)).toEqual(['gdprblog.com', 'dealsite.com']);
  });

  it('falls back to the raw runs for a selling domain missing from the ranking', () => {
    const f = computeFocus(sim, ranking, [aff('forumonly.org', 1, 1000, false)], 2);
    expect(f.topics['self-hosting']).toBeGreaterThan(1);
    expect(f.testData).toBe(false);
    expect(f.reasons.join(' ')).not.toContain('test data');
  });

  it('a selling domain that never appeared does not move the focus, and says so', () => {
    const f = computeFocus(sim, ranking, [aff('elsewhere.net', 2, 2000)], 2);
    expect(Object.values(f.topics).every((w) => w === 1)).toBe(true);
    expect(f.reasons[0]).toContain('never appeared');
    expect(f.basedOn).toHaveLength(1);
  });
});
