// Pure scoring of one independent source: factor values, points, reasons and a suggested offer.
// No network. Every number in a sentence comes from the simulation or from CREEM.
import type { AffiliateSales, DataSource, Offer, OfferTier, SalesEvidence, ScoreFactor, SourceEvidence, SourceKind, Trend } from '../../shared/types.ts';
import { domainOf } from '../../shared/domains.ts';
import type { RankSales, SalesByDomainFn, ScoreInput, ScoreOutput, SimTotals } from './internal.ts';
import { GONE_DATES, isGone, monthYear, recencyWeights, recentPersistence } from './metrics.ts';

export type Weights = Record<string, number>;

/**
 * Factor weights without sales. Sum to 1.
 * Reach and persistence dominate: a source that agents read often and steadily is worth more
 * than one that ranked high once. Position is also damped by the number of sightings.
 * gapCoverage is our addition to the brief's list: how much of the customer's blind spot (the
 * searches where no owned page appeared) the source fills. A partner there wins buyers the
 * customer misses.
 */
export const DEFAULT_WEIGHTS: Readonly<Weights> = Object.freeze({
  reach: 0.25,
  persistence: 0.25,
  position: 0.15,
  relevance: 0.15,
  partnerFit: 0.1,
  gapCoverage: 0.1,
});

/**
 * gapCoverage value = GAP_FILL_SHARE * (gap searches it filled / all gap searches)
 * + (1 - GAP_FILL_SHARE) * (share of its own appearances that were gaps).
 * Mostly the blind spot filled, so one sighting in a gap cannot score full points.
 */
export const GAP_FILL_SHARE = 0.75;

/** Raw weight of sales before renormalizing: real sales are the strongest evidence we get. */
export const SALES_WEIGHT = 0.3;

/** Partner fit used for sources the partner inspection did not fetch. */
export const ASSUMED_PARTNER_FIT = 0.3;

/** Below this score no offer is suggested. A one-off scores about 10 to 15. */
export const OFFER_FLOOR = 25;
/** Kinds that rarely become affiliates get an offer only at or above this score. */
export const STRONG_SCORE = 55;

/**
 * Calibrated on the real Plausible run (24 queries x 12 dates): an independent source rarely
 * reaches more than a quarter of the queries, so the best independents score about 45 to 50.
 * Gold also needs steady presence (GOLD_MIN_DATE_SHARE), see buildOffer.
 */
export const TIERS: readonly { tier: OfferTier; minScore: number; commissionPct: number }[] = [
  { tier: 'gold', minScore: 45, commissionPct: 30 },
  { tier: 'silver', minScore: 35, commissionPct: 20 },
  { tier: 'bronze', minScore: OFFER_FLOOR, commissionPct: 12 },
];

/** Gold also needs the source on at least this share of the recent simulated dates (RECENT_DATES). */
export const GOLD_MIN_DATE_SHARE = 0.75;

/** "Recent" for the gold rule and the persistence sentence: the last this many simulated dates. */
export const RECENT_DATES = 12;

/** Dates seen in the last RECENT_DATES (or all, when there are fewer). */
export function recentSeen(timeline: number[]): { seen: number; window: number } {
  const window = Math.min(RECENT_DATES, timeline.length);
  return { seen: timeline.slice(timeline.length - window).filter((c) => c > 0).length, window };
}

/** "Seen on 9 of the last 12 dates and 15 of 24 overall" (or "Seen on 3 of 4 dates" when short). */
function seenWords(timeline: number[], dateTotal: number): string {
  const all = timeline.filter((c) => c > 0).length;
  const r = recentSeen(timeline);
  return timeline.length > RECENT_DATES
    ? `Seen on ${r.seen} of the last ${r.window} dates and ${all} of ${dateTotal} overall`
    : `Seen on ${all} of ${dateTotal} dates`;
}

/** Recency weights matching the timeline: from the real dates when known, else monthly. */
function weightsOfDates(t: SimTotals, n: number): number[] {
  const dates = t.dateList && t.dateList.length === n ? t.dateList : Array.from({ length: n }, () => '');
  return recencyWeights(dates);
}

/**
 * Recency-weighted share of dates divided by the plain share: 1 for a source seen evenly, below 1
 * for one seen mostly long ago, above 1 for one seen mostly lately. Persistence is multiplied by it.
 */
export function recencyRatio(timeline: number[], t: SimTotals): number {
  const plain = timeline.length ? timeline.filter((c) => c > 0).length / timeline.length : 0;
  if (plain <= 0) return 1;
  return recentPersistence(timeline, weightsOfDates(t, timeline.length)) / plain;
}

/** "Last seen in April 2026; agents have not read it in the 8 months since." */
export function goneReason(lastSeen: string, t: SimTotals, timeline: number[]): string {
  const latest = t.dateList && t.dateList.length === timeline.length ? t.dateList[t.dateList.length - 1] : undefined;
  const months = latest ? monthsBetween(lastSeen, latest) : undefined;
  const since =
    months && months > 0
      ? `agents have not read it in the ${months} ${plural(months, 'month', 'months')} since`
      : `it did not appear on any of the last ${GONE_DATES} simulated dates`;
  return `Last seen in ${monthYear(lastSeen)}; ${since}, so it gets no offer and is listed below sources agents read now.`;
}

function monthsBetween(a: string, b: string): number | undefined {
  const pa = /^(\d{4})-(\d{2})/.exec(a);
  const pb = /^(\d{4})-(\d{2})/.exec(b);
  if (!pa || !pb) return undefined;
  return (Number(pb[1]) - Number(pa[1])) * 12 + Number(pb[2]) - Number(pa[2]);
}

const UNLIKELY_PARTNER_KINDS: readonly SourceKind[] = ['vendor', 'docs', 'directory'];

/** How much each trend keeps of the raw persistence. Steady or rising beats fading or one-off. */
const TREND_FACTOR: Record<Trend, number> = {
  rising: 1,
  steady: 1,
  new: 0.8,
  fading: 0.6,
  'one-off': 0.3,
};

/**
 * Most points influence can add, on top of the base factors (score still capped at 100).
 * Influence counts in how many simulated purchases the buying agent relied on the source. It is a
 * bonus, not a weight: there are only about 20 decisions against hundreds of searches, and the
 * agent reads the top pages, which are mostly vendors, so nearly every independent source has
 * citedIn 0. As a weight it would drag all of them down; as a bonus a source the agent did not
 * read keeps exactly the score and tier it has without decisions.
 */
export const INFLUENCE_BONUS = 15;

/**
 * Share of purchases that counts as full influence. Decisions spread their citations over many
 * pages, so a source cited in half of all purchases is as influential as a source gets.
 */
export const INFLUENCE_FULL_SHARE = 0.5;

/** Queries named in the influence reason before "and N more". */
const MAX_CITED_QUERIES = 3;

/**
 * The weights to use. The base factors (plus `sales` when sales exist) are renormalized to sum
 * to 1; decisions do not change them. With decisions, `influence` is added on top as a bonus
 * weight of INFLUENCE_BONUS / 100, so the weights then sum to 1 + that. Without sales or
 * decisions, exactly DEFAULT_WEIGHTS.
 */
export function weightsFor(hasSales: boolean, hasDecisions = false): Weights {
  const raw: Weights = { ...DEFAULT_WEIGHTS };
  if (hasSales) raw.sales = SALES_WEIGHT;
  const total = Object.values(raw).reduce((a, b) => a + b, 0);
  const out: Weights = {};
  for (const [k, v] of Object.entries(raw)) out[k] = v / total;
  if (hasDecisions) out.influence = INFLUENCE_BONUS / 100;
  return out;
}

/** Affiliates that map to a source domain, summed per domain. testData and source ('demo' wins) are carried. */
export const salesByDomain: SalesByDomainFn = (sales: AffiliateSales[]) => {
  const out = new Map<string, RankSales>();
  for (const a of sales) {
    if (!a.domain) continue;
    const domain = domainOf(a.domain) || a.domain.toLowerCase();
    const prev = out.get(domain);
    if (prev) {
      prev.clicks += a.clicks;
      prev.conversions += a.conversions;
      prev.earningsCents += a.earningsCents;
      prev.testData = prev.testData || a.testData;
      if (a.source === 'demo') prev.source = 'demo';
      else if (a.source && !prev.source) prev.source = a.source;
    } else {
      out.set(domain, {
        clicks: a.clicks,
        conversions: a.conversions,
        earningsCents: a.earningsCents,
        currency: a.currency,
        testData: a.testData,
        ...(a.source ? { source: a.source } : {}),
      });
    }
  }
  return out;
};

/** Words after a sales figure: demo sales were made by the app, CREEM test sales are CREEM's test mode. */
export function salesTag(ev: { testData: boolean; source?: DataSource }): string {
  if (ev.source === 'demo') return ' (test data, not a real sale)';
  return ev.testData ? ' (CREEM test data)' : '';
}

/** The plain SalesEvidence of the contract, without the internal source field. */
export function contractSales(ev: RankSales): SalesEvidence {
  const { source: _source, ...rest } = ev;
  return rest;
}

/**
 * Sales value 0..1. A source with conversions gets at least 0.3, plus up to 0.7 by its share of
 * the best earner. Clicks without a sale count a little (at most 0.2).
 */
export function salesValue(ev: SalesEvidence, maxEarnings: number): number {
  if (ev.conversions > 0 || ev.earningsCents > 0) {
    const share = maxEarnings > 0 ? Math.min(1, ev.earningsCents / maxEarnings) : 1;
    return clamp01(0.3 + 0.7 * share);
  }
  if (ev.clicks > 0) return Math.min(0.2, 0.02 * ev.clicks);
  return 0;
}

/**
 * Optional extra input: the source's appearances, so reasons can name real searches, and (v4) the
 * texts of the queries whose simulated purchase cited it.
 */
export type ScoreInputWithEvidence = ScoreInput & { evidence?: SourceEvidence[]; citedQueries?: string[] };

export function scoreSource(
  input: ScoreInputWithEvidence,
  weights: Weights,
  sales?: { evidence: RankSales; value: number },
): ScoreOutput {
  const m = input.metrics;
  const t = input.totals;
  const datesSeen = m.timeline.filter((n) => n > 0).length;
  const dateTotal = m.timeline.length || t.dates;

  // Little evidence: position, relevance, partner fit and gap coverage count for less.
  const conf = evidenceConfidence(m.appearances, datesSeen, dateTotal);
  const d: Discount = { conf, words: discountWords(m.appearances, datesSeen, dateTotal, conf) };
  const values: Record<string, { value: number; explanation: string }> = {
    reach: {
      value: clamp01(m.reach),
      explanation: `Appeared in ${m.queriesHit} of ${t.queries} queries (${pct(m.reach)}).`,
    },
    position: discounted(positionFactor(m.position, m.appearances, m.avgRank, m.bestRank), d),
    // Recent dates count more (half-life about 6 months): a marketer pays for the next sale.
    persistence: {
      value: clamp01(m.persistence * recencyRatio(m.timeline, t) * TREND_FACTOR[m.trend]),
      explanation: `${seenWords(m.timeline, dateTotal)}, ${trendWords(m.trend)}; recent dates count more.`,
    },
    relevance: discounted(relevanceFactor(input), d),
    partnerFit: discounted(partnerFactor(input), d),
    gapCoverage: discounted(gapFactor(input), d),
  };
  if (sales && 'sales' in weights) {
    values.sales = { value: clamp01(sales.value), explanation: salesSentence(sales.evidence) };
  }
  if ('influence' in weights && t.decisions) values.influence = influenceFactor(m.citedIn ?? 0, t.decisions);

  const breakdown: ScoreFactor[] = [];
  let total = 0;
  for (const [factor, weight] of Object.entries(weights)) {
    const v = values[factor] ?? {
      value: 0,
      explanation:
        factor === 'sales'
          ? 'No sales recorded through CREEM yet.'
          : factor === 'influence'
            ? 'No simulated purchases to judge it by.'
            : 'No data for this factor.',
    };
    const points = weight * v.value * 100;
    total += points;
    breakdown.push({ factor, weight: round(weight, 4), value: round(v.value, 3), points: round(points, 2), explanation: v.explanation });
  }

  const score = Math.max(0, Math.min(100, Math.round(total)));
  const reasons = buildReasons(input, breakdown, sales?.evidence);
  if (conf < THIN_EVIDENCE) {
    // Say the discount in plain words, as the last of at most four reasons.
    const thin =
      m.appearances === 1
        ? 'It was seen only once, so its rank and fit count for little.'
        : `It was seen only ${m.appearances} times on ${datesSeen} of ${dateTotal} dates, so its rank and fit count for little.`;
    reasons.splice(Math.min(reasons.length, 3), reasons.length, thin);
  }
  // An affiliate has to recommend products: a source whose pages were read and do not, gets no offer.
  const noRecommend = input.inspected && m.partnerSignals?.recommendsProducts === false;
  // Gone from the last GONE_DATES dates: agents no longer read it, so no offer, whatever its past.
  const gone = isGone(m.timeline);
  const offer =
    noRecommend || gone ? undefined : buildOffer(input.kind, score, breakdown, sales?.evidence, { datesSeen, dateTotal, timeline: m.timeline });
  const why = offer
    ? undefined
    : noRecommend && score >= OFFER_FLOOR
      ? NO_RECOMMEND_REASON
      : noOfferReason(input.kind, score);
  if (why) {
    // At most four sentences: drop the weakest factor sentence, never the thin-evidence one.
    if (reasons.length >= 4) reasons.splice(conf < THIN_EVIDENCE ? reasons.length - 2 : reasons.length - 1, 1);
    reasons.push(why);
  }
  if (gone) {
    // The most important fact goes first; still at most four sentences.
    reasons.unshift(goneReason(m.lastSeen, t, m.timeline));
    if (reasons.length > 4) reasons.splice(reasons.length - 2, 1);
  }
  return offer ? { score, breakdown, reasons, offer } : { score, breakdown, reasons };
}

export const NO_RECOMMEND_REASON = 'No offer: its pages were read and it does not recommend products, and an affiliate has to.';

const KIND_WORDS: Partial<Record<SourceKind, string>> = {
  directory: 'a directory',
  docs: 'a documentation site',
  vendor: 'a vendor site',
};

/**
 * Why a score that would earn an offer for a blog gets none: kinds that rarely become affiliates
 * need STRONG_SCORE. Below OFFER_FLOOR every kind goes without, so nothing needs saying.
 */
function noOfferReason(kind: SourceKind, score: number): string | undefined {
  if (score < OFFER_FLOOR || score >= STRONG_SCORE || !UNLIKELY_PARTNER_KINDS.includes(kind)) return undefined;
  return `No offer: ${KIND_WORDS[kind] ?? `a ${kind} source`} rarely runs affiliate deals, so a score of ${score} is not enough; it would need ${STRONG_SCORE}.`;
}

// ---------- factors ----------

/**
 * Evidence confidence 0..1: how much the quality factors (position, relevance, partner fit, gap
 * coverage) may count. Full when the source was seen on every date at least once per date;
 * sqrt of the mean of (dates seen / dates) and (appearances / dates). Seen once of 12 dates: 0.29.
 * Reach and persistence already measure the amount of evidence, so they are not discounted.
 */
export function evidenceConfidence(appearances: number, datesSeen: number, dateTotal: number): number {
  if (appearances <= 0) return 0;
  if (dateTotal <= 0) return 1;
  const d = Math.min(1, datesSeen / dateTotal);
  const a = Math.min(1, appearances / dateTotal);
  return Math.sqrt((d + a) / 2);
}

/** Below this confidence the reasons say plainly that the evidence is thin. */
export const THIN_EVIDENCE = 0.6;

/** Plain words for the discount, e.g. "seen only once, so this counts for 29 %". Empty when there is none. */
function discountWords(appearances: number, datesSeen: number, dateTotal: number, conf: number): string {
  if (conf >= 0.995) return '';
  const seen =
    appearances === 1
      ? 'seen only once'
      : `seen only ${appearances} times on ${datesSeen} of ${dateTotal} dates`;
  return `${seen}, so this counts for ${pct(conf)}`;
}

type Discount = { conf: number; words: string };

/** Applies the evidence discount to a factor and appends the plain-words note to its explanation. */
function discounted(f: { value: number; explanation: string }, d: Discount): { value: number; explanation: string } {
  if (!d.words || f.value <= 0) return f;
  return { value: clamp01(f.value * d.conf), explanation: `${f.explanation.replace(/\.$/, '')}; ${d.words}.` };
}

function positionFactor(position: number, appearances: number, avgRank: number, bestRank: number): { value: number; explanation: string } {
  if (appearances <= 0) return { value: 0, explanation: 'Never appeared, so no position.' };
  return { value: clamp01(position), explanation: `Average rank ${fmt1(avgRank)} when it appeared, best rank ${bestRank}.` };
}

function gapFactor(input: ScoreInput): { value: number; explanation: string } {
  const m = input.metrics;
  const gaps = input.totals.gapSearches;
  if (m.appearances <= 0) return { value: 0, explanation: 'Never appeared, so it covers no gaps.' };
  if (gaps <= 0) {
    return { value: 0, explanation: 'The customer appeared in every search, so there was no blind spot to fill.' };
  }
  const fill = clamp01(input.gapAppearances / gaps);
  const share = clamp01(input.gapCoverage);
  const value = clamp01(GAP_FILL_SHARE * fill + (1 - GAP_FILL_SHARE) * share);
  return {
    value,
    explanation:
      `Filled ${input.gapAppearances} of the ${gaps} searches where the customer did not appear (${pct(fill)}); ` +
      `${input.gapAppearances} of its ${m.appearances} appearances (${pct(share)}) were such searches.`,
  };
}

function relevanceFactor(input: ScoreInput): { value: number; explanation: string } {
  const m = input.metrics;
  // Already writing about the customer or its rivals is a sign it covers the category.
  const bonus = (m.mentionsCustomer ? 0.1 : 0) + (m.mentionsCompetitors.length > 0 ? 0.1 : 0);
  const value = clamp01(m.relevance + bonus);
  const parts = [`Category relevance ${fmt2(m.relevance)}`];
  if (m.mentionsCustomer) parts.push('already mentions the customer');
  if (m.mentionsCompetitors.length > 0) parts.push(`mentions ${list(m.mentionsCompetitors.slice(0, 3))}`);
  return { value, explanation: `${parts.join('; ')}.` };
}

function partnerFactor(input: ScoreInput): { value: number; explanation: string } {
  if (!input.inspected) {
    return { value: ASSUMED_PARTNER_FIT, explanation: `Not inspected: partner fit assumed ${ASSUMED_PARTNER_FIT}.` };
  }
  const m = input.metrics;
  const s = m.partnerSignals;
  if (!s) return { value: clamp01(m.partnerFit), explanation: `Partner fit ${fmt2(m.partnerFit)}.` };
  const signs: string[] = [];
  signs.push(s.hasIdentifiableOwner ? `run by ${s.ownerName ?? 'an identifiable owner'}` : 'no identifiable owner');
  signs.push(s.recommendsProducts ? 'recommends products' : 'does not recommend products');
  if (s.usesAffiliateLinks) signs.push(s.disclosesAffiliation ? 'uses disclosed affiliate links' : 'uses affiliate links');
  return { value: clamp01(m.partnerFit), explanation: `Partner fit ${fmt2(m.partnerFit)}: ${signs.join(', ')}.` };
}

/** v4. Share of simulated purchases that cited the source, full (INFLUENCE_BONUS points) at INFLUENCE_FULL_SHARE. */
export function influenceFactor(citedIn: number, decisions: number): { value: number; explanation: string } {
  if (decisions <= 0) return { value: 0, explanation: 'No simulated purchases to judge it by.' };
  const share = clamp01(citedIn / decisions);
  if (citedIn <= 0) {
    return { value: 0, explanation: 'Not among the pages the buying agent read on the latest date; this bonus adds nothing and takes nothing away.' };
  }
  return {
    value: clamp01(share / INFLUENCE_FULL_SHARE),
    explanation: `The buying agent relied on it in ${citedIn} of ${decisions} simulated ${plural(decisions, 'purchase', 'purchases')} (${pct(share)}).`,
  };
}

function salesSentence(ev: RankSales): string {
  const tag = salesTag(ev) || ' (CREEM)';
  return `${ev.conversions} ${plural(ev.conversions, 'sale', 'sales')} from ${ev.clicks} ${plural(ev.clicks, 'click', 'clicks')}, earning ${money(ev.earningsCents, ev.currency)}${tag}.`;
}

// ---------- reasons ----------

function buildReasons(input: ScoreInputWithEvidence, breakdown: ScoreFactor[], sales?: RankSales): string[] {
  const m = input.metrics;
  const t = input.totals;
  const datesSeen = m.timeline.filter((n) => n > 0).length;
  const dateTotal = m.timeline.length || t.dates;
  const best = bestEvidence(input.evidence);

  const sentences: Record<string, string | undefined> = {
    reach:
      m.queriesHit > 0
        ? `It shows up in ${m.queriesHit} of ${t.queries} simulated buyer searches` +
          (best ? `, for example "${best.queryText}" (rank ${best.rank} on ${best.asOf}).` : '.')
        : undefined,
    position:
      m.appearances > 0
        ? `When it appears it ranks ${fmt1(m.avgRank)} on average and reached rank ${m.bestRank}` +
          (m.appearances < dateTotal
            ? `, but it was seen only ${m.appearances} ${plural(m.appearances, 'time', 'times')}.`
            : '.')
        : undefined,
    persistence:
      datesSeen > 0
        ? datesSeen === 1
          ? `It appeared on a single date (${m.firstSeen}), so it may not last.`
          : m.timeline.length > RECENT_DATES
            ? `${seenWords(m.timeline, dateTotal)}, from ${m.firstSeen} to ${m.lastSeen}, ${trendWords(m.trend)}.`
            : `It was there on ${datesSeen} of ${dateTotal} dates from ${m.firstSeen} to ${m.lastSeen}, ${trendWords(m.trend)}.`
        : undefined,
    relevance: relevanceReason(input),
    partnerFit: partnerReason(input),
    gapCoverage:
      input.gapAppearances > 0
        ? t.gapSearches > 0
          ? `It filled ${input.gapAppearances} of the ${t.gapSearches} searches where the customer was missing, so it reaches buyers the customer does not.`
          : `In ${input.gapAppearances} of its ${m.appearances} appearances the customer was missing, so it reaches buyers the customer does not.`
        : undefined,
    sales: sales
      ? sales.source === 'demo'
        ? `It brought ${sales.conversions} ${plural(sales.conversions, 'sale', 'sales')} worth ${money(sales.earningsCents, sales.currency)}${salesTag(sales)}.`
        : `Through CREEM it brought ${sales.conversions} ${plural(sales.conversions, 'sale', 'sales')} worth ${money(sales.earningsCents, sales.currency)}${sales.testData ? ' (test data)' : ''}.`
      : undefined,
    influence: influenceReason(m.citedIn ?? 0, t.decisions ?? 0, input.citedQueries ?? []),
  };

  // Strongest factors first; keep 2 to 4 sentences.
  const ordered = [...breakdown].sort((a, b) => b.points - a.points);
  const out: string[] = [];
  for (const f of ordered) {
    const s = sentences[f.factor];
    if (s && f.value > 0) out.push(s);
    if (out.length === 4) break;
  }
  // Pad with whatever else is true so there are always at least two sentences.
  for (const f of ordered) {
    if (out.length >= 2) break;
    const s = sentences[f.factor];
    if (s && !out.includes(s)) out.push(s);
  }
  if (out.length < 2) out.push(`It appeared ${m.appearances} ${plural(m.appearances, 'time', 'times')} across ${t.searches} searches.`);
  if (out.length < 2) out.push('The evidence is thin, so treat this rank with care.');
  return out;
}

/** "The buying agent relied on it in 3 of 20 simulated purchases, for "a", "b" and 1 more." */
function influenceReason(citedIn: number, decisions: number, queries: string[]): string | undefined {
  if (citedIn <= 0 || decisions <= 0) return undefined;
  const head = `The buying agent relied on it in ${citedIn} of ${decisions} simulated ${plural(decisions, 'purchase', 'purchases')}`;
  if (!queries.length) return `${head}.`;
  const named = queries.slice(0, MAX_CITED_QUERIES).map((q) => `"${q}"`);
  const more = queries.length - named.length;
  return `${head}, for ${list(more > 0 ? [...named, `${more} more`] : named)}.`;
}

function relevanceReason(input: ScoreInput): string | undefined {
  const m = input.metrics;
  if (m.mentionsCustomer && m.mentionsCompetitors.length > 0) {
    return `It already writes about the customer and about ${list(m.mentionsCompetitors.slice(0, 3))}.`;
  }
  if (m.mentionsCustomer) return 'It already writes about the customer.';
  if (m.mentionsCompetitors.length > 0) return `It covers competitors such as ${list(m.mentionsCompetitors.slice(0, 3))}, so the category fits.`;
  if (m.relevance >= 0.6) return 'It writes about the customer\'s category.';
  return undefined;
}

function partnerReason(input: ScoreInput): string | undefined {
  const s = input.metrics.partnerSignals;
  if (!input.inspected || !s) return undefined;
  const bits: string[] = [];
  if (s.hasIdentifiableOwner) bits.push(`is run by ${s.ownerName ?? 'an identifiable owner'}`);
  if (s.recommendsProducts) bits.push('recommends products');
  if (s.usesAffiliateLinks) bits.push(s.disclosesAffiliation ? 'already uses openly disclosed affiliate links' : 'already uses affiliate links');
  if (bits.length === 0) return undefined;
  return `It ${list(bits)}.`;
}

function bestEvidence(evidence?: SourceEvidence[]): SourceEvidence | undefined {
  if (!evidence || evidence.length === 0) return undefined;
  return [...evidence].sort((a, b) => a.rank - b.rank || b.asOf.localeCompare(a.asOf))[0];
}

// ---------- offer ----------

function buildOffer(
  kind: SourceKind,
  score: number,
  breakdown: ScoreFactor[],
  sales: RankSales | undefined,
  seen: { datesSeen: number; dateTotal: number; timeline: number[] },
): Offer | undefined {
  if (score < OFFER_FLOOR) return undefined;
  if (UNLIKELY_PARTNER_KINDS.includes(kind) && score < STRONG_SCORE) return undefined;
  // Gold needs steady presence on the recent dates; a source seen on one date gets bronze at most.
  const recent = recentSeen(seen.timeline);
  const steady = recent.window > 0 && recent.seen >= GOLD_MIN_DATE_SHARE * recent.window;
  // Only independents are scored, so a vendor here is a company blog in another line of business: silver at most.
  const companyBlog = kind === 'vendor';
  const maxTier: OfferTier = seen.datesSeen <= 1 ? 'bronze' : steady && !companyBlog ? 'gold' : 'silver';
  const allowed = TIERS.slice(TIERS.findIndex((t) => t.tier === maxTier));
  const tier = allowed.find((t) => score >= t.minScore);
  if (!tier) return undefined;

  const top = [...breakdown]
    .filter((f) => f.value > 0)
    .sort((a, b) => b.points - a.points)
    .slice(0, 3)
    .map((f) => offerPhrase(f))
    .filter((p): p is string => Boolean(p));

  const lead =
    tier.tier === 'gold'
      ? `Gold at ${tier.commissionPct} %: a score of ${score} puts it among the sources buying agents read most`
      : tier.tier === 'silver'
        ? `Silver at ${tier.commissionPct} %: a score of ${score} shows solid but not top presence`
        : `Bronze at ${tier.commissionPct} %: a score of ${score} is enough to test a partnership at a lower rate`;
  const why = top.length > 0 ? `, mainly because ${list(top)}.` : '.';
  const salesNote = sales && sales.conversions > 0
    ? sales.source === 'demo'
      ? ` Its ${sales.conversions} ${plural(sales.conversions, 'sale', 'sales')}${salesTag(sales)} support the rate.`
      : ` Its ${sales.conversions} ${plural(sales.conversions, 'sale', 'sales')} through CREEM${sales.testData ? ' (test data)' : ''} support the rate.`
    : '';
  // A condition of the offer, not a claim about the site: open affiliation is a ground rule.
  const disclosure = ' The offer requires the partner to disclose the commission to its readers.';
  const byScore = TIERS.find((t) => score >= t.minScore)!;
  const capped =
    byScore.tier === tier.tier
      ? ''
      : companyBlog && seen.datesSeen > 1
        ? ` Its score alone would mean ${byScore.tier}, but it is a company blog, not a publisher, so silver at most.`
        : seen.timeline.length > RECENT_DATES && seen.datesSeen > 1
          ? ` Its score alone would mean ${byScore.tier}, but it was seen on only ${recent.seen} of the last ${recent.window} dates.`
          : ` Its score alone would mean ${byScore.tier}, but it was seen on only ${seen.datesSeen} of ${seen.dateTotal} dates.`;
  return { tier: tier.tier, commissionPct: tier.commissionPct, reasoning: `${lead}${why}${capped}${salesNote}${disclosure}` };
}

function offerPhrase(f: ScoreFactor): string | undefined {
  const v = pct(f.value);
  switch (f.factor) {
    case 'reach':
      return `it reaches ${v} of the simulated queries`;
    case 'position':
      return 'it ranks near the top when it appears';
    case 'persistence':
      return 'it has appeared steadily over time';
    case 'relevance':
      return 'it writes about the category';
    case 'partnerFit':
      return 'it looks like a realistic affiliate';
    case 'gapCoverage':
      return 'it reaches buyers in searches where the customer is missing';
    case 'sales':
      return 'it has already brought sales';
    case 'influence':
      return 'the buying agent relied on it when deciding what to buy';
    default:
      return undefined;
  }
}

// ---------- formatting ----------

function trendWords(trend: Trend): string {
  switch (trend) {
    case 'rising':
      return 'rising';
    case 'steady':
      return 'steady';
    case 'fading':
      return 'fading';
    case 'new':
      return 'new in recent dates';
    case 'one-off':
      return 'a one-off';
  }
}

export function clamp01(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(1, n));
}

function round(n: number, digits: number): number {
  const f = 10 ** digits;
  return Math.round(n * f) / f;
}

function pct(share: number): string {
  return `${Math.round(clamp01(share) * 100)} %`;
}

function fmt1(n: number): string {
  return (Math.round(n * 10) / 10).toString();
}

function fmt2(n: number): string {
  return (Math.round(n * 100) / 100).toString();
}

export function money(cents: number, currency: string): string {
  return `${(cents / 100).toFixed(2)} ${currency.toUpperCase()}`;
}

export function plural(n: number, one: string, many: string): string {
  return n === 1 ? one : many;
}

export function list(items: string[]): string {
  if (items.length <= 1) return items.join('');
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}
