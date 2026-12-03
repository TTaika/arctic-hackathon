import { describe, expect, it } from 'vitest';
import type { QueryIntent, SearchRun, SimQuery, Simulation } from '../../shared/types.ts';
import { aggregate, isOwnedDomain, positionOf, trendOf } from './metrics.ts';

function makeSim(
  queries: { id: string; intent?: QueryIntent; topic?: string; namesProduct?: boolean }[],
  dates: string[],
  runs: { q: string; d: string; hits?: string[]; error?: string }[],
): Simulation {
  const simQueries: SimQuery[] = queries.map((q) => ({
    id: q.id,
    text: `text of ${q.id}`,
    intent: q.intent ?? 'need',
    topic: q.topic ?? 'general',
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
      return { rank: i + 1, url, domain, title: `title ${url}`, snippet: `snippet ${url}` };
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
      ownedDomains: ['acme-docs.dev'],
    },
    queries: simQueries,
    dates,
    runs: simRuns,
    stats: { planned: runs.length, done: runs.length, failed: 0, empty: 0, byMethod: {} },
    notes: [],
  };
}

describe('trendOf', () => {
  it('one-off when seen on one date', () => {
    expect(trendOf([0, 0, 3, 0, 0, 0])).toBe('one-off');
    expect(trendOf([0, 0, 0])).toBe('one-off');
  });
  it('new when only in the last third', () => {
    expect(trendOf([0, 0, 0, 0, 1, 2])).toBe('new');
  });
  it('rising when the second half clearly beats the first', () => {
    expect(trendOf([1, 0, 0, 2, 2, 1])).toBe('rising');
  });
  it('fading when the first half clearly beats the second', () => {
    expect(trendOf([2, 2, 1, 1, 0, 0])).toBe('fading');
  });
  it('steady otherwise, one stray appearance does not flip it', () => {
    expect(trendOf([1, 1, 1, 1, 1, 1])).toBe('steady');
    expect(trendOf([1, 1, 1, 1, 1, 0])).toBe('steady');
    expect(trendOf([1, 0, 0, 0, 1, 0])).toBe('steady');
  });
});

describe('positionOf', () => {
  it('maps rank 1..10 to 1..0.1 and clamps below', () => {
    expect(positionOf(1)).toBe(1);
    expect(positionOf(10)).toBeCloseTo(0.1);
    expect(positionOf(15)).toBe(0);
  });
});

describe('isOwnedDomain', () => {
  it('matches the product domain, its subdomains and owned domains', () => {
    const sim = makeSim([], [], []);
    expect(isOwnedDomain(sim.profile, 'acme.io')).toBe(true);
    expect(isOwnedDomain(sim.profile, 'docs.acme.io')).toBe(true);
    expect(isOwnedDomain(sim.profile, 'acme-docs.dev')).toBe(true);
    expect(isOwnedDomain(sim.profile, 'rival.com')).toBe(false);
  });
  it('matches publisher-platform sources by publisher, not by host', () => {
    const sim = makeSim([], [], []);
    sim.profile.ownedDomains = ['github.com/acme'];
    expect(isOwnedDomain(sim.profile, 'github.com/acme')).toBe(true);
    expect(isOwnedDomain(sim.profile, 'github.com/other')).toBe(false);
    expect(isOwnedDomain(sim.profile, 'github.com')).toBe(false);
  });
});

describe('aggregate', () => {
  const dates = ['2026-01-01', '2026-02-01', '2026-03-01'];
  const sim = makeSim(
    [{ id: 'q01' }, { id: 'q02' }, { id: 'q03' }, { id: 'q04' }],
    dates,
    [
      { q: 'q01', d: dates[0], hits: ['https://blog.example/a', 'https://acme.io/', 'https://blog.example/b'] },
      { q: 'q02', d: dates[0], hits: ['https://rival.com/', 'https://blog.example/a'] },
      { q: 'q01', d: dates[1], hits: ['https://acme.io/', 'https://news.example/x'] },
      { q: 'q02', d: dates[1], hits: ['https://news.example/x', 'https://blog.example/a'] },
      { q: 'q03', d: dates[2], error: 'timeout' },
      { q: 'q01', d: dates[2], hits: [] },
    ],
  );
  const { aggregates, totals } = aggregate(sim);
  const get = (d: string) => aggregates.find((a) => a.domain === d)!;

  it('computes totals over non-error runs', () => {
    expect(totals).toEqual({ searches: 5, queries: 4, dates: 3, gapSearches: 3 });
  });

  it('counts one appearance per search, using the best hit', () => {
    const blog = get('blog.example');
    expect(blog.metrics.appearances).toBe(3);
    expect(blog.metrics.queriesHit).toBe(2);
    expect(blog.metrics.reach).toBe(0.5);
    expect(blog.metrics.bestRank).toBe(1);
    expect(blog.metrics.avgRank).toBeCloseTo((1 + 2 + 2) / 3, 2);
    expect(blog.metrics.timeline).toEqual([2, 1, 0]);
    expect(blog.metrics.persistence).toBeCloseTo(2 / 3);
    expect(blog.metrics.firstSeen).toBe(dates[0]);
    expect(blog.metrics.lastSeen).toBe(dates[1]);
    expect(blog.evidence.map((e) => [e.queryId, e.asOf, e.rank])).toEqual([
      ['q01', dates[0], 1],
      ['q02', dates[0], 2],
      ['q02', dates[1], 2],
    ]);
    expect(blog.evidence[0].queryText).toBe('text of q01');
  });

  it('builds topPages and samples from every hit', () => {
    const blog = get('blog.example');
    expect(blog.topPages[0]).toEqual({ url: 'https://blog.example/a', title: 'title https://blog.example/a', appearances: 3 });
    expect(blog.topPages[1].appearances).toBe(1);
    expect(blog.samples.map((s) => s.url)).toEqual(['https://blog.example/a', 'https://blog.example/b']);
  });

  it('computes gap coverage against searches with no owned domain', () => {
    // blog: q01@d0 had acme (not gap), q02@d0 gap, q02@d1 gap
    expect(get('blog.example').gapAppearances).toBe(2);
    expect(get('blog.example').gapCoverage).toBeCloseTo(2 / 3);
    expect(get('acme.io').gapCoverage).toBe(0);
    expect(get('news.example').gapCoverage).toBe(0.5);
  });

  it('sorts by appearances descending', () => {
    expect(aggregates[0].domain).toBe('blog.example');
  });

  it('handles a simulation with no runs', () => {
    const r = aggregate(makeSim([{ id: 'q01' }], dates, []));
    expect(r.aggregates).toEqual([]);
    expect(r.totals.searches).toBe(0);
  });
});
