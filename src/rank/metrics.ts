// Pure aggregation of a Simulation into per-domain metrics. No network, no LLM.
import { ownsDomain } from './classify.ts';
import { citationsBySource, decisionsOf } from './decisions.ts';
import type { ProductProfile, SearchHit, SearchRun, SourceEvidence, Trend } from '../../shared/types.ts';
import type { Aggregate, AggregateFn, BaseMetrics, SimTotals } from './internal.ts';

/**
 * True when `domain` belongs to the customer (its own domain or one of its owned domains).
 * Uses ownsDomain, not shared sameSite(): platform publishers ("github.com/acme") match exactly.
 */
export function isOwnedDomain(profile: ProductProfile, domain: string): boolean {
  return [profile.domain, ...(profile.ownedDomains ?? [])].some((o) => ownsDomain(domain, o));
}

/**
 * Position value of one rank, 0..1: rank 1 = 1.0, rank 2 = 0.9, ... rank 10 = 0.1,
 * rank 11 and below = 0. Agents read the top few results, so the scale is linear over the
 * first page and flat after it.
 */
export function positionOf(rank: number): number {
  return Math.min(1, Math.max(0, (11 - rank) / 10));
}

/**
 * Trend of a per-date appearance timeline (oldest first). Rules, applied in order:
 * 1. one-off: appears on at most one date.
 * 2. new: every appearance falls in the last third of the dates.
 * 3. Compare the first half with the second half (equal lengths; with an odd number of
 *    dates the middle one is left out). a = appearances in the first half, b = in the second.
 *    - rising: b >= 1.5 * a and b - a >= 2
 *    - fading: a >= 1.5 * b and a - b >= 2
 *    The absolute gap of 2 keeps one stray appearance from flipping the label.
 * 4. steady: anything else.
 */
export function trendOf(timeline: number[]): Trend {
  const n = timeline.length;
  const active = timeline.map((c, i) => (c > 0 ? i : -1)).filter((i) => i >= 0);
  if (active.length <= 1) return 'one-off';
  const lastThirdStart = n - Math.ceil(n / 3);
  if (active[0] >= lastThirdStart) return 'new';
  const h = Math.floor(n / 2);
  const a = sum(timeline.slice(0, h));
  const b = sum(timeline.slice(n - h));
  if (b >= 1.5 * a && b - a >= 2) return 'rising';
  if (a >= 1.5 * b && a - b >= 2) return 'fading';
  return 'steady';
}

interface Appearance {
  run: SearchRun;
  /** The best-ranked hit of this domain in the run. */
  best: SearchHit;
  gap: boolean;
}

export const aggregate: AggregateFn = (sim) => {
  const runs = sim.runs.filter((r) => !r.error);
  const queryText = new Map(sim.queries.map((q) => [q.id, q.text]));
  const dateIndex = new Map(sim.dates.map((d, i) => [d, i]));
  const ownedCache = new Map<string, boolean>();
  const owned = (d: string) => {
    let v = ownedCache.get(d);
    if (v === undefined) {
      v = isOwnedDomain(sim.profile, d);
      ownedCache.set(d, v);
    }
    return v;
  };

  const byDomain = new Map<string, { appearances: Appearance[]; hits: SearchHit[] }>();
  let gapSearches = 0;

  for (const run of runs) {
    const gap = !run.hits.some((h) => owned(h.domain));
    if (gap) gapSearches++;
    const bestInRun = new Map<string, SearchHit>();
    for (const hit of run.hits) {
      if (!hit.domain) continue;
      let entry = byDomain.get(hit.domain);
      if (!entry) {
        entry = { appearances: [], hits: [] };
        byDomain.set(hit.domain, entry);
      }
      entry.hits.push(hit);
      const prev = bestInRun.get(hit.domain);
      if (!prev || hit.rank < prev.rank) bestInRun.set(hit.domain, hit);
    }
    for (const [domain, best] of bestInRun) byDomain.get(domain)!.appearances.push({ run, best, gap });
  }

  const totals: SimTotals = {
    searches: runs.length,
    queries: sim.queries.length,
    dates: sim.dates.length,
    gapSearches,
  };
  // v4: simulated purchases. Without decisions nothing below adds a field.
  const decisionCount = decisionsOf(sim).length;
  const cited = citationsBySource(sim);
  if (decisionCount) totals.decisions = decisionCount;

  const aggregates: Aggregate[] = [];
  for (const [domain, { appearances, hits }] of byDomain) {
    appearances.sort((x, y) => cmp(x.run.asOf, y.run.asOf) || cmp(x.run.queryId, y.run.queryId));

    const evidence: SourceEvidence[] = appearances.map(({ run, best }) => ({
      queryId: run.queryId,
      queryText: queryText.get(run.queryId) ?? run.queryId,
      asOf: run.asOf,
      rank: best.rank,
      url: best.url,
      title: best.title,
    }));

    const pages = new Map<string, { url: string; title: string; appearances: number }>();
    const samples: Aggregate['samples'] = [];
    for (const hit of hits) {
      const p = pages.get(hit.url);
      if (p) p.appearances++;
      else pages.set(hit.url, { url: hit.url, title: hit.title, appearances: 1 });
      if (samples.length < 6 && !samples.some((s) => s.url === hit.url)) {
        samples.push({ url: hit.url, title: hit.title, snippet: hit.snippet });
      }
    }
    const topPages = [...pages.values()].sort((x, y) => y.appearances - x.appearances || cmp(x.url, y.url));

    const timeline = sim.dates.map(() => 0);
    for (const { run } of appearances) {
      const i = dateIndex.get(run.asOf);
      if (i !== undefined) timeline[i]++;
    }
    const ranks = appearances.map((a) => a.best.rank);
    const queriesHit = new Set(appearances.map((a) => a.run.queryId)).size;
    const datesHit = timeline.filter((c) => c > 0).length;
    const seen = appearances.map((a) => a.run.asOf).sort();

    const metrics: BaseMetrics = {
      appearances: appearances.length,
      reach: totals.queries ? queriesHit / totals.queries : 0,
      queriesHit,
      avgRank: round2(mean(ranks)),
      bestRank: Math.min(...ranks),
      position: round2(mean(ranks.map(positionOf))),
      persistence: totals.dates ? datesHit / totals.dates : 0,
      trend: trendOf(timeline),
      timeline,
      firstSeen: seen[0],
      lastSeen: seen[seen.length - 1],
    };
    const c = cited.get(domain);
    if (decisionCount) metrics.citedIn = c?.count ?? 0;

    const gapAppearances = appearances.filter((a) => a.gap).length;
    aggregates.push({
      domain,
      evidence,
      topPages,
      samples,
      metrics,
      gapCoverage: appearances.length ? gapAppearances / appearances.length : 0,
      gapAppearances,
      ...(decisionCount ? { citedBy: (c?.queryIds ?? []).map((id) => queryText.get(id) ?? id) } : {}),
    });
  }

  aggregates.sort((x, y) => y.metrics.appearances - x.metrics.appearances || cmp(x.domain, y.domain));
  return { aggregates, totals };
};

function sum(xs: number[]): number {
  return xs.reduce((s, x) => s + x, 0);
}
function mean(xs: number[]): number {
  return xs.length ? sum(xs) / xs.length : 0;
}
function round2(x: number): number {
  return Math.round(x * 100) / 100;
}
function cmp(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}
