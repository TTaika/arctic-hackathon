// Pure visibility picture and rule-based advice for the customer's own pages. No network, no LLM.
import { sameSite } from '../../shared/domains.ts';
import type {
  OwnedAdvice,
  QueryIntent,
  SearchRun,
  SimQuery,
  Simulation,
  SourceClass,
  Visibility,
} from '../../shared/types.ts';
import type { OwnedAdviceFn, VisibilityFn } from './internal.ts';

const INTENTS: QueryIntent[] = ['need', 'use-case', 'category', 'comparison', 'alternative', 'budget', 'brand'];

/** Average rank at or above which an owned page counts as "ranks low". */
const LOW_RANK = 6;
/** A group (intent or topic) needs at least this many searches before we call it a gap. */
const MIN_GROUP_SEARCHES = 2;
const MAX_EVIDENCE = 5;
/** An intent or topic is a gap when owned pages appear in at most this share of its searches. */
const GAP_SHARE = 0.25;

const pct = (x: number) => `${Math.round(x * 100)}%`;

function okRuns(sim: Simulation): SearchRun[] {
  return sim.runs.filter((r) => !r.error);
}

/** Best (lowest) rank of an owned hit in the run, or null when none appeared. */
function bestOwnedRank(run: SearchRun, classOf: (d: string) => SourceClass): number | null {
  let best: number | null = null;
  for (const h of run.hits) if (classOf(h.domain) === 'owned' && (best === null || h.rank < best)) best = h.rank;
  return best;
}

function competitorOf(sim: Simulation, domain: string): string | undefined {
  return sim.profile.competitors.find((c) => c.domain && sameSite(domain, c.domain))?.domain;
}

/**
 * byClass is the share of all hits (every result slot) by class, so the three values sum to 1:
 * "of everything agents read, X% was owned, Y% independent, Z% out of reach".
 * topCompetitors are the profile's competitors, with the share of searches they appeared in.
 */
export const computeVisibility: VisibilityFn = (sim, classOf) => {
  const runs = okRuns(sim);
  const queryById = new Map(sim.queries.map((q) => [q.id, q]));
  const ownedRank = runs.map((r) => bestOwnedRank(r, classOf));
  const withOwned = ownedRank.filter((r): r is number => r !== null);

  const shareOf = (idx: number[]) => (idx.length ? idx.filter((i) => ownedRank[i] !== null).length / idx.length : 0);
  const indexes = (pred: (r: SearchRun) => boolean) => runs.map((r, i) => (pred(r) ? i : -1)).filter((i) => i >= 0);

  const byDate = sim.dates.map((asOf) => ({ asOf, ownedShare: shareOf(indexes((r) => r.asOf === asOf)) }));

  const byIntent: Visibility['byIntent'] = [];
  for (const intent of INTENTS) {
    const idx = indexes((r) => queryById.get(r.queryId)?.intent === intent);
    if (idx.length) byIntent.push({ intent, ownedShare: shareOf(idx), searches: idx.length });
  }

  const classHits: Record<SourceClass, number> = { owned: 0, independent: 0, 'out-of-reach': 0 };
  let hitCount = 0;
  const competitorSearches = new Map<string, number>();
  for (const run of runs) {
    const seen = new Set<string>();
    for (const h of run.hits) {
      classHits[classOf(h.domain)]++;
      hitCount++;
      const c = competitorOf(sim, h.domain);
      if (c) seen.add(c);
    }
    for (const c of seen) competitorSearches.set(c, (competitorSearches.get(c) ?? 0) + 1);
  }
  const byClass: Record<SourceClass, number> = {
    owned: hitCount ? classHits.owned / hitCount : 0,
    independent: hitCount ? classHits.independent / hitCount : 0,
    'out-of-reach': hitCount ? classHits['out-of-reach'] / hitCount : 0,
  };
  const topCompetitors = [...competitorSearches]
    .map(([domain, n]) => ({ domain, share: n / runs.length }))
    .sort((a, b) => b.share - a.share || a.domain.localeCompare(b.domain))
    .slice(0, 5);

  const ownedShare = runs.length ? withOwned.length / runs.length : 0;
  const avgOwnedRank = withOwned.length ? Math.round((withOwned.reduce((s, r) => s + r, 0) / withOwned.length) * 10) / 10 : null;

  return {
    ownedShare,
    avgOwnedRank,
    byDate,
    byIntent,
    byClass,
    topCompetitors,
    summary: summarize(sim, runs.length, withOwned.length, avgOwnedRank, byIntent, byClass, topCompetitors),
  };
};

function summarize(
  sim: Simulation,
  searches: number,
  ownedSearches: number,
  avgOwnedRank: number | null,
  byIntent: Visibility['byIntent'],
  byClass: Record<SourceClass, number>,
  topCompetitors: Visibility['topCompetitors'],
): string {
  const name = sim.profile.name;
  if (!searches) return `No search completed, so the visibility of ${name} cannot be measured yet.`;
  const parts: string[] = [];
  if (ownedSearches === 0) {
    parts.push(`${name} did not appear in any of the ${searches} simulated searches.`);
  } else {
    parts.push(
      `${name}'s own pages appeared in ${ownedSearches} of ${searches} simulated searches (${pct(ownedSearches / searches)}), at an average best rank of ${avgOwnedRank}.`,
    );
    const ranked = byIntent.filter((b) => b.searches >= MIN_GROUP_SEARCHES).sort((a, b) => b.ownedShare - a.ownedShare);
    if (ranked.length >= 2 && ranked[0].ownedShare > ranked[ranked.length - 1].ownedShare) {
      const hi = ranked[0];
      const lo = ranked[ranked.length - 1];
      parts.push(`It is strongest on ${hi.intent} searches (${pct(hi.ownedShare)}) and weakest on ${lo.intent} searches (${pct(lo.ownedShare)}).`);
    }
  }
  const c = topCompetitors[0];
  const readMost = `Independent sources filled ${pct(byClass.independent)} of all result slots`;
  parts.push(c ? `${readMost}; the most visible competitor, ${c.domain}, appeared in ${pct(c.share)} of searches.` : `${readMost}.`);
  return parts.join(' ');
}

// ---------- owned advice ----------

interface Search {
  run: SearchRun;
  query: SimQuery;
  ownedRank: number | null;
}

const ev = (s: Search, extra?: string) => `"${s.query.text}" (${s.run.asOf})${extra ? `: ${extra}` : ''}`;

/** "a.com (5 searches), b.com (3)" for the out-of-reach (or, failing that, independent) sources in these searches. */
function whoInstead(searches: Search[], classOf: (d: string) => SourceClass): { cls: SourceClass; text: string } | null {
  for (const cls of ['out-of-reach', 'independent'] as SourceClass[]) {
    const counts = new Map<string, number>();
    for (const s of searches) {
      for (const d of new Set(s.run.hits.map((h) => h.domain))) if (classOf(d) === cls) counts.set(d, (counts.get(d) ?? 0) + 1);
    }
    const top = [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 3);
    if (top.length) {
      return { cls, text: top.map(([d, n], i) => `${d} (${n}${i === 0 ? (n === 1 ? ' search' : ' searches') : ''})`).join(', ') };
    }
  }
  return null;
}

function distinctEvidence(searches: Search[]): string[] {
  const out: string[] = [];
  const seenQ = new Set<string>();
  for (const s of searches) {
    if (seenQ.has(s.query.id)) continue;
    seenQ.add(s.query.id);
    out.push(ev(s));
    if (out.length >= MAX_EVIDENCE) break;
  }
  return out;
}

/**
 * Rules, each only fires on a real finding:
 * 1. Brand: searches that name the product (or have intent 'brand') where no owned page appeared,
 *    leaving out intents that rule 2 already reports.
 * 2. Intent gap: an intent with >= 2 searches and owned pages in at most GAP_SHARE of them, while others appear.
 * 3. Topic gap: the same per topic (at most 3, most misses first), skipped when it repeats an intent gap.
 * 4. Low rank: an owned URL seen in >= 2 searches whose average rank is LOW_RANK or worse.
 * 5. Fading: an owned domain whose trend is 'fading'.
 */
export const adviseOwned: OwnedAdviceFn = (sim, aggregates, classOf) => {
  const queryById = new Map(sim.queries.map((q) => [q.id, q]));
  const searches: Search[] = [];
  for (const run of okRuns(sim)) {
    const query = queryById.get(run.queryId);
    if (query) searches.push({ run, query, ownedRank: bestOwnedRank(run, classOf) });
  }
  searches.sort((a, b) => a.run.asOf.localeCompare(b.run.asOf) || a.run.queryId.localeCompare(b.run.queryId));
  const advice: OwnedAdvice[] = [];
  const name = sim.profile.name;

  const missing = (g: Search[]) => g.filter((s) => s.ownedRank === null);
  const isGap = (g: Search[]) => g.length >= MIN_GROUP_SEARCHES && missing(g).length / g.length >= 1 - GAP_SHARE;
  const presence = (g: Search[]) => {
    const n = g.length - missing(g).length;
    return n === 0 ? `no page of yours appeared in any of ${g.length}` : `your pages appeared in only ${n} of ${g.length}`;
  };

  // 2. Intents where the customer is (nearly) invisible. Computed first so rule 1 can skip them.
  const gapIntents = new Set<QueryIntent>();
  const intentAdvices: OwnedAdvice[] = [];
  for (const intent of INTENTS) {
    if (intent === 'brand') continue; // covered by rule 1
    const group = searches.filter((s) => s.query.intent === intent);
    if (!isGap(group)) continue;
    const instead = whoInstead(missing(group), classOf);
    if (!instead) continue;
    gapIntents.add(intent);
    intentAdvices.push({
      url: '',
      issue: `Nearly invisible on ${intent} searches: ${presence(group)}, while ${instead.cls === 'out-of-reach' ? 'competitors and other out-of-reach sources' : 'independent sources'} did: ${instead.text}.`,
      advice: intentAdvice(intent, sim),
      evidence: distinctEvidence(missing(group)),
    });
  }

  // 1. Brand searches without the customer (skipping intents rule 2 already reports).
  const brand = searches.filter((s) => (s.query.namesProduct || s.query.intent === 'brand') && !gapIntents.has(s.query.intent));
  const brandMissing = missing(brand);
  if (brandMissing.length) {
    const instead = whoInstead(brandMissing, classOf);
    advice.push({
      url: '',
      issue: `Missing from ${brandMissing.length} of ${brand.length} searches that name ${name}${instead ? `; agents read ${instead.text} instead` : ''}.`,
      advice: `Make sure a page on your own domain answers these exact questions about ${name} (features, pricing, comparisons) with the product name in its title and first paragraph, so agents asking about you read you.`,
      evidence: brandMissing.slice(0, MAX_EVIDENCE).map((s) => ev(s, s.run.hits[0] ? `top result ${s.run.hits[0].domain}` : 'no results')),
    });
  }
  advice.push(...intentAdvices);

  // 3. Topics where the customer is (nearly) invisible.
  const topics = new Map<string, Search[]>();
  for (const s of searches) {
    if (!s.query.topic) continue;
    const list = topics.get(s.query.topic) ?? [];
    list.push(s);
    topics.set(s.query.topic, list);
  }
  const topicGaps = [...topics]
    .filter(([, g]) => isGap(g))
    .filter(([, g]) => !g.every((s) => gapIntents.has(s.query.intent)))
    .sort((a, b) => missing(b[1]).length - missing(a[1]).length || a[0].localeCompare(b[0]))
    .slice(0, 3);
  for (const [topic, group] of topicGaps) {
    const instead = whoInstead(missing(group), classOf);
    if (!instead) continue;
    advice.push({
      url: '',
      issue: `Searches about "${topic}": ${presence(group)}; agents read ${instead.text}.`,
      advice: `Publish a page that covers "${topic}" directly and states how ${name} handles it, with concrete facts agents can quote.`,
      evidence: distinctEvidence(missing(group)),
    });
  }

  // 4. Owned URLs that rank low. 5. Owned domains that are fading.
  for (const agg of aggregates) {
    if (classOf(agg.domain) !== 'owned') continue;
    const byUrl = new Map<string, typeof agg.evidence>();
    for (const e of agg.evidence) byUrl.set(e.url, [...(byUrl.get(e.url) ?? []), e]);
    for (const [url, list] of byUrl) {
      const avg = list.reduce((s, e) => s + e.rank, 0) / list.length;
      if (list.length < MIN_GROUP_SEARCHES || avg < LOW_RANK) continue;
      const intents = countBy(list.map((e) => queryById.get(e.queryId)?.intent).filter((i): i is QueryIntent => !!i));
      const main = intents[0];
      advice.push({
        url,
        issue: `Appears in ${list.length} search${list.length === 1 ? '' : 'es'} but ranks low (average ${avg.toFixed(1)})${main ? `, mostly on ${main[0]} searches` : ''}.`,
        advice: `Rework this page around what those searches ask: lead with a direct answer, use their wording in the title and headings, and add the specifics (pricing, use cases, comparisons) agents look for.`,
        evidence: list.slice(0, MAX_EVIDENCE).map((e) => `"${e.queryText}" (${e.asOf}): rank ${e.rank}`),
      });
    }
    if (agg.metrics.trend === 'fading') {
      const t = agg.metrics.timeline;
      const h = Math.floor(t.length / 2);
      const a = t.slice(0, h).reduce((s, x) => s + x, 0);
      const b = t.slice(t.length - h).reduce((s, x) => s + x, 0);
      const perDate = sim.dates.map((d, i) => `${d}: ${t[i]} appearance${t[i] === 1 ? '' : 's'}`);
      advice.push({
        url: agg.topPages[0]?.url ?? '',
        issue: `${agg.domain} is fading: it appeared ${a} time${a === 1 ? '' : 's'} in the first half of the period and ${b} time${b === 1 ? '' : 's'} in the second.`,
        advice: `Check what replaced it in recent results and refresh the page: update dates, numbers and examples, and make sure it is still linked and indexable.`,
        evidence: perDate,
      });
    }
  }

  return advice;
};

function intentAdvice(intent: QueryIntent, sim: Simulation): string {
  const name = sim.profile.name;
  switch (intent) {
    case 'comparison':
      return `Publish honest comparison pages (${name} vs each main competitor) with a feature and price table agents can read.`;
    case 'alternative':
      return `Add "alternative to <competitor>" pages that explain when to switch to ${name} and how.`;
    case 'budget':
      return `Make pricing explicit and crawlable: a public pricing page with plan prices, limits and a free tier or trial if there is one.`;
    case 'category':
      return `State plainly on the homepage and in page titles that ${name} is a ${sim.profile.category}, using the words buyers use.`;
    case 'use-case':
      return `Write one page per use case showing how ${name} solves it, with steps and examples.`;
    case 'need':
      return `Add content that starts from the buyer's problem, not the product, and shows ${name} as the answer.`;
    default:
      return `Add pages that answer these searches directly.`;
  }
}

function countBy<T>(xs: T[]): [T, number][] {
  const m = new Map<T, number>();
  for (const x of xs) m.set(x, (m.get(x) ?? 0) + 1);
  return [...m].sort((a, b) => b[1] - a[1]);
}
