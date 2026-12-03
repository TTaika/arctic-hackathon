// Mock-side port of shared/opportunity.ts (contract v8): the headline numbers of an analysis.
// Keep in step with the server; the browser cannot import the TypeScript file.
const share = (part, whole) => (whole > 0 ? part / whole : 0);
const domainOf = (url) => {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
};

export function computeOpportunity(sim, ranking) {
  const classOf = new Map();
  const offered = new Set();
  for (const s of ranking.sources) {
    classOf.set(s.domain, s.class);
    if (s.class === 'independent' && s.offer) offered.add(s.domain);
  }
  const cls = (d) => classOf.get(d) ?? 'out-of-reach';
  const runs = sim.runs.filter((r) => !r.error);
  const counts = { owned: 0, independent: 0, 'out-of-reach': 0 };
  let now = 0;
  let withAffiliates = 0;
  let withAllIndependent = 0;
  const seen = new Map();
  for (const run of runs) {
    let owned = false;
    let independent = false;
    const here = new Set();
    for (const hit of run.hits) {
      const c = cls(hit.domain);
      counts[c]++;
      if (c === 'owned') owned = true;
      if (c === 'independent') {
        independent = true;
        if (offered.has(hit.domain)) here.add(hit.domain);
      }
    }
    if (owned) now++;
    if (owned || here.size) withAffiliates++;
    if (owned || independent) withAllIndependent++;
    for (const d of here) {
      const e = seen.get(d) ?? { searches: 0, added: 0 };
      e.searches++;
      if (!owned) e.added++;
      seen.set(d, e);
    }
  }
  const total = counts.owned + counts.independent + counts['out-of-reach'];
  const searches = runs.length;
  const out = {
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
        return { domain: s.domain, tier: s.offer.tier, commissionPct: s.offer.commissionPct, score: s.score, searches: e.searches, addedSearches: e.added, addedShare: share(e.added, searches) };
      }),
  };
  if (sim.decisions?.length) {
    const named = new Set(sim.queries.filter((q) => q.namesProduct).map((q) => q.id));
    const ds = sim.decisions.filter((d) => !named.has(d.queryId));
    const won = ds.filter((d) => d.customerChosen).length;
    const notConsidered = ds.filter((d) => !d.customerChosen && !d.customerConsidered).length;
    const reachable = ds.filter((d) => !d.customerChosen && d.readUrls.some((u) => offered.has(domainOf(u)))).length;
    // v10: considered, and the optimal case (found in every purchase, bought at today's rate when considered).
    const considered = ds.filter((d) => d.customerChosen || d.customerConsidered).length;
    const winRate = share(won, considered);
    out.bought = {
      total: ds.length,
      now: won,
      nowShare: share(won, ds.length),
      considered,
      consideredShare: share(considered, ds.length),
      optimal: considered > 0 ? { considered: ds.length, consideredShare: 1, bought: Math.round(ds.length * winRate), boughtShare: winRate } : undefined,
      // v11: as many more purchases considered as the affiliates add searches, bought at today's rate.
      withAffiliates: (() => {
        if (!considered) return undefined;
        const gain = Math.max(0, out.found.withAffiliatesShare - out.found.nowShare);
        const cw = Math.min(1, share(considered, ds.length) + gain);
        return { considered: Math.round(ds.length * cw), consideredShare: cw, bought: Math.round(ds.length * cw * winRate), boughtShare: cw * winRate };
      })(),
      notConsidered,
      notConsideredShare: share(notConsidered, ds.length),
      reachable,
      reachableShare: share(reachable, ds.length),
    };
  }
  if (out.bought) {
    // v12 basis: rates when one of the product's own pages was among the pages read, and when not.
    const owned = new Set(ranking.sources.filter((s) => s.class === 'owned').map((s) => s.domain));
    const named = new Set(sim.queries.filter((q) => q.namesProduct).map((q) => q.id));
    const ds = sim.decisions.filter((d) => !named.has(d.queryId));
    const isFound = (d) => d.readUrls.some((u) => owned.has(domainOf(u)));
    const f = ds.filter(isFound);
    const nf = ds.filter((d) => !isFound(d));
    out.bought.basis = {
      purchases: ds.length,
      products: 1,
      boughtWhenFound: share(f.filter((d) => d.customerChosen).length, f.length),
      boughtWhenNotFound: share(nf.filter((d) => d.customerChosen).length, nf.length),
      consideredWhenFound: share(f.filter((d) => d.customerChosen || d.customerConsidered).length, f.length),
      consideredWhenNotFound: share(nf.filter((d) => d.customerChosen || d.customerConsidered).length, nf.length),
    };
  }
  // v12 timeline: one row per simulated date. The mock only has purchases on the latest date, so
  // earlier rows scale today's purchase rates by that date's share of searches with an own page.
  if (sim.dates?.length >= 2 && out.bought) {
    const b = out.bought;
    const ownedDomains = new Set(ranking.sources.filter((s) => s.class === 'owned').map((s) => s.domain));
    const last = Math.max(out.found.nowShare, 0.0001);
    out.timeline = sim.dates.map((asOf) => {
      const rs = runs.filter((r) => r.asOf === asOf);
      const foundShare = share(rs.filter((r) => r.hits.some((h) => ownedDomains.has(h.domain))).length, rs.length);
      const k = foundShare / last;
      return { asOf, purchases: b.total, foundShare, consideredShare: Math.min(1, b.consideredShare * k), boughtShare: Math.min(1, b.nowShare * k) };
    });
  }
  return out;
}
