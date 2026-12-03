import { describe, expect, it } from 'vitest';
import type { AffiliateSales, SourceMetrics } from '../../shared/types.ts';
import type { ScoreInput } from './internal.ts';
import {
  DEFAULT_WEIGHTS,
  evidenceConfidence,
  NO_RECOMMEND_REASON,
  OFFER_FLOOR,
  salesByDomain,
  salesValue,
  scoreSource,
  STRONG_SCORE,
  TIERS,
  weightsFor,
} from './score.ts';

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

function metrics(over: Partial<SourceMetrics> = {}): SourceMetrics {
  return {
    appearances: 20,
    reach: 14 / 24,
    queriesHit: 14,
    avgRank: 2.4,
    bestRank: 1,
    position: 0.85,
    persistence: 7 / 8,
    trend: 'steady',
    timeline: [3, 2, 3, 0, 3, 3, 3, 3],
    firstSeen: '2026-05-01',
    lastSeen: '2026-12-01',
    relevance: 0.9,
    mentionsCustomer: false,
    mentionsCompetitors: ['Rival'],
    partnerFit: 0.8,
    partnerSignals: {
      hasIdentifiableOwner: true,
      ownerName: 'Jane Doe',
      recommendsProducts: true,
      usesAffiliateLinks: true,
      disclosesAffiliation: true,
      note: 'Review blog with disclosed affiliate links.',
    },
    ...over,
  };
}

function input(over: Partial<ScoreInput> = {}, m: Partial<SourceMetrics> = {}): ScoreInput {
  return {
    domain: 'janereviews.com',
    kind: 'blog',
    metrics: metrics(m),
    gapCoverage: 0.5,
    gapAppearances: 10,
    totals: { searches: 192, queries: 24, dates: 8, gapSearches: 120 },
    inspected: true,
    ...over,
  };
}

function aff(over: Partial<AffiliateSales> = {}): AffiliateSales {
  return {
    affiliateId: 'a1',
    email: 'inbox+jane@example.com',
    name: 'Jane',
    domain: 'janereviews.com',
    status: 'active',
    referralCode: 'JANE',
    referralLink: 'https://example.com/?ref=JANE',
    clicks: 40,
    conversions: 3,
    earningsCents: 4500,
    currency: 'EUR',
    commissions: [],
    testData: true,
    ...over,
  };
}

describe('weights', () => {
  it('default weights sum to 1 and include gapCoverage', () => {
    expect(sum(Object.values(DEFAULT_WEIGHTS))).toBeCloseTo(1, 10);
    expect(DEFAULT_WEIGHTS.gapCoverage).toBeGreaterThan(0);
  });

  it('weightsFor(false) equals the defaults', () => {
    expect(weightsFor(false)).toEqual({ ...DEFAULT_WEIGHTS });
  });

  it('weightsFor(true) adds sales and renormalizes, keeping proportions', () => {
    const w = weightsFor(true);
    expect(w.sales).toBeGreaterThan(0);
    expect(sum(Object.values(w))).toBeCloseTo(1, 10);
    expect(w.reach / w.position).toBeCloseTo(DEFAULT_WEIGHTS.reach / DEFAULT_WEIGHTS.position, 10);
    expect(w.reach).toBeLessThan(DEFAULT_WEIGHTS.reach);
  });
});

describe('sales', () => {
  it('salesByDomain sums affiliates per normalized domain and carries testData', () => {
    const map = salesByDomain([
      aff(),
      aff({ affiliateId: 'a2', domain: 'www.JaneReviews.com', conversions: 1, earningsCents: 1500, clicks: 5, testData: false }),
      aff({ affiliateId: 'a3', domain: undefined }),
    ]);
    expect(map.size).toBe(1);
    const ev = map.get('janereviews.com')!;
    expect(ev).toEqual({ clicks: 45, conversions: 4, earningsCents: 6000, currency: 'EUR', testData: true });
  });

  it('salesValue: best earner is 1, conversions beat clicks, nothing is 0', () => {
    const base = { currency: 'EUR', testData: true };
    expect(salesValue({ ...base, clicks: 10, conversions: 3, earningsCents: 4500 }, 4500)).toBe(1);
    const half = salesValue({ ...base, clicks: 10, conversions: 1, earningsCents: 2250 }, 4500);
    expect(half).toBeGreaterThan(0.3);
    expect(half).toBeLessThan(1);
    const clicksOnly = salesValue({ ...base, clicks: 50, conversions: 0, earningsCents: 0 }, 4500);
    expect(clicksOnly).toBeLessThanOrEqual(0.2);
    expect(clicksOnly).toBeLessThan(half);
    expect(salesValue({ ...base, clicks: 0, conversions: 0, earningsCents: 0 }, 4500)).toBe(0);
  });
});

describe('scoreSource', () => {
  it('points add up to the score and each factor is weight * value * 100', () => {
    const out = scoreSource(input(), weightsFor(false));
    expect(out.breakdown.map((f) => f.factor).sort()).toEqual(Object.keys(DEFAULT_WEIGHTS).sort());
    for (const f of out.breakdown) {
      expect(f.points).toBeCloseTo(f.weight * f.value * 100, 1);
      expect(f.value).toBeGreaterThanOrEqual(0);
      expect(f.value).toBeLessThanOrEqual(1);
      expect(f.explanation).toMatch(/\.$/);
    }
    expect(Math.abs(sum(out.breakdown.map((f) => f.points)) - out.score)).toBeLessThanOrEqual(0.55);
    expect(Number.isInteger(out.score)).toBe(true);
  });

  it('explanations carry the numbers', () => {
    const out = scoreSource(input(), weightsFor(false));
    const by = Object.fromEntries(out.breakdown.map((f) => [f.factor, f.explanation]));
    expect(by.reach).toBe('Appeared in 14 of 24 queries (58 %).');
    expect(by.persistence).toBe('Seen on 7 of 8 dates, steady; recent dates count more.');
    expect(by.gapCoverage).toContain('Filled 10 of the 120 searches where the customer did not appear (8 %)');
    expect(by.gapCoverage).toContain('10 of its 20 appearances');
  });

  it('gapCoverage measures the blind spot filled, not just the share of its own appearances', () => {
    const w = weightsFor(false);
    const gap = (over: Partial<ScoreInput>, m: Partial<SourceMetrics> = {}) =>
      scoreSource(input(over, m), w).breakdown.find((f) => f.factor === 'gapCoverage')!.value;
    // One sighting, all of it in a gap: share 100 %, but it fills 1 of 120 gap searches.
    const oneOff = gap({ gapCoverage: 1, gapAppearances: 1 }, { appearances: 1 });
    const broad = gap({ gapCoverage: 0.6, gapAppearances: 60 }, { appearances: 100 });
    expect(oneOff).toBeLessThan(0.3);
    expect(broad).toBeGreaterThan(oneOff);
    expect(gap({ totals: { searches: 192, queries: 24, dates: 8, gapSearches: 0 } })).toBe(0);
  });

  it('discounts position, relevance, partner fit and gap coverage for a one-off and says so', () => {
    const oneOff = scoreSource(
      input({}, { appearances: 1, position: 1, avgRank: 1, bestRank: 1, timeline: [0, 0, 0, 0, 0, 0, 0, 1], trend: 'one-off' }),
      weightsFor(false),
    );
    const conf = evidenceConfidence(1, 1, 8);
    expect(conf).toBeCloseTo(Math.sqrt(1 / 8), 6);
    const by = Object.fromEntries(oneOff.breakdown.map((f) => [f.factor, f]));
    expect(by.position.value).toBeCloseTo(conf, 3);
    expect(by.position.explanation).toContain('seen only once, so this counts for 35 %');
    expect(by.relevance.value).toBeCloseTo(1 * conf, 3);
    expect(by.partnerFit.value).toBeCloseTo(0.8 * conf, 3);
    expect(by.gapCoverage.explanation).toContain('seen only once');
    expect(oneOff.reasons.at(-1)).toBe('It was seen only once, so its rank and fit count for little.');
    // Reach and persistence measure the evidence itself and are not discounted again.
    expect(by.reach.explanation).not.toContain('counts for');
  });

  it('does not discount a source seen on every date', () => {
    const full = scoreSource(input({}, { timeline: [3, 2, 3, 1, 3, 3, 3, 2] }), weightsFor(false));
    const pos = full.breakdown.find((f) => f.factor === 'position')!;
    expect(pos.value).toBe(0.85);
    expect(pos.explanation).toBe('Average rank 2.4 when it appeared, best rank 1.');
    expect(full.reasons.join(' ')).not.toContain('count for little');
  });

  it('a steady 4-query source outranks a one-off rank-1 source', () => {
    const w = weightsFor(false);
    const totals = { searches: 128, queries: 16, dates: 8, gapSearches: 35 };
    const shared = { relevance: 0.85, mentionsCustomer: true, mentionsCompetitors: ['Umami'], partnerFit: 0.5 };
    const steady = scoreSource(
      input({ totals, gapCoverage: 12 / 18, gapAppearances: 12 }, {
        ...shared, appearances: 18, reach: 4 / 16, queriesHit: 4, avgRank: 3.8, bestRank: 1, position: 0.72,
        persistence: 7 / 8, trend: 'steady', timeline: [0, 3, 3, 2, 3, 2, 3, 2],
      }),
      w,
    );
    const oneOff = scoreSource(
      input({ totals, gapCoverage: 1, gapAppearances: 1 }, {
        ...shared, appearances: 1, reach: 1 / 16, queriesHit: 1, avgRank: 1, bestRank: 1, position: 1,
        persistence: 1 / 8, trend: 'one-off', timeline: [0, 0, 0, 0, 0, 0, 0, 1], firstSeen: '2026-12-01', lastSeen: '2026-12-01',
      }),
      w,
    );
    expect(steady.score).toBeGreaterThan(oneOff.score + 15);
    expect(oneOff.offer).toBeUndefined();
  });

  it('uninspected sources get an assumed partner fit', () => {
    const out = scoreSource(input({ inspected: false }, { timeline: [3, 2, 3, 1, 3, 3, 3, 2] }), weightsFor(false));
    const pf = out.breakdown.find((f) => f.factor === 'partnerFit')!;
    expect(pf.value).toBe(0.3);
    expect(pf.explanation).toBe('Not inspected: partner fit assumed 0.3.');
  });

  it('persistence rewards steady over fading and one-off', () => {
    const w = weightsFor(false);
    const val = (trend: SourceMetrics['trend']) =>
      scoreSource(input({}, { trend }), w).breakdown.find((f) => f.factor === 'persistence')!.value;
    expect(val('steady')).toBeGreaterThan(val('fading'));
    expect(val('rising')).toBeGreaterThan(val('one-off'));
    expect(val('fading')).toBeGreaterThan(val('one-off'));
  });

  it('includes a sales factor and sentence when sales are given', () => {
    const ev = salesByDomain([aff()]).get('janereviews.com')!;
    const out = scoreSource(input(), weightsFor(true), { evidence: ev, value: 1 });
    const sf = out.breakdown.find((f) => f.factor === 'sales')!;
    expect(sf.value).toBe(1);
    expect(sf.explanation).toContain('test data');
    expect(Math.abs(sum(out.breakdown.map((f) => f.points)) - out.score)).toBeLessThanOrEqual(0.55);
    expect(out.reasons.some((r) => r.includes('3 sales') && r.includes('test data'))).toBe(true);
  });

  it('demo sales (v7) say "test data, not a real sale" and never CREEM, in breakdown, reasons and offer', () => {
    const ev = salesByDomain([aff({ source: 'demo' }), aff({ source: 'creem' })]).get('janereviews.com')!;
    expect(ev.source).toBe('demo');
    const out = scoreSource(input(), weightsFor(true), { evidence: ev, value: 1 });
    const texts = [out.breakdown.find((f) => f.factor === 'sales')!.explanation, ...out.reasons, out.offer?.reasoning ?? ''];
    const salesTexts = texts.filter((t) => /sales?\b/.test(t) && /\d sales/.test(t));
    expect(salesTexts.length).toBeGreaterThanOrEqual(2);
    for (const t of salesTexts) expect(t).toContain('(test data, not a real sale)');
    expect(texts.join(' ')).not.toMatch(/CREEM/);
    // CREEM test sales keep their label.
    const creem = scoreSource(input(), weightsFor(true), { evidence: salesByDomain([aff({ source: 'creem' })]).get('janereviews.com')!, value: 1 });
    expect(creem.breakdown.find((f) => f.factor === 'sales')!.explanation).toContain('(CREEM test data)');
  });

  it('a sales weight without sales evidence scores sales at 0', () => {
    const out = scoreSource(input(), weightsFor(true));
    const sf = out.breakdown.find((f) => f.factor === 'sales')!;
    expect(sf.value).toBe(0);
    expect(sf.points).toBe(0);
  });

  it('gives 2 to 4 reasons and names a real search when evidence is passed', () => {
    const out = scoreSource(
      {
        ...input(),
        evidence: [
          { queryId: 'q03', queryText: 'best cookie-free analytics', asOf: '2026-11-01', rank: 1, url: 'https://janereviews.com/a', title: 'A' },
          { queryId: 'q04', queryText: 'gdpr analytics', asOf: '2026-10-01', rank: 4, url: 'https://janereviews.com/b', title: 'B' },
        ],
      },
      weightsFor(false),
    );
    expect(out.reasons.length).toBeGreaterThanOrEqual(2);
    expect(out.reasons.length).toBeLessThanOrEqual(4);
    expect(out.reasons.join(' ')).toContain('"best cookie-free analytics" (rank 1 on 2026-11-01)');
  });

  it('gives at least two reasons even for a weak source', () => {
    const out = scoreSource(
      input({ gapCoverage: 0, gapAppearances: 0, inspected: false }, {
        appearances: 1, reach: 1 / 24, queriesHit: 1, avgRank: 9, bestRank: 9, position: 0.1,
        persistence: 1 / 8, trend: 'one-off', timeline: [0, 0, 0, 0, 0, 0, 0, 1], firstSeen: '2026-12-01',
        lastSeen: '2026-12-01', relevance: 0.1, mentionsCompetitors: [], partnerSignals: undefined,
      }),
      weightsFor(false),
    );
    expect(out.reasons.length).toBeGreaterThanOrEqual(2);
    expect(out.offer).toBeUndefined();
  });
});

describe('offers', () => {
  const strong = input({}, { reach: 1, queriesHit: 24, position: 1, persistence: 1, timeline: [3, 3, 3, 3, 3, 3, 3, 3], relevance: 1, partnerFit: 1 });
  const strongInput = { ...strong, gapCoverage: 1, gapAppearances: 20 };

  it('gold for a strong blog, with reasoning and open disclosure', () => {
    const out = scoreSource(strongInput, weightsFor(false));
    expect(out.score).toBeGreaterThanOrEqual(70);
    expect(out.offer?.tier).toBe('gold');
    expect(out.offer?.commissionPct).toBe(30);
    expect(out.offer?.reasoning).toContain('The offer requires the partner to disclose the commission to its readers.');
    expect(out.offer?.reasoning).not.toMatch(/hide|hidden|conceal|secret/i);
  });

  it('tiers follow the score', () => {
    const w = weightsFor(false);
    const tiers = [0.9, 0.4, 0.3, 0.1].map((v) => {
      const out = scoreSource(
        input({ gapCoverage: v, gapAppearances: 10 }, {
          reach: v, position: v, persistence: v, timeline: [1, 1, 1, 1, 1, 1, 1, 1], relevance: v,
          partnerFit: v, mentionsCompetitors: [], mentionsCustomer: false,
        }),
        w,
      );
      return { score: out.score, tier: out.offer?.tier };
    });
    expect(tiers.map((t) => t.tier)).toEqual(['gold', 'silver', 'bronze', undefined]);
  });

  it('gold needs steady presence; a gold-level score seen on half the dates is silver', () => {
    const w = weightsFor(false);
    const half = scoreSource({ ...strongInput, metrics: { ...strongInput.metrics, timeline: [3, 0, 3, 0, 3, 0, 3, 0, 3] } }, w);
    expect(half.score).toBeGreaterThanOrEqual(TIERS[0].minScore);
    expect(half.offer?.tier).toBe('silver');
    expect(half.offer?.reasoning).toContain('Its score alone would mean gold, but it was seen on only 5 of 9 dates.');
  });

  it('steady means steady lately: steady in the first year and thin in the last 12 dates is not gold', () => {
    const w = weightsFor(false);
    const timeline = [3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 0, 0, 3, 0, 0, 3, 0, 0, 3, 0, 3];
    const out = scoreSource({ ...strongInput, metrics: { ...strongInput.metrics, timeline } }, w);
    expect(out.score).toBeGreaterThanOrEqual(TIERS[0].minScore);
    expect(out.offer?.tier).toBe('silver');
    expect(out.offer?.reasoning).toContain('it was seen on only 5 of the last 12 dates');
    const pers = out.breakdown.find((f) => f.factor === 'persistence')!;
    expect(pers.explanation).toBe('Seen on 5 of the last 12 dates and 17 of 24 overall, steady; recent dates count more.');
  });

  it('recent presence counts more than old presence', () => {
    const w = weightsFor(false);
    const totals = { ...strongInput.totals, dates: 24, dateList: Array.from({ length: 24 }, (_, i) => `${2025 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}-01`) };
    const pers = (timeline: number[]) =>
      scoreSource({ ...strongInput, totals, metrics: { ...strongInput.metrics, persistence: 0.5, trend: 'steady', timeline } }, w)
        .breakdown.find((f) => f.factor === 'persistence')!.value;
    const old = [...Array(12).fill(1), ...Array(12).fill(0)];
    const late = [...Array(12).fill(0), ...Array(12).fill(1)];
    expect(pers(late)).toBeGreaterThan(pers(old));
  });

  it('a source gone from the last 3 dates gets no offer, says when it was last seen, and keeps its score', () => {
    const w = weightsFor(false);
    const dateList = Array.from({ length: 24 }, (_, i) => `${2025 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}-01`);
    const timeline = [...Array(16).fill(2), ...Array(8).fill(0)];
    const out = scoreSource(
      {
        ...strongInput,
        totals: { ...strongInput.totals, dates: 24, dateList },
        metrics: { ...strongInput.metrics, timeline, trend: 'fading', firstSeen: '2025-01-01', lastSeen: '2026-04-01' },
      },
      w,
    );
    expect(out.score).toBeGreaterThanOrEqual(OFFER_FLOOR);
    expect(out.offer).toBeUndefined();
    expect(out.reasons[0]).toBe(
      'Last seen in April 2026; agents have not read it in the 8 months since, so it gets no offer and is listed below sources agents read now.',
    );
    expect(out.reasons.length).toBeLessThanOrEqual(4);
    // Seen on the second-to-last date: not gone, the offer stands.
    const back = [...timeline.slice(0, 22), 1, 0];
    expect(scoreSource({ ...strongInput, metrics: { ...strongInput.metrics, timeline: back } }, w).offer).toBeDefined();
  });

  it('a source seen on a single date gets bronze at most, even with a high score', () => {
    const w = weightsFor(false);
    const oneDate = scoreSource(
      { ...strongInput, metrics: { ...strongInput.metrics, appearances: 24, timeline: [0, 0, 0, 0, 0, 0, 0, 24] } },
      w,
    );
    expect(oneDate.score).toBeGreaterThanOrEqual(TIERS[1].minScore);
    expect(oneDate.offer?.tier).toBe('bronze');
  });

  it('vendor, docs and directory get an offer only when strong', () => {
    const w = weightsFor(false);
    const mid = input({ kind: 'directory', gapCoverage: 0.55 }, {
      reach: 0.55, position: 0.55, persistence: 0.55, relevance: 0.55, partnerFit: 0.55, mentionsCompetitors: [],
    });
    const midOut = scoreSource(mid, w);
    expect(midOut.score).toBeGreaterThanOrEqual(35);
    expect(midOut.offer).toBeUndefined();
    expect(scoreSource({ ...mid, kind: 'blog' }, w).offer).toBeDefined();
    expect(scoreSource({ ...strongInput, kind: 'directory' }, w).offer?.tier).toBe('gold');
    // Saying why there is no offer, with the score and the bar.
    expect(midOut.reasons).toContain(
      `No offer: a directory rarely runs affiliate deals, so a score of ${midOut.score} is not enough; it would need ${STRONG_SCORE}.`,
    );
    expect(midOut.reasons.length).toBeLessThanOrEqual(4);
  });

  it('an independent vendor is a company blog: silver at most, and the offer says why', () => {
    const out = scoreSource({ ...strongInput, kind: 'vendor' }, weightsFor(false));
    expect(out.score).toBeGreaterThanOrEqual(TIERS[0].minScore);
    expect(out.offer?.tier).toBe('silver');
    expect(out.offer?.reasoning).toContain('Its score alone would mean gold, but it is a company blog, not a publisher, so silver at most.');
  });

  it('no offer for a source whose pages were read and that does not recommend products', () => {
    const w = weightsFor(false);
    const signals = { ...strongInput.metrics.partnerSignals!, recommendsProducts: false };
    const out = scoreSource({ ...strongInput, metrics: { ...strongInput.metrics, partnerSignals: signals } }, w);
    expect(out.score).toBeGreaterThanOrEqual(OFFER_FLOOR);
    expect(out.offer).toBeUndefined();
    expect(out.reasons).toContain(NO_RECOMMEND_REASON);
    expect(out.reasons.length).toBeLessThanOrEqual(4);
    // Not read: no judgement, the offer stands.
    expect(scoreSource({ ...strongInput, inspected: false, metrics: { ...strongInput.metrics, partnerSignals: signals } }, w).offer).toBeDefined();
  });

  it('says nothing about a missing offer when the score is below the floor for every kind', () => {
    const weak = scoreSource(input({ kind: 'docs', gapCoverage: 0 }, { reach: 0.05, position: 0.1, persistence: 0.1, relevance: 0.1, partnerFit: 0.1, mentionsCompetitors: [] }), weightsFor(false));
    expect(weak.score).toBeLessThan(OFFER_FLOOR);
    expect(weak.reasons.some((r) => r.startsWith('No offer'))).toBe(false);
  });

  it('whenever a higher score gets a lower tier or no offer, a sentence says why', () => {
    const w = weightsFor(false);
    const kinds = ['blog', 'review-site', 'directory', 'docs', 'vendor'] as const;
    const timelines = [
      [3, 3, 3, 3, 3, 3, 3, 3],
      [3, 3, 3, 3, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 9],
      [1, 0, 1, 0, 1, 0, 1, 0],
    ];
    const outs = [];
    for (const kind of kinds)
      for (const timeline of timelines)
        for (const v of [0.2, 0.35, 0.5, 0.65, 0.8, 1]) {
          const datesSeen = timeline.filter((n) => n > 0).length;
          const out = scoreSource(
            input({ kind, gapCoverage: v, gapAppearances: 10 }, {
              appearances: sum(timeline), reach: v, position: v, persistence: datesSeen / timeline.length,
              timeline, relevance: v, partnerFit: v, mentionsCompetitors: [], mentionsCustomer: false,
            }),
            w,
          );
          outs.push({ kind, out });
        }
    const rank = (t?: string) => (t === 'gold' ? 3 : t === 'silver' ? 2 : t === 'bronze' ? 1 : 0);
    let pairs = 0;
    for (const a of outs)
      for (const b of outs) {
        if (a.out.score <= b.out.score || rank(a.out.offer?.tier) >= rank(b.out.offer?.tier)) continue;
        pairs++;
        const said = [a.out.offer?.reasoning ?? '', ...a.out.reasons].join(' ');
        expect(said, `${a.kind} ${a.out.score} vs ${b.kind} ${b.out.score}`).toMatch(/Its score alone would mean|No offer:|gets no offer/);
      }
    expect(pairs).toBeGreaterThan(0);
  });
});
