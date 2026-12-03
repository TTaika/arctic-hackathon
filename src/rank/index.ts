// Sector: ranking. Owner: hub-rank-manager. Pipeline: aggregate -> classify -> partner fit -> score -> visibility.
import type { RankApi, RankedSource, SourceClass, SourceMetrics } from '../../shared/types.ts';
import { classifySources } from './classify.ts';
import { computeFocus as focus } from './focus.ts';
import { aggregate } from './metrics.ts';
import { inspectPartners } from './partner.ts';
import { ASSUMED_PARTNER_FIT as UNINSPECTED_FIT, salesByDomain, salesValue, scoreSource, weightsFor } from './score.ts';
import { adviseOwned, computeVisibility } from './visibility.ts';
import type { Aggregate, Classification, PartnerResult } from './internal.ts';

/** How many independent candidates get their pages read for partner fit. */
const INSPECT_TOP = 20;

export const rankSources: RankApi['rankSources'] = async (sim, opts = {}) => {
  const progress = opts.onProgress ?? (() => {});
  const notes: string[] = [];
  const { aggregates, totals } = aggregate(sim);
  progress({ done: 0, total: 4, label: `Grouped ${aggregates.length} sources from ${totals.searches} searches` });

  const classes = await classifySources(sim.profile, aggregates, (p) =>
    progress({ ...p, label: `Classifying sources: ${p.label}` }),
  );
  const classOf = (d: string): SourceClass => classes.get(d)?.class ?? 'independent';
  const fallbacks = [...classes.values()].filter((c) => c.decidedBy === 'fallback').length;
  if (fallbacks) notes.push(`${fallbacks} sources could not be classified by the model and got a cautious default.`);

  const sales = salesByDomain(opts.sales ?? []);
  const weights = weightsFor(sales.size > 0);
  const maxEarnings = Math.max(0, ...[...sales.values()].map((s) => s.earningsCents));

  const metricsFor = (a: Aggregate, c: Classification | undefined, p: PartnerResult | undefined): SourceMetrics => ({
    ...a.metrics,
    relevance: c?.relevance ?? 0,
    mentionsCustomer: c?.mentionsCustomer ?? false,
    mentionsCompetitors: c?.mentionsCompetitors ?? [],
    partnerFit: p?.partnerFit ?? UNINSPECTED_FIT,
    ...(p?.signals ? { partnerSignals: p.signals } : {}),
    ...(sales.get(a.domain) ? { sales: sales.get(a.domain) } : {}),
  });
  const scoreOf = (a: Aggregate, p: PartnerResult | undefined) => {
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
      },
      weights,
      ev ? { evidence: ev, value: salesValue(ev, maxEarnings) } : undefined,
    );
  };

  // Pick candidates by a preliminary score (partner fit unknown), then read their pages.
  const independents = aggregates.filter((a) => classOf(a.domain) === 'independent');
  const candidates = independents
    .map((a) => ({ a, s: scoreOf(a, undefined).score }))
    .sort((x, y) => y.s - x.s)
    .slice(0, INSPECT_TOP)
    .map((x) => x.a);
  progress({ done: 2, total: 4, label: `Reading pages of ${candidates.length} candidate partners` });
  const partners = await inspectPartners(sim.profile, candidates, (p) =>
    progress({ ...p, label: `Partner fit: ${p.label}` }),
  );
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
      classReason: c?.classReason ?? 'Not classified.',
      kind: c?.kind ?? 'other',
      metrics: metricsFor(a, c, p),
      score: s?.score ?? 0,
      breakdown: s?.breakdown ?? [],
      reasons: s?.reasons.length ? s.reasons : [c?.classReason ?? ''].filter(Boolean),
      evidence: a.evidence,
      topPages: a.topPages,
      ...(s?.offer ? { offer: s.offer } : {}),
    };
  });
  const order: Record<SourceClass, number> = { independent: 0, owned: 1, 'out-of-reach': 2 };
  sources.sort(
    (x, y) => order[x.class] - order[y.class] || y.score - x.score || y.metrics.appearances - x.metrics.appearances,
  );

  progress({ done: 4, total: 4, label: 'Ranking done' });
  if (sales.size && [...sales.values()].some((s) => s.testData)) notes.push('Sales come from CREEM test mode.');
  return {
    visibility: computeVisibility(sim, classOf),
    sources,
    ownedAdvice: adviseOwned(sim, aggregates, classOf),
    weights,
    notes,
  };
};

export const computeFocus: RankApi['computeFocus'] = focus;
