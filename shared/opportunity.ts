import type { Opportunity, RankingResult, Simulation, SourceClass } from './types.ts';
import { domainOf, registrable } from './domains.ts';

const share = (part: number, whole: number) => (whole > 0 ? part / whole : 0);

/**
 * The headline numbers of an analysis. Everything is counted from stored searches, decisions and
 * the ranking. "With affiliates" means: searches where an own page or a page of a source with an
 * offer was in the results. That is an upper bound on reach, not a sales forecast.
 */
export function computeOpportunity(sim: Simulation, ranking: RankingResult): Opportunity {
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
    const consideredWith = Math.min(1, share(considered, total) + gain);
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
              bought: Math.round(total * consideredWith * winRate),
              boughtShare: consideredWith * winRate,
            }
          : undefined,
      notConsidered,
      notConsideredShare: share(notConsidered, decisions.length),
      reachable,
      reachableShare: share(reachable, decisions.length),
    };
  }
  return out;
}
