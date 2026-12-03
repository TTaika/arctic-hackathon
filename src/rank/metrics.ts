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

/** A source absent from this many of the latest simulated dates is no longer read by agents. */
export const GONE_DATES = 3;

/**
 * True when the source appeared earlier but not on any of the last GONE_DATES dates. Needs more
 * dates than that: with GONE_DATES or fewer, every source was seen within the window.
 */
export function isGone(timeline: number[]): boolean {
  const n = timeline.length;
  if (n <= GONE_DATES) return false;
  return timeline.some((c) => c > 0) && timeline.slice(n - GONE_DATES).every((c) => c === 0);
}

/** Half-life of a date's weight in recency-weighted persistence, in days (about 6 months). */
export const RECENCY_HALF_LIFE_DAYS = 182;

/**
 * Weight of each simulated date, newest = 1, halving every RECENCY_HALF_LIFE_DAYS. Dates that do
 * not parse are treated as one month apart.
 */
export function recencyWeights(dates: string[]): number[] {
  const n = dates.length;
  const t = dates.map((d) => Date.parse(d));
  const ok = t.every((x) => Number.isFinite(x));
  return dates.map((_, i) => {
    const ageDays = ok ? (t[n - 1]! - t[i]!) / 86_400_000 : (n - 1 - i) * (365 / 12);
    return Math.pow(0.5, Math.max(0, ageDays) / RECENCY_HALF_LIFE_DAYS);
  });
}

/** Share of the recency-weighted dates on which the timeline shows the source, 0..1. */
export function recentPersistence(timeline: number[], weights: number[]): number {
  if (weights.length !== timeline.length || weights.length === 0) {
    return timeline.length ? timeline.filter((c) => c > 0).length / timeline.length : 0;
  }
  const total = sum(weights);
  return total > 0 ? sum(timeline.map((c, i) => (c > 0 ? weights[i]! : 0))) / total : 0;
}

/** Independent sources considered for the turnover note: the most-seen ones. */
export const TURNOVER_TOP = 15;

/**
 * One plain sentence when many of the most-seen independent sources stop appearing at the same date
 * boundary, with the numbers and dates; undefined when nothing like that happened. `sources` are
 * the independent aggregates (timelines aligned to `dates`).
 */
export function turnoverNote(dates: string[], sources: { metrics: { appearances: number; timeline: number[] } }[]): string | undefined {
  const n = dates.length;
  if (n < 2 || sources.length === 0) return undefined;
  const first = (tl: number[]) => tl.findIndex((c) => c > 0);
  const last = (tl: number[]) => tl.length - 1 - [...tl].reverse().findIndex((c) => c > 0);
  const top = [...sources].sort((a, b) => b.metrics.appearances - a.metrics.appearances).slice(0, TURNOVER_TOP);
  let best: { b: number; stopped: number; arrived: number } | undefined;
  for (let b = 1; b < n; b++) {
    const stopped = top.filter((s) => s.metrics.timeline.some((c) => c > 0) && last(s.metrics.timeline) === b - 1).length;
    if (stopped === 0) continue;
    // New arrivals: first seen at this date and among the most-seen sources from then on.
    const after = [...sources]
      .map((s) => ({ s, count: sum(s.metrics.timeline.slice(b)) }))
      .filter((x) => x.count > 0)
      .sort((x, y) => y.count - x.count)
      .slice(0, TURNOVER_TOP);
    const arrived = after.filter((x) => first(x.s.metrics.timeline) === b).length;
    if (!best || stopped > best.stopped || (stopped === best.stopped && arrived > best.arrived)) best = { b, stopped, arrived };
  }
  if (!best || best.stopped < 3 || best.stopped < top.length / 4) return undefined;
  const between = `Between ${dateWords(dates[best.b - 1]!, dates[best.b]!)}`;
  const took = best.arrived
    ? ` and ${best.arrived} new ${best.arrived === 1 ? 'one' : 'ones'} took their place`
    : '';
  return (
    `${between}, ${best.stopped} of the ${top.length} most-seen independent sources stopped appearing${took}. ` +
    'One search date is a weak basis: the picture agents see can turn over within a month.'
  );
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** "April 2026", or the date itself when it does not parse as YYYY-MM. */
export function monthYear(date: string): string {
  const m = /^(\d{4})-(\d{2})/.exec(date);
  const mi = m ? Number(m[2]) - 1 : -1;
  return m && mi >= 0 && mi < 12 ? `${MONTHS[mi]} ${m[1]}` : date;
}

/** "April and May 2026", "December 2025 and January 2026", or the two dates as they are. */
function dateWords(a: string, b: string): string {
  const ma = monthYear(a);
  const mb = monthYear(b);
  if (ma === a || mb === b || ma === mb) return `${a} and ${b}`;
  const [monA, yA] = ma.split(' ');
  const [, yB] = mb.split(' ');
  return yA === yB ? `${monA} and ${mb}` : `${ma} and ${mb}`;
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
 * Before all of these: a source that is gone (see isGone) is fading.
 */
export function trendOf(timeline: number[]): Trend {
  const n = timeline.length;
  const active = timeline.map((c, i) => (c > 0 ? i : -1)).filter((i) => i >= 0);
  if (isGone(timeline)) return 'fading';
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
    dateList: [...sim.dates],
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
