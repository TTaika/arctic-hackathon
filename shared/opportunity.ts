import type { AgentDecision, Opportunity, PurchaseRates, RankingResult, Simulation, SourceClass } from './types.ts';
import { domainOf, registrable } from './domains.ts';

const share = (part: number, whole: number) => (whole > 0 ? part / whole : 0);

interface Stored {
  simulation: Simulation;
  ranking: RankingResult;
  history?: AgentDecision[];
}

/** Every simulated purchase on a search that does not name the product, with what the agent saw. */
function purchases(a: Stored): { asOf: string; found: boolean; considered: boolean; bought: boolean }[] {
  const owned = new Set(a.ranking.sources.filter((s) => s.class === 'owned').map((s) => s.domain));
  const isOwned = (domain: string) => owned.has(domain) || owned.has(registrable(domain));
  const named = new Set(a.simulation.queries.filter((q) => q.namesProduct).map((q) => q.id));
  const runs = new Map(a.simulation.runs.map((r) => [`${r.queryId} ${r.asOf}`, r]));
  return [...(a.simulation.decisions ?? []), ...(a.history ?? [])]
    .filter((d) => !named.has(d.queryId))
    .map((d) => ({
      asOf: d.asOf,
      found: (runs.get(`${d.queryId} ${d.asOf}`)?.hits ?? []).some((h) => isOwned(h.domain)),
      considered: d.customerChosen || d.customerConsidered,
      bought: d.customerChosen,
    }));
}

/**
 * How often the buying agent bought or weighed a product when one of the product's own pages was
 * in its search results, and when none was. Pooled over the given analyses (one per product).
 */
export function purchaseRates(analyses: Stored[]): PurchaseRates | undefined {
  let products = 0;
  const found = { n: 0, bought: 0, considered: 0 };
  const missing = { n: 0, bought: 0, considered: 0 };
  for (const a of analyses) {
    // A date on which no search showed any own page is left out: the product was not on the web
    // yet (or not under this name), so "not found, not bought" there says nothing about visibility.
    const owned = new Set(a.ranking.sources.filter((x) => x.class === 'owned').map((x) => x.domain));
    const live = new Set(
      a.simulation.runs.filter((r) => r.hits.some((h) => owned.has(h.domain) || owned.has(registrable(h.domain)))).map((r) => r.asOf),
    );
    const rows = purchases(a).filter((r) => live.has(r.asOf));
    if (rows.length) products++;
    for (const r of rows) {
      const t = r.found ? found : missing;
      t.n++;
      if (r.bought) t.bought++;
      if (r.considered) t.considered++;
    }
  }
  if (!found.n || !missing.n) return undefined;
  return {
    purchases: found.n + missing.n,
    products,
    boughtWhenFound: found.bought / found.n,
    boughtWhenNotFound: missing.bought / missing.n,
    consideredWhenFound: found.considered / found.n,
    consideredWhenNotFound: missing.considered / missing.n,
  };
}

/** Below this many pooled purchases the product's own rate is used instead. */
const MIN_POOLED = 50;

/**
 * The headline numbers of an analysis. Everything is counted from stored searches, decisions and
 * the ranking. "With affiliates" means: searches where an own page or a page of a source with an
 * offer was in the results. That is an upper bound on reach, not a sales forecast.
 */
export function computeOpportunity(
  sim: Simulation,
  ranking: RankingResult,
  extra: { rates?: PurchaseRates; history?: AgentDecision[] } = {},
): Opportunity {
  const classOf = new Map<string, SourceClass>();
  const offered = new Set<string>();
  for (const s of ranking.sources) {
    classOf.set(s.domain, s.class);
    if (s.class === 'independent' && s.offer) offered.add(s.domain);
  }
  // A hit's domain normally equals a ranked source's domain; fall back to the registrable domain.
  const key = (domain: string) => (classOf.has(domain) ? domain : registrable(domain));
  const cls = (domain: string): SourceClass => classOf.get(key(domain)) ?? 'out-of-reach';

  const runs = sim.runs.filter((r) => !r.error);
  const counts = { owned: 0, independent: 0, 'out-of-reach': 0 } as Record<SourceClass, number>;
  let now = 0;
  let withAffiliates = 0;
  let withAllIndependent = 0;
  const seen = new Map<string, { searches: number; added: number }>();

  for (const run of runs) {
    let owned = false;
    let independent = false;
    const offeredHere = new Set<string>();
    for (const hit of run.hits) {
      const c = cls(hit.domain);
      counts[c]++;
      if (c === 'owned') owned = true;
      if (c === 'independent') {
        independent = true;
        const k = key(hit.domain);
        if (offered.has(k)) offeredHere.add(k);
      }
    }
    if (owned) now++;
    if (owned || offeredHere.size > 0) withAffiliates++;
    if (owned || independent) withAllIndependent++;
    for (const d of offeredHere) {
      const e = seen.get(d) ?? { searches: 0, added: 0 };
      e.searches++;
      if (!owned) e.added++;
      seen.set(d, e);
    }
  }

  const total = counts.owned + counts.independent + counts['out-of-reach'];
  const searches = runs.length;

  const out: Opportunity = {
    results: {
      total,
      owned: counts.owned,
      independent: counts.independent,
      outOfReach: counts['out-of-reach'],
      ownedShare: share(counts.owned, total),
      independentShare: share(counts.independent, total),
      outOfReachShare: share(counts['out-of-reach'], total),
    },
    found: {
      searches,
      now,
      nowShare: share(now, searches),
      affiliates: offered.size,
      withAffiliates,
      withAffiliatesShare: share(withAffiliates, searches),
      withAllIndependent,
      withAllIndependentShare: share(withAllIndependent, searches),
    },
    best: ranking.sources
      .filter((s) => s.class === 'independent' && s.offer)
      .sort((a, b) => b.score - a.score)
      .map((s) => {
        const e = seen.get(s.domain) ?? { searches: 0, added: 0 };
        return {
          domain: s.domain,
          tier: s.offer!.tier,
          commissionPct: s.offer!.commissionPct,
          score: s.score,
          searches: e.searches,
          addedSearches: e.added,
          addedShare: share(e.added, searches),
        };
      }),
  };

  if (sim.decisions?.length) {
    // Same rule as visibility.purchases: a search that names the product says little about winning buyers.
    const named = new Set(sim.queries.filter((q) => q.namesProduct).map((q) => q.id));
    const decisions = sim.decisions.filter((d) => !named.has(d.queryId));
    const won = decisions.filter((d) => d.customerChosen).length;
    const notConsidered = decisions.filter((d) => !d.customerChosen && !d.customerConsidered).length;
    const reachable = decisions.filter(
      (d) =>
        !d.customerChosen &&
        d.readUrls.some((u) => offered.has(key(domainOf(u)))),
    ).length;
    const considered = decisions.filter((d) => d.customerChosen || d.customerConsidered).length;
    const winRate = share(won, considered);
    const total = decisions.length;
    const gain = Math.max(0, out.found.withAffiliatesShare - out.found.nowShare);
    // With enough pooled purchases: each search the affiliates add is worth the measured difference
    // between "own page in the results" and "no own page". Otherwise the product's own few purchases.
    const rates = extra.rates && extra.rates.purchases >= MIN_POOLED ? extra.rates : undefined;
    const consideredWith = Math.min(
      1,
      share(considered, total) + gain * (rates ? Math.max(0, rates.consideredWhenFound - rates.consideredWhenNotFound) : 1),
    );
    const boughtWith = rates
      ? Math.min(consideredWith, share(won, total) + gain * Math.max(0, rates.boughtWhenFound - rates.boughtWhenNotFound))
      : consideredWith * winRate;
    out.bought = {
      total: decisions.length,
      now: won,
      nowShare: share(won, decisions.length),
      considered,
      consideredShare: share(considered, decisions.length),
      optimal:
        considered > 0
          ? { considered: decisions.length, consideredShare: 1, bought: Math.round(decisions.length * winRate), boughtShare: winRate }
          : undefined,
      withAffiliates:
        considered > 0
          ? {
              considered: Math.round(total * consideredWith),
              consideredShare: consideredWith,
              bought: Math.round(total * boughtWith),
              boughtShare: boughtWith,
            }
          : undefined,
      basis: rates,
      notConsidered,
      notConsideredShare: share(notConsidered, decisions.length),
      reachable,
      reachableShare: share(reachable, decisions.length),
    };
  }

  const byDate = new Map<string, { n: number; found: number; considered: number; bought: number }>();
  for (const r of purchases({ simulation: sim, ranking, history: extra.history })) {
    const t = byDate.get(r.asOf) ?? { n: 0, found: 0, considered: 0, bought: 0 };
    t.n++;
    if (r.found) t.found++;
    if (r.considered) t.considered++;
    if (r.bought) t.bought++;
    byDate.set(r.asOf, t);
  }
  if (byDate.size >= 2) {
    out.timeline = [...byDate.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([asOf, t]) => ({
        asOf,
        purchases: t.n,
        foundShare: share(t.found, t.n),
        consideredShare: share(t.considered, t.n),
        boughtShare: share(t.bought, t.n),
      }));
  }
  return out;
}
