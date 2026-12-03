import { describe, expect, it } from 'vitest';
import type { RankedSource, RankingResult, SearchRun, Simulation, SourceEvidence } from '../../shared/types.ts';
import { formatReport, topIndependent } from './report-md.ts';

function ev(queryId: string, asOf: string, rank: number, domain: string): SourceEvidence {
  return { queryId, queryText: `query ${queryId}`, asOf, rank, url: `https://${domain}/page`, title: 'Title' };
}

function source(domain: string, cls: RankedSource['class'], score: number, evidence: SourceEvidence[]): RankedSource {
  return {
    domain,
    class: cls,
    classReason: `${domain} reason.`,
    kind: 'blog',
    metrics: {
      appearances: evidence.length,
      reach: 0.5,
      queriesHit: 1,
      avgRank: 2.5,
      bestRank: 1,
      position: 0.8,
      persistence: 1,
      trend: 'steady',
      timeline: [1, 1],
      firstSeen: '2026-11-01',
      lastSeen: '2026-12-01',
      relevance: 0.9,
      mentionsCustomer: true,
      mentionsCompetitors: [],
      partnerFit: 0.7,
    },
    score,
    breakdown: [
      { factor: 'reach', weight: 0.3, value: 0.5, points: 15, explanation: 'Seen in 1 of 2 queries | honest.' },
    ],
    reasons: ['It ranks well.'],
    evidence,
    topPages: [],
  };
}

function fixture(): { sim: Simulation; ranking: RankingResult } {
  const dates = ['2026-11-01', '2026-12-01'];
  const hit = (domain: string, rank: number) => ({ rank, url: `https://${domain}/page`, domain, title: 'T', snippet: '' });
  const runs: SearchRun[] = [
    { queryId: 'q01', asOf: dates[0], method: 'live', hits: [hit('blog.example', 1), hit('plausible.io', 2)] },
    { queryId: 'q01', asOf: dates[1], method: 'live', hits: [hit('blog.example', 1)] },
    { queryId: 'q02', asOf: dates[0], method: 'live', hits: [], error: 'timeout' },
    { queryId: 'q02', asOf: dates[1], method: 'live', hits: [hit('other.example', 3)] },
  ];
  const sim: Simulation = {
    profile: {
      name: 'Plausible Analytics',
      domain: 'plausible.io',
      oneLiner: '',
      category: 'web analytics',
      audience: '',
      useCases: [],
      competitors: [],
      ownedDomains: ['plausible.io'],
    },
    queries: [
      { id: 'q01', text: 'query q01', intent: 'need', topic: 't', persona: 'p', detail: 'short', namesProduct: false },
      { id: 'q02', text: 'query q02', intent: 'brand', topic: 't', persona: 'p', detail: 'short', namesProduct: true },
    ],
    dates,
    runs,
    stats: { planned: 4, done: 3, failed: 1, empty: 0, byMethod: { live: 4 } },
    notes: ['Time Machine not enabled, used live.'],
  };
  const blog = source('blog.example', 'independent', 62, [ev('q01', dates[0], 1, 'blog.example'), ev('q01', dates[1], 1, 'blog.example')]);
  blog.offer = { tier: 'gold', commissionPct: 30, reasoning: 'Top reach.' };
  blog.metrics.partnerSignals = {
    hasIdentifiableOwner: true,
    ownerName: 'Jane Doe',
    contactEmail: 'jane@blog.example',
    recommendsProducts: true,
    usesAffiliateLinks: true,
    disclosesAffiliation: false,
    note: 'Found an about page.',
  };
  const ranking: RankingResult = {
    visibility: {
      ownedShare: 1 / 3,
      avgOwnedRank: 2,
      byDate: [],
      byIntent: [
        { intent: 'need', ownedShare: 0.5, searches: 2 },
        { intent: 'brand', ownedShare: 0, searches: 1 },
      ],
      byClass: { owned: 0.33, independent: 0.67, 'out-of-reach': 0 },
      topCompetitors: [],
      summary: 'Agents mostly read independent blogs.',
    },
    sources: [
      source('plausible.io', 'owned', 0, [ev('q01', dates[0], 2, 'plausible.io')]),
      source('low.example', 'independent', 10, [ev('q02', dates[1], 3, 'low.example')]),
      blog,
      source('google.com', 'out-of-reach', 99, []),
    ],
    ownedAdvice: [{ url: '', issue: 'No brand page ranks.', advice: 'Write one.', evidence: ['query q02 on 2026-12-01'] }],
    weights: { reach: 0.3, position: 0.7 },
    notes: ['Partner inspection skipped for 1 source.'],
  };
  return { sim, ranking };
}

describe('topIndependent', () => {
  it('keeps only independent sources, highest score first', () => {
    const { ranking } = fixture();
    expect(topIndependent(ranking).map((s) => s.domain)).toEqual(['blog.example', 'low.example']);
    expect(topIndependent(ranking, 1)).toHaveLength(1);
  });
});

describe('formatReport', () => {
  const { sim, ranking } = fixture();
  const md = formatReport(sim, ranking);

  it('states the simulation facts and notes', () => {
    expect(md).toContain('- Queries: 2 (intents: need, brand)');
    expect(md).toContain('- Dates: 2 (2026-11-01 to 2026-12-01)');
    expect(md).toContain('- Searches: 4 planned, 3 done, 1 failed, 0 empty');
    expect(md).toContain('- Method: live 4');
    expect(md).toContain('  - Time Machine not enabled, used live.');
  });

  it('includes the visibility summary and byIntent table', () => {
    expect(md).toContain('Agents mostly read independent blogs.');
    expect(md).toContain('| need | 2 | 50% |');
    expect(md).toContain('| brand | 1 | 0% |');
  });

  it('lists independent sources in score order and leaves out owned and out-of-reach', () => {
    expect(md).toContain('## Top 2 independent sources');
    expect(md.indexOf('### 1. blog.example (score 62)')).toBeGreaterThan(0);
    expect(md.indexOf('### 2. low.example (score 10)')).toBeGreaterThan(md.indexOf('### 1. blog.example'));
    expect(md).not.toContain('google.com (score');
    expect(md).not.toContain('plausible.io (score');
  });

  it('computes gap coverage from searches without an owned hit', () => {
    // blog.example: q01@11-01 has plausible.io, q01@12-01 does not -> 1 of 2.
    expect(md).toContain('gap coverage 50% (1 searches without an owned page)');
    // low.example: q02@12-01 has no owned hit -> 1 of 1.
    expect(md).toContain('gap coverage 100% (1 searches without an owned page)');
  });

  it('escapes pipes in table cells', () => {
    expect(md).toContain('| reach | 0.30 | 0.50 | 15 | Seen in 1 of 2 queries \\| honest. |');
  });

  it('shows offer, partner signals and evidence', () => {
    expect(md).toContain('**Offer:** gold, 30%. Top reach.');
    expect(md).toContain('- Owner: Jane Doe');
    expect(md).toContain('- Contact: jane@blog.example');
    expect(md).toContain('- Not inspected.');
    expect(md).toContain('- "query q01" on 2026-11-01: rank 1, https://blog.example/page');
  });

  it('ends with owned advice and ranking notes', () => {
    expect(md).toContain('- **Missing page**: No brand page ranks. Write one.');
    expect(md).toContain('## Ranking notes\n\n- Partner inspection skipped for 1 source.');
  });
});
