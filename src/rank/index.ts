// Sector: ranking. Owner: hub-rank-manager. Pipeline: aggregate -> classify -> partner fit -> score -> visibility.
import type { RankApi, RankedSource, SourceClass, SourceMetrics } from '../../shared/types.ts';
import { classifySources } from './classify.ts';
import { computeFocus as focus } from './focus.ts';
import { aggregate, isGone, turnoverNote } from './metrics.ts';
import { inspectPartners, isVendorOfOwnProduct, VENDOR_NOTE_PREFIX } from './partner.ts';
import { ASSUMED_PARTNER_FIT as UNINSPECTED_FIT, contractSales, INFLUENCE_BONUS, salesByDomain, salesValue, scoreSource, weightsFor } from './score.ts';
import { adviseOwned, computeVisibility } from './visibility.ts';
import type { Aggregate, Classification, PartnerResult } from './internal.ts';

/**
 * How many independent candidates get their pages read for partner fit. Generous, because page
 * reading also unmasks unlisted competitors, which then leave the list.
 */
export const INSPECT_TOP = 30;

export const rankSources: RankApi['rankSources'] = async (sim, opts = {}) => {
  const progress = opts.onProgress ?? (() => {});
  const notes: string[] = [];
  const { aggregates, totals } = aggregate(sim);
  progress({ done: 0, total: 4, label: `Grouped ${aggregates.length} sources from ${totals.searches} searches` });

  const classes = await classifySources(sim.profile, aggregates, (p) =>
    progress({ ...p, label: `Classifying sources: ${p.label}` }),
  );
  let classOf = (d: string): SourceClass => classes.get(d)?.class ?? 'independent';
  const fallbacks = [...classes.values()].filter((c) => c.decidedBy === 'fallback').length;
  if (fallbacks) notes.push(`${fallbacks} sources could not be classified by the model and got a cautious default.`);

  const sales = salesByDomain(opts.sales ?? []);
  const decisions = totals.decisions ?? 0;
  const weights = weightsFor(sales.size > 0, decisions > 0);
  if (decisions > 0) {
    notes.push(
      `Influence is a bonus of up to ${INFLUENCE_BONUS} points on top of the other factors, not a share of them: ` +
        `it rests on only ${decisions} simulated ${decisions === 1 ? 'purchase' : 'purchases'}, and the buying agent read the top results, which are mostly vendors. ` +
        'A source it did not read keeps the score and tier it would have without purchases.',
    );
  }
  const maxEarnings = Math.max(0, ...[...sales.values()].map((s) => s.earningsCents));

  const metricsFor = (a: Aggregate, c: Classification | undefined, p: PartnerResult | undefined): SourceMetrics => ({
    ...a.metrics,
    relevance: c?.relevance ?? 0,
    mentionsCustomer: c?.mentionsCustomer ?? false,
    mentionsCompetitors: c?.mentionsCompetitors ?? [],
    partnerFit: p?.partnerFit ?? UNINSPECTED_FIT,
    ...(p?.signals ? { partnerSignals: p.signals } : {}),
    ...(sales.get(a.domain) ? { sales: contractSales(sales.get(a.domain)!) } : {}),
  });
  const scoreOf = (a: Aggregate, p: PartnerResult | undefined, w = weights) => {
    const c = classes.get(a.domain);
    const ev = sales.get(a.domain);
    return scoreSource(
      {
        domain: a.domain,
        kind: c?.kind ?? 'other',
        metrics: metricsFor(a, c, p),
        gapCoverage: a.gapCoverage,
        gapAppearances: a.gapAppearances,
        totals,
        inspected: p?.inspected ?? false,
        evidence: a.evidence,
        citedQueries: a.citedBy,
      },
      w,
      ev ? { evidence: ev, value: salesValue(ev, maxEarnings) } : undefined,
    );
  };

  // Pick candidates by a preliminary score (partner fit unknown), then read their pages. The
  // influence bonus is left out here, so a cited source cannot push an uncited one out of the
  // reading list: uncited sources keep exactly the fit, score and tier they have without purchases.
  const independents = aggregates.filter((a) => classOf(a.domain) === 'independent');
  const baseWeights = weightsFor(sales.size > 0, false);
  const candidates = independents
    .map((a) => ({ a, s: scoreOf(a, undefined, baseWeights).score }))
    .sort((x, y) => y.s - x.s)
    .slice(0, INSPECT_TOP)
    .map((x) => x.a);
  progress({ done: 2, total: 4, label: `Reading pages of ${candidates.length} candidate partners` });
  const partners = await inspectPartners(sim.profile, candidates, (p) =>
    progress({ ...p, label: `Partner fit: ${p.label}` }),
  );
  // A candidate whose own pages show it sells a product in the category is a competitor, not a partner.
  const demoted = new Map<string, string>();
  for (const [domain, p] of partners) {
    if (p.sellsCompetingProduct || isVendorOfOwnProduct(p.signals)) {
      const note = p.signals?.note.slice(VENDOR_NOTE_PREFIX.length).trim();
      demoted.set(
        domain,
        p.vendorReason || `Sells its own product in this category, so it is a competitor, not a partner.${note ? ` ${note}` : ''}`,
      );
    }
  }
  if (demoted.size) {
    const before = classOf;
    classOf = (d) => (demoted.has(d) ? 'out-of-reach' : before(d));
    notes.push(
      `Reading their pages showed ${demoted.size} candidates sell a competing product (${[...demoted.keys()].slice(0, 6).join(', ')}${demoted.size > 6 ? ', ...' : ''}); they were moved to out-of-reach.`,
    );
  }
  if (independents.length > candidates.length) {
    notes.push(
      `Pages were read for the top ${candidates.length} of ${independents.length} independent sources; the others use an assumed partner fit of ${UNINSPECTED_FIT}.`,
    );
  }

  const sources: RankedSource[] = aggregates.map((a) => {
    const c = classes.get(a.domain);
    const cls = classOf(a.domain);
    const p = partners.get(a.domain);
    const s = cls === 'independent' ? scoreOf(a, p) : undefined;
    return {
      domain: a.domain,
      class: cls,
      classReason: demoted.get(a.domain) ?? c?.classReason ?? 'Not classified.',
      kind: demoted.has(a.domain) ? 'vendor' : (c?.kind ?? 'other'),
      metrics: metricsFor(a, c, p),
      score: s?.score ?? 0,
      breakdown: s?.breakdown ?? [],
      reasons: s?.reasons.length ? s.reasons : [c?.classReason ?? ''].filter(Boolean),
      evidence: a.evidence,
      topPages: a.topPages,
      ...(s?.offer ? { offer: s.offer } : {}),
    };
  });
  // Independents that agents no longer read (absent from the last dates) go below those they read now.
  const order: Record<SourceClass, number> = { independent: 0, owned: 2, 'out-of-reach': 3 };
  const rankOf = (s: RankedSource) => (s.class === 'independent' && isGone(s.metrics.timeline) ? 1 : order[s.class]);
  sources.sort(
    (x, y) => rankOf(x) - rankOf(y) || y.score - x.score || y.metrics.appearances - x.metrics.appearances,
  );
  const turnover = turnoverNote(
    sim.dates,
    aggregates.filter((a) => classOf(a.domain) === 'independent'),
  );
  if (turnover) notes.push(turnover);

  progress({ done: 4, total: 4, label: 'Ranking done' });
  if (sales.size && [...sales.values()].some((s) => s.source === 'demo')) {
    notes.push('Sales are test data made by this app to show the loop, not real sales; CREEM did not report them.');
  } else if (sales.size && [...sales.values()].some((s) => s.testData)) notes.push('Sales come from CREEM test mode.');
  return {
    visibility: computeVisibility(sim, classOf),
    sources,
    ownedAdvice: adviseOwned(sim, aggregates, classOf),
    weights,
    notes,
  };
};

export const computeFocus: RankApi['computeFocus'] = focus;
