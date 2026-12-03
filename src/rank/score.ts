// Pure scoring of one independent source: factor values, points, reasons and a suggested offer.
// No network. Every number in a sentence comes from the simulation or from CREEM.
import type { AffiliateSales, Offer, OfferTier, SalesEvidence, ScoreFactor, SourceEvidence, SourceKind, Trend } from '../../shared/types.ts';
import { domainOf } from '../../shared/domains.ts';
import type { SalesByDomainFn, ScoreInput, ScoreOutput } from './internal.ts';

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

/** Below this score no offer is suggested. */
export const OFFER_FLOOR = 35;
/** Kinds that rarely become affiliates get an offer only at or above this score. */
export const STRONG_SCORE = 70;

export const TIERS: readonly { tier: OfferTier; minScore: number; commissionPct: number }[] = [
  { tier: 'gold', minScore: 70, commissionPct: 30 },
  { tier: 'silver', minScore: 50, commissionPct: 20 },
  { tier: 'bronze', minScore: OFFER_FLOOR, commissionPct: 12 },
];

const UNLIKELY_PARTNER_KINDS: readonly SourceKind[] = ['vendor', 'docs', 'directory'];

/** How much each trend keeps of the raw persistence. Steady or rising beats fading or one-off. */
const TREND_FACTOR: Record<Trend, number> = {
  rising: 1,
  steady: 1,
  new: 0.8,
  fading: 0.6,
  'one-off': 0.3,
};

/** The weights to use, with `sales` added and everything renormalized to sum to 1 when sales exist. */
export function weightsFor(hasSales: boolean): Weights {
  const raw: Weights = { ...DEFAULT_WEIGHTS };
  if (hasSales) raw.sales = SALES_WEIGHT;
  const total = Object.values(raw).reduce((a, b) => a + b, 0);
  const out: Weights = {};
  for (const [k, v] of Object.entries(raw)) out[k] = v / total;
  return out;
}

/** CREEM affiliates that map to a source domain, summed per domain. testData is carried. */
export const salesByDomain: SalesByDomainFn = (sales: AffiliateSales[]) => {
  const out = new Map<string, SalesEvidence>();
  for (const a of sales) {
    if (!a.domain) continue;
    const domain = domainOf(a.domain) || a.domain.toLowerCase();
    const prev = out.get(domain);
    if (prev) {
      prev.clicks += a.clicks;
      prev.conversions += a.conversions;
      prev.earningsCents += a.earningsCents;
      prev.testData = prev.testData || a.testData;
    } else {
      out.set(domain, {
        clicks: a.clicks,
        conversions: a.conversions,
        earningsCents: a.earningsCents,
        currency: a.currency,
        testData: a.testData,
      });
    }
  }
  return out;
};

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

/** Optional extra input: the source's appearances, so reasons can name real searches. */
export type ScoreInputWithEvidence = ScoreInput & { evidence?: SourceEvidence[] };

export function scoreSource(
  input: ScoreInputWithEvidence,
  weights: Weights,
  sales?: { evidence: SalesEvidence; value: number },
): ScoreOutput {
  const m = input.metrics;
  const t = input.totals;
  const datesSeen = m.timeline.filter((n) => n > 0).length;
  const dateTotal = m.timeline.length || t.dates;

  const values: Record<string, { value: number; explanation: string }> = {
    reach: {
      value: clamp01(m.reach),
      explanation: `Appeared in ${m.queriesHit} of ${t.queries} queries (${pct(m.reach)}).`,
    },
    position: positionFactor(m.position, m.appearances, m.avgRank, m.bestRank, dateTotal),
    persistence: {
      value: clamp01(m.persistence * TREND_FACTOR[m.trend]),
      explanation: `Seen on ${datesSeen} of ${dateTotal} dates, ${trendWords(m.trend)}.`,
    },
    relevance: relevanceFactor(input),
    partnerFit: partnerFactor(input),
    gapCoverage: gapFactor(input),
  };
  if (sales && 'sales' in weights) {
    values.sales = { value: clamp01(sales.value), explanation: salesSentence(sales.evidence) };
  }

  const breakdown: ScoreFactor[] = [];
  let total = 0;
  for (const [factor, weight] of Object.entries(weights)) {
    const v = values[factor] ?? {
      value: 0,
      explanation: factor === 'sales' ? 'No sales recorded through CREEM yet.' : 'No data for this factor.',
    };
    const points = weight * v.value * 100;
    total += points;
    breakdown.push({ factor, weight: round(weight, 4), value: round(v.value, 3), points: round(points, 2), explanation: v.explanation });
  }

  const score = Math.max(0, Math.min(100, Math.round(total)));
  const reasons = buildReasons(input, breakdown, sales?.evidence);
  const offer = buildOffer(input.kind, score, breakdown, sales?.evidence);
  return offer ? { score, breakdown, reasons, offer } : { score, breakdown, reasons };
}

// ---------- factors ----------

/** How many sightings it takes for position to count fully: one per simulated date. */
export function evidenceDamp(appearances: number, k: number): number {
  if (k <= 0) return appearances > 0 ? 1 : 0;
  return Math.min(1, appearances / k);
}

function positionFactor(
  position: number,
  appearances: number,
  avgRank: number,
  bestRank: number,
  k: number,
): { value: number; explanation: string } {
  if (appearances <= 0) return { value: 0, explanation: 'Never appeared, so no position.' };
  const damp = evidenceDamp(appearances, k);
  const base = `Average rank ${fmt1(avgRank)} when it appeared, best rank ${bestRank}`;
  if (damp >= 1) return { value: clamp01(position), explanation: `${base}.` };
  return {
    value: clamp01(position * damp),
    explanation: `${base}; only ${appearances} ${plural(appearances, 'sighting', 'sightings')}, so position counts for ${appearances}/${k}.`,
  };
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

function salesSentence(ev: SalesEvidence): string {
  const tag = ev.testData ? ' (CREEM test data)' : ' (CREEM)';
  return `${ev.conversions} ${plural(ev.conversions, 'sale', 'sales')} from ${ev.clicks} ${plural(ev.clicks, 'click', 'clicks')}, earning ${money(ev.earningsCents, ev.currency)}${tag}.`;
}

// ---------- reasons ----------

function buildReasons(input: ScoreInputWithEvidence, breakdown: ScoreFactor[], sales?: SalesEvidence): string[] {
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
      ? `Through CREEM it brought ${sales.conversions} ${plural(sales.conversions, 'sale', 'sales')} worth ${money(sales.earningsCents, sales.currency)}${sales.testData ? ' (test data)' : ''}.`
      : undefined,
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

function buildOffer(kind: SourceKind, score: number, breakdown: ScoreFactor[], sales?: SalesEvidence): Offer | undefined {
  if (score < OFFER_FLOOR) return undefined;
  if (UNLIKELY_PARTNER_KINDS.includes(kind) && score < STRONG_SCORE) return undefined;
  const tier = TIERS.find((t) => score >= t.minScore);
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
    ? ` Its ${sales.conversions} ${plural(sales.conversions, 'sale', 'sales')} through CREEM${sales.testData ? ' (test data)' : ''} support the rate.`
    : '';
  // A condition of the offer, not a claim about the site: open affiliation is a ground rule.
  const disclosure = ' The offer requires the partner to disclose the commission to its readers.';
  return { tier: tier.tier, commissionPct: tier.commissionPct, reasoning: `${lead}${why}${salesNote}${disclosure}` };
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
