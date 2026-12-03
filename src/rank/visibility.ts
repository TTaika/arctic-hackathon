// Pure visibility picture and rule-based advice for the customer's own pages. No network, no LLM.
import { ownsDomain } from './classify.ts';
import { computePurchases } from './decisions.ts';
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
/** A group (intent or topic) needs at least this many searches before we compare it. */
const MIN_GROUP_SEARCHES = 2;
/** ...and at least this many searches without an owned page before we call it a gap. */
const MIN_GAP_MISSES = 2;
/**
 * A group is a gap when its owned share is at most this fraction of the product's own average
 * (73% overall puts the line at 66%), or at most NEAR_INVISIBLE whatever the average.
 */
const REL_GAP = 0.9;
const NEAR_INVISIBLE = 0.25;
/** Advice items returned, most searches covered first. */
const MAX_ADVICE = 6;
/** Example queries per item. */
const MAX_EVIDENCE = 5;
/** Domains named per class in "who appeared instead". */
const MAX_NAMED = 3;
/** Dates listed per example query before "and N more". */
const MAX_DATES = 3;

const pct = (x: number) => `${Math.round(x * 100)}%`;
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 'es'}`;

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
  return sim.profile.competitors.find((c) => c.domain && ownsDomain(domain, c.domain))?.domain;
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

  const purchases = computePurchases(sim);
  return {
    ownedShare,
    avgOwnedRank,
    byDate,
    byIntent,
    byClass,
    topCompetitors,
    summary: summarize(sim, runs.length, withOwned.length, avgOwnedRank, byIntent, byClass, topCompetitors),
    ...(purchases ? { purchases } : {}),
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

/** An advice item plus how many searches it covers, for sorting and capping. */
interface Ranked {
  item: OwnedAdvice;
  covers: number;
}

const missing = (g: Search[]) => g.filter((s) => s.ownedRank === null);
const shareOf = (g: Search[]) => (g.length ? (g.length - missing(g).length) / g.length : 0);

/**
 * "competitors and other out-of-reach sources a.com (5 searches), b.com (3); independent sources c.com (4 searches)"
 * for the sources that appeared in these searches, each class most searches first. Null when none did.
 */
function whoInstead(searches: Search[], classOf: (d: string) => SourceClass): string | null {
  const parts: string[] = [];
  for (const [cls, label] of [
    ['out-of-reach', 'competitors and other out-of-reach sources'],
    ['independent', 'independent sources'],
  ] as [SourceClass, string][]) {
    const counts = new Map<string, number>();
    for (const s of searches) {
      for (const d of new Set(s.run.hits.map((h) => h.domain))) if (classOf(d) === cls) counts.set(d, (counts.get(d) ?? 0) + 1);
    }
    const top = [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, MAX_NAMED);
    if (top.length) parts.push(`${label} ${top.map(([d, n], i) => (i === 0 ? `${d} (${n} search${n === 1 ? '' : 'es'})` : `${d} (${n})`)).join(', ')}`);
  }
  return parts.length ? parts.join('; ') : null;
}

/**
 * One line per distinct query, most misses first:
 * `"query text": no page of yours on 3 of 4 dates (2026-01-01, 2026-02-01, 2026-03-01)`.
 */
function missEvidence(group: Search[]): string[] {
  const byQuery = new Map<string, { text: string; total: number; missed: string[] }>();
  for (const s of group) {
    const q = byQuery.get(s.query.id) ?? { text: s.query.text, total: 0, missed: [] };
    q.total++;
    if (s.ownedRank === null) q.missed.push(s.run.asOf);
    byQuery.set(s.query.id, q);
  }
  return [...byQuery.values()]
    .filter((q) => q.missed.length)
    .sort((a, b) => b.missed.length - a.missed.length || a.text.localeCompare(b.text))
    .slice(0, MAX_EVIDENCE)
    .map((q) => {
      const dates = q.missed.slice(0, MAX_DATES).join(', ') + (q.missed.length > MAX_DATES ? ` and ${q.missed.length - MAX_DATES} more` : '');
      return `"${q.text}": no page of yours on ${q.missed.length} of ${q.total} date${q.total === 1 ? '' : 's'} (${dates})`;
    });
}

/**
 * Rules, each only fires on a real finding. The result is sorted by how many searches each item
 * covers and capped at MAX_ADVICE.
 * 1. Intent gap: an intent (not brand) whose owned share is well below the product's own average
 *    (at most REL_GAP of it) or near zero, with at least MIN_GAP_MISSES searches without an owned page.
 * 2. Topic gap: the same per topic, skipped when all its misses already sit in reported intents.
 * 3. Brand: searches that name the product (or have intent 'brand') where no owned page appeared,
 *    leaving out intents that rule 1 already reports.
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
  const ranked: Ranked[] = [];
  const name = sim.profile.name;
  const avg = shareOf(searches);

  const isGap = (g: Search[]) => {
    if (g.length < MIN_GROUP_SEARCHES || missing(g).length < MIN_GAP_MISSES) return false;
    const share = shareOf(g);
    return share <= NEAR_INVISIBLE || share <= REL_GAP * avg;
  };
  const presence = (g: Search[]) => {
    const n = g.length - missing(g).length;
    const vsAvg = `against ${pct(avg)} across all searches`;
    return n === 0 ? `no page of yours appeared in any of ${g.length} (${vsAvg})` : `your pages appeared in only ${n} of ${g.length} (${pct(n / g.length)}, ${vsAvg})`;
  };
  const gapItem = (headline: string, group: Search[], advice: string): Ranked | null => {
    const instead = whoInstead(missing(group), classOf);
    if (!instead) return null; // nobody appeared either: nothing to win back
    return {
      item: { url: '', issue: `${headline}: ${presence(group)}. Agents read ${instead} instead.`, advice, evidence: missEvidence(group) },
      covers: missing(group).length,
    };
  };

  // 1. Intents well below the product's own average.
  const gapIntents = new Set<QueryIntent>();
  for (const intent of INTENTS) {
    if (intent === 'brand') continue; // covered by rule 3
    const group = searches.filter((s) => s.query.intent === intent);
    if (!isGap(group)) continue;
    const item = gapItem(`Weak on ${intent} searches`, group, intentAdvice(intent, sim));
    if (!item) continue;
    gapIntents.add(intent);
    ranked.push(item);
  }

  // 2. Topics well below the product's own average, unless the intents above already explain them.
  const topics = new Map<string, Search[]>();
  for (const s of searches) {
    if (!s.query.topic) continue;
    topics.set(s.query.topic, [...(topics.get(s.query.topic) ?? []), s]);
  }
  for (const [topic, group] of [...topics].sort((a, b) => a[0].localeCompare(b[0]))) {
    if (!isGap(group) || missing(group).every((s) => gapIntents.has(s.query.intent))) continue;
    const item = gapItem(
      `Weak on searches about "${topic}"`,
      group,
      `Publish a page that covers "${topic}" directly and states how ${name} handles it, with concrete facts agents can quote.`,
    );
    if (item) ranked.push(item);
  }

  // 3. Brand searches without the customer (skipping intents rule 1 already reports).
  const brand = searches.filter((s) => (s.query.namesProduct || s.query.intent === 'brand') && !gapIntents.has(s.query.intent));
  const brandMissing = missing(brand);
  if (brandMissing.length) {
    const instead = whoInstead(brandMissing, classOf);
    ranked.push({
      item: {
        url: '',
        issue: `Missing from ${brandMissing.length} of ${brand.length} searches that name ${name}${instead ? `; agents read ${instead} instead` : ''}.`,
        advice: `Make sure a page on your own domain answers these exact questions about ${name} (features, pricing, comparisons) with the product name in its title and first paragraph, so agents asking about you read you.`,
        evidence: missEvidence(brand),
      },
      covers: brandMissing.length,
    });
  }

  // 4. Owned URLs that rank low. 5. Owned domains that are fading.
  for (const agg of aggregates) {
    if (classOf(agg.domain) !== 'owned') continue;
    const byUrl = new Map<string, typeof agg.evidence>();
    for (const e of agg.evidence) byUrl.set(e.url, [...(byUrl.get(e.url) ?? []), e]);
    for (const [url, list] of byUrl) {
      const avgRank = list.reduce((s, e) => s + e.rank, 0) / list.length;
      if (list.length < MIN_GROUP_SEARCHES || avgRank < LOW_RANK) continue;
      const intents = countBy(list.map((e) => queryById.get(e.queryId)?.intent).filter((i): i is QueryIntent => !!i));
      const main = intents[0];
      ranked.push({
        item: {
          url,
          issue: `Appears in ${plural(list.length, 'search')} but ranks low (average ${avgRank.toFixed(1)})${main ? `, mostly on ${main[0]} searches` : ''}.`,
          advice: `Rework this page around what those searches ask: lead with a direct answer, use their wording in the title and headings, and add the specifics (pricing, use cases, comparisons) agents look for.`,
          evidence: list.slice(0, MAX_EVIDENCE).map((e) => `"${e.queryText}" (${e.asOf}): rank ${e.rank}`),
        },
        covers: list.length,
      });
    }
    if (agg.metrics.trend === 'fading') {
      const t = agg.metrics.timeline;
      const h = Math.floor(t.length / 2);
      const a = t.slice(0, h).reduce((s, x) => s + x, 0);
      const b = t.slice(t.length - h).reduce((s, x) => s + x, 0);
      const perDate = sim.dates.map((d, i) => `${d}: ${t[i]} appearance${t[i] === 1 ? '' : 's'}`);
      ranked.push({
        item: {
          url: agg.topPages[0]?.url ?? '',
          issue: `${agg.domain} is fading: it appeared ${a} time${a === 1 ? '' : 's'} in the first half of the period and ${b} time${b === 1 ? '' : 's'} in the second.`,
          advice: `Check what replaced it in recent results and refresh the page: update dates, numbers and examples, and make sure it is still linked and indexable.`,
          evidence: perDate,
        },
        covers: a - b,
      });
    }
  }

  // Stable sort: equal coverage keeps rule order.
  return ranked
    .sort((x, y) => y.covers - x.covers)
    .slice(0, MAX_ADVICE)
    .map((r) => r.item);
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
