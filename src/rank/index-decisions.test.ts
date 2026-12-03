// v4: rankSources with and without simulated purchases, offline. Same fakes as index.test.ts:
// real owned/competitor rules, every other source an independent blog, inspected fit 0.5.
import { describe, expect, it, vi } from 'vitest';
import type { Classification, PartnerResult } from './internal.ts';

vi.mock('./classify.ts', async (importOriginal) => {
  const real = await importOriginal<typeof import('./classify.ts')>();
  return {
    ...real,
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
    inspectPartners: vi.fn(async (_profile, candidates) => {
      const out = new Map<string, PartnerResult>();
      for (const c of candidates as { domain: string }[]) out.set(c.domain, { partnerFit: 0.5, inspected: true });
      return out;
    }),
  };
});

const { rankSources } = await import('./index.ts');
const { loadPlausibleFixture } = await import('./fixtures.ts');
const { withDecisions } = await import('./fixtures-decisions.ts');
const { INFLUENCE_BONUS } = await import('./score.ts');

describe('rankSources and simulated purchases (offline)', () => {
  it('is unchanged when decisions are absent or empty', async () => {
    const plain = JSON.stringify(await rankSources(loadPlausibleFixture()));
    const empty = JSON.stringify(await rankSources(withDecisions(loadPlausibleFixture(), [])));
    expect(empty).toBe(plain);
    for (const word of ['influence', 'citedIn', 'purchases', 'buying agent relied']) expect(plain).not.toContain(word);
  });

  it('adds influence, citedIn and purchases when decisions exist', async () => {
    const result = await rankSources(withDecisions(loadPlausibleFixture()));
    expect(result.weights.influence).toBeGreaterThan(0);
    // Influence is a bonus on top: the other weights still sum to 1.
    const { influence, ...base } = result.weights;
    expect(influence).toBeCloseTo(INFLUENCE_BONUS / 100, 6);
    expect(Object.values(base).reduce((a, b) => a + b, 0)).toBeCloseTo(1, 6);
    expect(result.notes.some((n) => n.startsWith(`Influence is a bonus of up to ${INFLUENCE_BONUS} points`))).toBe(true);

    const escape = result.sources.find((s) => s.domain === 'escapeanalytics.com')!;
    expect(escape.class).toBe('independent');
    expect(escape.metrics.citedIn).toBe(2);
    const f = escape.breakdown.find((b) => b.factor === 'influence')!;
    expect(f.explanation).toBe('The buying agent relied on it in 2 of 7 simulated purchases (29 %).');
    expect(f.value).toBeGreaterThan(0);

    for (const s of result.sources.filter((x) => x.class === 'independent')) {
      expect(s.metrics.citedIn).toBeGreaterThanOrEqual(0);
      expect(s.breakdown.reduce((a, b) => a + b.weight, 0)).toBeCloseTo(1 + INFLUENCE_BONUS / 100, 3);
    }
    expect(result.visibility.purchases?.total).toBe(6);
  });

  it('keeps the score and tier of every source the buying agent did not read', async () => {
    const before = await rankSources(loadPlausibleFixture());
    const after = await rankSources(withDecisions(loadPlausibleFixture()));
    const uncited = after.sources.filter((s) => s.class === 'independent' && s.metrics.citedIn === 0);
    expect(uncited.length).toBeGreaterThan(5);
    for (const s of uncited) {
      const b = before.sources.find((x) => x.domain === s.domain)!;
      expect(s.score).toBe(b.score);
      expect(s.offer?.tier).toBe(b.offer?.tier);
    }
  });

  it('ranks a cited source above where it stood without decisions', async () => {
    const before = await rankSources(loadPlausibleFixture());
    const after = await rankSources(withDecisions(loadPlausibleFixture()));
    const pos = (r: typeof before) => r.sources.findIndex((s) => s.domain === 'escapeanalytics.com');
    const score = (r: typeof before) => r.sources[pos(r)].score;
    expect(score(after)).toBeGreaterThan(score(before));
    expect(pos(after)).toBeLessThan(pos(before));
  });
});
