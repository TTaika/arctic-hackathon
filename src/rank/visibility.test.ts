import { describe, expect, it } from 'vitest';
import type { QueryIntent, SearchRun, SimQuery, Simulation, SourceClass } from '../../shared/types.ts';
import { aggregate } from './metrics.ts';
import { adviseOwned, computeVisibility } from './visibility.ts';

function makeSim(
  queries: { id: string; intent: QueryIntent; topic?: string; namesProduct?: boolean }[],
  dates: string[],
  runs: { q: string; d: string; hits?: string[]; error?: string }[],
): Simulation {
  const simQueries: SimQuery[] = queries.map((q) => ({
    id: q.id,
    text: `text of ${q.id}`,
    intent: q.intent,
    topic: q.topic ?? q.id,
    persona: 'buyer',
    detail: 'short',
    namesProduct: q.namesProduct ?? false,
  }));
  const simRuns: SearchRun[] = runs.map((r) => ({
    queryId: r.q,
    asOf: r.d,
    method: 'time-machine',
    error: r.error,
    hits: (r.hits ?? []).map((url, i) => {
      const domain = new URL(url).hostname.replace(/^www\./, '');
      return { rank: i + 1, url, domain, title: `title ${url}`, snippet: '' };
    }),
  }));
  return {
    profile: {
      name: 'Acme',
      domain: 'acme.io',
      oneLiner: '',
      category: 'web analytics',
      audience: '',
      useCases: [],
      competitors: [{ name: 'Rival', domain: 'rival.com' }],
      ownedDomains: [],
    },
    queries: simQueries,
    dates,
    runs: simRuns,
    stats: { planned: runs.length, done: runs.length, failed: 0, empty: 0, byMethod: {} },
    notes: [],
  };
}

const classOf = (d: string): SourceClass => (d.endsWith('acme.io') ? 'owned' : d === 'rival.com' ? 'out-of-reach' : 'independent');

const D = ['2026-01-01', '2026-02-01'];
const filler = (n: number) => Array.from({ length: n }, (_, i) => `https://filler${i}.example/`);

describe('computeVisibility', () => {
  const sim = makeSim(
    [
      { id: 'q01', intent: 'need' },
      { id: 'q02', intent: 'comparison' },
    ],
    D,
    [
      { q: 'q01', d: D[0], hits: ['https://blog.example/', 'https://acme.io/'] },
      { q: 'q01', d: D[1], hits: ['https://acme.io/', 'https://rival.com/'] },
      { q: 'q02', d: D[0], hits: ['https://rival.com/', 'https://blog.example/'] },
      { q: 'q02', d: D[1], hits: ['https://rival.com/', 'https://blog.example/'] },
      { q: 'q02', d: D[1], error: 'boom' },
    ],
  );
  const v = computeVisibility(sim, classOf);

  it('computes owned share and the average best owned rank', () => {
    expect(v.ownedShare).toBe(0.5);
    expect(v.avgOwnedRank).toBe(1.5);
  });

  it('splits owned share by date and by intent', () => {
    expect(v.byDate).toEqual([
      { asOf: D[0], ownedShare: 0.5 },
      { asOf: D[1], ownedShare: 0.5 },
    ]);
    expect(v.byIntent).toEqual([
      { intent: 'need', ownedShare: 1, searches: 2 },
      { intent: 'comparison', ownedShare: 0, searches: 2 },
    ]);
  });

  it('gives share of hits by class, summing to 1', () => {
    expect(v.byClass.owned).toBe(2 / 8);
    expect(v.byClass['out-of-reach']).toBe(3 / 8);
    expect(v.byClass.independent).toBe(3 / 8);
  });

  it('lists profile competitors with the share of searches they appear in', () => {
    expect(v.topCompetitors).toEqual([{ domain: 'rival.com', share: 0.75 }]);
  });

  it('writes a summary with the numbers', () => {
    expect(v.summary).toContain('2 of 4');
    expect(v.summary).toContain('need searches (100%)');
    expect(v.summary).toContain('comparison searches (0%)');
    expect(v.summary).toContain('rival.com');
  });

  it('handles no searches', () => {
    const empty = computeVisibility(makeSim([], D, []), classOf);
    expect(empty.ownedShare).toBe(0);
    expect(empty.avgOwnedRank).toBeNull();
    expect(empty.summary).toMatch(/cannot be measured/);
  });
});

describe('adviseOwned', () => {
  it('returns no advice when the customer is everywhere and ranks first', () => {
    const sim = makeSim(
      [
        { id: 'q01', intent: 'need' },
        { id: 'q02', intent: 'comparison' },
      ],
      D,
      [
        { q: 'q01', d: D[0], hits: ['https://acme.io/'] },
        { q: 'q01', d: D[1], hits: ['https://acme.io/'] },
        { q: 'q02', d: D[0], hits: ['https://acme.io/'] },
        { q: 'q02', d: D[1], hits: ['https://acme.io/'] },
      ],
    );
    expect(adviseOwned(sim, aggregate(sim).aggregates, classOf)).toEqual([]);
  });

  it('flags an intent where the customer is invisible and names who appears', () => {
    const sim = makeSim(
      [
        { id: 'q01', intent: 'need', topic: 't' },
        { id: 'q02', intent: 'comparison', topic: 't' },
      ],
      D,
      [
        { q: 'q01', d: D[0], hits: ['https://acme.io/'] },
        { q: 'q01', d: D[1], hits: ['https://acme.io/'] },
        { q: 'q02', d: D[0], hits: ['https://rival.com/', 'https://blog.example/'] },
        { q: 'q02', d: D[1], hits: ['https://rival.com/'] },
      ],
    );
    const advice = adviseOwned(sim, aggregate(sim).aggregates, classOf);
    expect(advice).toHaveLength(1);
    expect(advice[0].url).toBe('');
    expect(advice[0].issue).toContain('comparison');
    expect(advice[0].issue).toContain('no page of yours appeared in any of 2 (against 50% across all searches)');
    expect(advice[0].issue).toContain('out-of-reach sources rival.com (2 searches)');
    expect(advice[0].issue).toContain('independent sources blog.example (1 search)');
    expect(advice[0].evidence).toEqual([`"text of q02": no page of yours on 2 of 2 dates (${D[0]}, ${D[1]})`]);
  });

  it('flags an intent where the customer is rare, without repeating it as a brand miss', () => {
    const dates = ['2026-01-01', '2026-02-01', '2026-03-01', '2026-04-01'];
    const sim = makeSim(
      [
        { id: 'q01', intent: 'need', topic: 't' },
        { id: 'q02', intent: 'comparison', topic: 't', namesProduct: true },
      ],
      dates,
      [
        ...dates.map((d) => ({ q: 'q01', d, hits: ['https://acme.io/'] })),
        ...dates.map((d, i) => ({ q: 'q02', d, hits: i === 0 ? ['https://acme.io/'] : ['https://rival.com/'] })),
      ],
    );
    const advice = adviseOwned(sim, aggregate(sim).aggregates, classOf);
    expect(advice).toHaveLength(1);
    expect(advice[0].issue).toContain('only 1 of 4 (25%, against 63% across all searches)');
    expect(advice[0].issue).toContain('rival.com (3 searches)');
    expect(advice[0].evidence).toEqual([`"text of q02": no page of yours on 3 of 4 dates (${dates[1]}, ${dates[2]}, ${dates[3]})`]);
  });

  it('flags brand searches without the customer', () => {
    const sim = makeSim([{ id: 'q01', intent: 'brand', namesProduct: true }], D, [
      { q: 'q01', d: D[0], hits: ['https://blog.example/'] },
      { q: 'q01', d: D[1], hits: ['https://acme.io/'] },
    ]);
    const advice = adviseOwned(sim, aggregate(sim).aggregates, classOf);
    expect(advice).toHaveLength(1);
    expect(advice[0].issue).toContain('1 of 2 searches that name Acme');
    expect(advice[0].issue).toContain('independent sources blog.example (1 search)');
    expect(advice[0].evidence).toEqual([`"text of q01": no page of yours on 1 of 2 dates (${D[0]})`]);
  });

  /** Owned on every date except the dates listed in `missOn` (by index); misses show rival.com and blog.example. */
  const runsFor = (q: string, dates: string[], missOn: number[]) =>
    dates.map((d, i) => ({ q, d, hits: missOn.includes(i) ? ['https://rival.com/', 'https://blog.example/'] : ['https://acme.io/'] }));
  const dates12 = Array.from({ length: 12 }, (_, i) => `2026-${String(i + 1).padStart(2, '0')}-01`);

  it('flags an intent well below the product average even when it is far from invisible', () => {
    // need 12/12, category 12/12, alternative 7/12 (58%): average 31/36 = 86%, so the line is 78%.
    const sim = makeSim(
      [
        { id: 'q01', intent: 'need', topic: 'a' },
        { id: 'q02', intent: 'category', topic: 'b' },
        { id: 'q03', intent: 'alternative', topic: 'c' },
      ],
      dates12,
      [...runsFor('q01', dates12, []), ...runsFor('q02', dates12, []), ...runsFor('q03', dates12, [0, 2, 4, 6, 8])],
    );
    const advice = adviseOwned(sim, aggregate(sim).aggregates, classOf);
    expect(advice).toHaveLength(1);
    expect(advice[0].issue).toContain('Weak on alternative searches');
    expect(advice[0].issue).toContain('only 7 of 12 (58%, against 86% across all searches)');
    expect(advice[0].evidence).toEqual([
      `"text of q03": no page of yours on 5 of 12 dates (${dates12[0]}, ${dates12[2]}, ${dates12[4]} and 2 more)`,
    ]);
  });

  it('does not flag an intent that is only slightly below average', () => {
    // need 12/12, alternative 11/12: average 96%, alternative 92% is above the 86% line; one miss is too few anyway.
    const sim = makeSim(
      [
        { id: 'q01', intent: 'need' },
        { id: 'q02', intent: 'alternative' },
      ],
      dates12,
      [...runsFor('q01', dates12, []), ...runsFor('q02', dates12, [3])],
    );
    expect(adviseOwned(sim, aggregate(sim).aggregates, classOf)).toEqual([]);
  });

  it('flags a weak topic that spans intents, but not a topic whose misses an intent gap already explains', () => {
    // Topic "pricing" mixes need and category queries; only its category query misses, and category as a whole
    // stays above the line because its other query is always owned. Topic "fathom" sits inside the comparison gap.
    const sim = makeSim(
      [
        { id: 'q01', intent: 'need', topic: 'pricing' },
        { id: 'q02', intent: 'category', topic: 'pricing' },
        { id: 'q03', intent: 'category', topic: 'speed' },
        { id: 'q04', intent: 'need', topic: 'speed' },
        { id: 'q05', intent: 'need', topic: 'setup' },
        { id: 'q06', intent: 'category', topic: 'setup' },
        { id: 'q07', intent: 'comparison', topic: 'fathom' },
      ],
      dates12,
      [
        ...runsFor('q01', dates12, [0, 1, 2, 3, 4, 5]),
        ...runsFor('q02', dates12, [0, 1, 2, 3, 4, 5]),
        ...['q03', 'q04', 'q05', 'q06'].flatMap((q) => runsFor(q, dates12, [])),
        ...runsFor('q07', dates12, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]),
      ],
    );
    const advice = adviseOwned(sim, aggregate(sim).aggregates, classOf);
    const issues = advice.map((a) => a.issue);
    expect(issues.some((i) => i.startsWith('Weak on comparison searches'))).toBe(true);
    expect(issues.some((i) => i.startsWith('Weak on searches about "pricing"'))).toBe(true);
    expect(issues.some((i) => i.includes('"fathom"'))).toBe(false);
    expect(issues.some((i) => i.includes('"speed"') || i.includes('"setup"'))).toBe(false);
    // Sorted by searches without an owned page: pricing (12) before comparison (10).
    expect(issues[0]).toMatch(/^Weak on searches about "pricing"/);
  });

  it('returns at most 6 items, the ones covering the most searches first', () => {
    // 8 weak topics with 4..11 misses each and 16 strong queries, all one intent (so the intent equals the average):
    // average 228/288 = 79%, line 71%, so every weak topic (67% or less) is a gap.
    const weak = Array.from({ length: 8 }, (_, i) => ({ id: `w${i}`, intent: 'need' as const, topic: `t${i}` }));
    const strong = Array.from({ length: 16 }, (_, i) => ({ id: `s${i}`, intent: 'need' as const, topic: 's' }));
    const sim = makeSim(
      [...weak, ...strong],
      dates12,
      [
        ...weak.flatMap((q, i) => runsFor(q.id, dates12, Array.from({ length: i + 4 }, (_, k) => k))),
        ...strong.flatMap((q) => runsFor(q.id, dates12, [])),
      ],
    );
    const advice = adviseOwned(sim, aggregate(sim).aggregates, classOf);
    expect(advice).toHaveLength(6);
    expect(advice.map((a) => a.issue.match(/"(t\d)"/)?.[1])).toEqual(['t7', 't6', 't5', 't4', 't3', 't2']);
  });

  it('flags an owned page that ranks low', () => {
    const sim = makeSim([{ id: 'q01', intent: 'use-case' }], D, [
      { q: 'q01', d: D[0], hits: [...filler(6), 'https://acme.io/pricing'] },
      { q: 'q01', d: D[1], hits: [...filler(7), 'https://acme.io/pricing'] },
    ]);
    const advice = adviseOwned(sim, aggregate(sim).aggregates, classOf);
    expect(advice).toHaveLength(1);
    expect(advice[0].url).toBe('https://acme.io/pricing');
    expect(advice[0].issue).toContain('average 7.5');
    expect(advice[0].issue).toContain('use-case');
    expect(advice[0].evidence).toEqual([`"text of q01" (${D[0]}): rank 7`, `"text of q01" (${D[1]}): rank 8`]);
  });

  it('flags a fading owned domain', () => {
    const dates = ['2026-01-01', '2026-02-01', '2026-03-01', '2026-04-01'];
    const sim = makeSim(
      [
        { id: 'q01', intent: 'need', topic: 'x' },
        { id: 'q02', intent: 'need', topic: 'x' },
      ],
      dates,
      [
        { q: 'q01', d: dates[0], hits: ['https://acme.io/'] },
        { q: 'q02', d: dates[0], hits: ['https://acme.io/'] },
        { q: 'q01', d: dates[1], hits: ['https://acme.io/'] },
        { q: 'q02', d: dates[1], hits: ['https://acme.io/'] },
        { q: 'q01', d: dates[2], hits: ['https://acme.io/'] },
        { q: 'q02', d: dates[2], hits: ['https://blog.example/'] },
        { q: 'q01', d: dates[3], hits: ['https://blog.example/'] },
        { q: 'q02', d: dates[3], hits: ['https://blog.example/'] },
      ],
    );
    const advice = adviseOwned(sim, aggregate(sim).aggregates, classOf);
    expect(advice).toHaveLength(1);
    expect(advice[0].issue).toContain('fading');
    expect(advice[0].issue).toContain('4 times in the first half');
    expect(advice[0].issue).toContain('1 time in the second');
  });
});
