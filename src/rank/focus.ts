// Pure. Turns CREEM sales per source into direction for the next simulation round:
// the topics, intents and source kinds behind the sources that sold get more weight.
import type { QueryIntent, RankApi, SimQuery, SourceKind } from '../../shared/types.ts';
import { domainOf } from '../../shared/domains.ts';
import { list, money, plural, salesByDomain, salesTag } from './score.ts';

/** Highest weight any topic, intent or kind can get. 1 is neutral. */
export const FOCUS_CAP = 3;
/** How far a source with all the sales pushes its topics: weight = 1 + BOOST * share. */
export const FOCUS_BOOST = 2;

export const computeFocus: RankApi['computeFocus'] = (sim, ranking, sales, round) => {
  const queryById = new Map<string, SimQuery>(sim.queries.map((q) => [q.id, q]));

  // Neutral baseline: every topic and intent the simulation used, every kind it ranked.
  const topics: Record<string, number> = {};
  const intents: Partial<Record<QueryIntent, number>> = {};
  const sourceKinds: Partial<Record<SourceKind, number>> = {};
  for (const q of sim.queries) {
    topics[q.topic] = 1;
    intents[q.intent] = 1;
  }
  for (const s of ranking.sources) sourceKinds[s.kind] = 1;

  const byDomain = salesByDomain(sales);
  const selling = [...byDomain.entries()]
    .filter(([, ev]) => ev.conversions > 0 || ev.earningsCents > 0)
    .sort((a, b) => b[1].earningsCents - a[1].earningsCents || b[1].conversions - a[1].conversions);

  const testData = selling.length > 0 ? selling.some(([, ev]) => ev.testData) : sales.some((s) => s.testData);
  const basedOn = selling.map(([domain, ev]) => ({ domain, conversions: ev.conversions, earningsCents: ev.earningsCents }));

  if (selling.length === 0) {
    const why =
      sales.length === 0
        ? 'No affiliate data from CREEM yet'
        : sales.some((s) => s.source === 'demo')
          ? `There are ${sales.length} test ${plural(sales.length, 'affiliate', 'affiliates')} but no sales yet (test data, not real affiliates)`
          : `CREEM reports ${sales.length} ${plural(sales.length, 'affiliate', 'affiliates')} but no sales yet${testData ? ' (test data)' : ''}`;
    return {
      round,
      topics,
      intents,
      sourceKinds,
      reasons: [`${why}, so the next round keeps every topic, intent and source kind at neutral weight.`],
      basedOn,
      testData,
    };
  }

  // Each selling source pushes in proportion to its share of earnings (conversions if no earnings).
  const totalEarnings = selling.reduce((a, [, ev]) => a + ev.earningsCents, 0);
  const totalConversions = selling.reduce((a, [, ev]) => a + ev.conversions, 0);
  const share = (ev: { earningsCents: number; conversions: number }) =>
    totalEarnings > 0 ? ev.earningsCents / totalEarnings : totalConversions > 0 ? ev.conversions / totalConversions : 1 / selling.length;

  const reasons: string[] = [];
  const raised = { topics: new Set<string>(), intents: new Set<QueryIntent>(), kinds: new Set<SourceKind>() };

  for (const [domain, ev] of selling) {
    const w = share(ev);
    const source = ranking.sources.find((s) => s.domain === domain);
    const queryIds = source ? source.evidence.map((e) => e.queryId) : appearancesInRuns(sim, domain);
    const all = queryIds.map((id) => queryById.get(id)).filter((q): q is SimQuery => Boolean(q));
    // A buyer who searches the product's name has already found it: brand searches give no direction.
    const qs = all.filter((q) => !isBrand(q));
    const salesText = `${ev.conversions} ${plural(ev.conversions, 'sale', 'sales')} worth ${money(ev.earningsCents, ev.currency)}${salesTag(ev)}`;

    if (all.length === 0) {
      reasons.push(`${domain} brought ${salesText}, but it never appeared in the simulated searches, so it does not move the focus.`);
      continue;
    }
    if (qs.length === 0) {
      reasons.push(`${domain} brought ${salesText}, but it appeared only in searches that name the product, so it gives no direction.`);
      continue;
    }

    const topicShare = shares(qs.map((q) => q.topic));
    const intentShare = shares(qs.map((q) => q.intent));
    for (const [t, s] of topicShare) {
      topics[t] = bump(topics[t], w * s);
      raised.topics.add(t);
    }
    for (const [i, s] of intentShare) {
      intents[i] = bump(intents[i], w * s);
      raised.intents.add(i);
    }
    if (source) {
      sourceKinds[source.kind] = bump(sourceKinds[source.kind], w);
      raised.kinds.add(source.kind);
    }

    const topTopics = [...topicShare].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([t]) => `"${t}"`);
    const kindText = source ? `, and ${source.kind} sources like it` : '';
    reasons.push(
      `${domain} brought ${salesText}. It appeared in ${qs.length} ${plural(qs.length, 'search', 'searches')} about ${list(topTopics)}, so the next round asks more about ${plural(topTopics.length, 'that topic', 'those topics')}${kindText}.`,
    );
  }

  const summary = summarize(topics, intents, sourceKinds, raised);
  if (summary) reasons.push(summary);

  return { round, topics, intents, sourceKinds, reasons, basedOn, testData };
};

/** A search that names the product or asks for the brand. Its weight is never raised. */
function isBrand(q: SimQuery): boolean {
  return q.intent === 'brand' || q.namesProduct;
}

/** Query ids of runs where a hit belongs to `domain`, for sources missing from the ranking. */
function appearancesInRuns(sim: { runs: { queryId: string; hits: { domain: string; url: string }[] }[] }, domain: string): string[] {
  const out: string[] = [];
  for (const r of sim.runs) {
    for (const h of r.hits) {
      if ((h.domain || domainOf(h.url)) === domain) out.push(r.queryId);
    }
  }
  return out;
}

function shares<T>(items: T[]): Map<T, number> {
  const counts = new Map<T, number>();
  for (const it of items) counts.set(it, (counts.get(it) ?? 0) + 1);
  const out = new Map<T, number>();
  for (const [k, n] of counts) out.set(k, n / items.length);
  return out;
}

function bump(current: number | undefined, amount: number): number {
  const next = (current ?? 1) + FOCUS_BOOST * amount;
  return Math.round(Math.min(FOCUS_CAP, next) * 100) / 100;
}

function summarize(
  topics: Record<string, number>,
  intents: Partial<Record<QueryIntent, number>>,
  kinds: Partial<Record<SourceKind, number>>,
  raised: { topics: Set<string>; intents: Set<QueryIntent>; kinds: Set<SourceKind> },
): string | undefined {
  const fmt = (name: string, w: number | undefined) => `${name} ×${(w ?? 1).toFixed(1)}`;
  const top = <K extends string>(set: Set<K>, weights: Partial<Record<K, number>>) =>
    [...set].sort((a, b) => (weights[b] ?? 1) - (weights[a] ?? 1)).slice(0, 3).map((k) => fmt(k, weights[k]));
  const parts: string[] = [];
  if (raised.topics.size) parts.push(`topics ${list(top(raised.topics, topics))}`);
  if (raised.intents.size) parts.push(`intents ${list(top(raised.intents, intents))}`);
  if (raised.kinds.size) parts.push(`source kinds ${list(top(raised.kinds, kinds))}`);
  if (parts.length === 0) return undefined;
  return `New weights: ${parts.join('; ')}. Everything else stays at 1.`;
}
