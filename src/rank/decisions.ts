// Pure. Simulated purchases (contract v4): which sources the buying agent relied on, and what it bought.
// Everything here is a no-op when the simulation has no decisions.
import { domainOf } from '../../shared/domains.ts';
import type { AgentDecision, Simulation, Visibility } from '../../shared/types.ts';

/** The simulation's decisions, or an empty list. */
export function decisionsOf(sim: Simulation): AgentDecision[] {
  return Array.isArray(sim.decisions) ? sim.decisions : [];
}

/** Per source domain: the decisions that cited it, in decision order. */
export interface Citations {
  /** Number of decisions that cited the source at least once. */
  count: number;
  /** Query ids of those decisions, distinct, in decision order. */
  queryIds: string[];
}

/**
 * Groups the decisions' citations by source domain, the same way metrics.ts groups hits: by the
 * `domain` of the search hit with the cited URL (so "github.com/acme" stays its own source).
 * A citation whose URL is in no hit falls back to domainOf(url), then to its own `domain`.
 * A source cited twice in one decision counts once.
 */
export function citationsBySource(sim: Simulation): Map<string, Citations> {
  const out = new Map<string, Citations>();
  const decisions = decisionsOf(sim);
  if (!decisions.length) return out;

  // URL -> hit domain, per (query, date), with a global fallback for decisions whose run is missing.
  const byRun = new Map<string, Map<string, string>>();
  const anyRun = new Map<string, string>();
  for (const run of sim.runs) {
    const m = new Map<string, string>();
    for (const h of run.hits) {
      if (!h.domain) continue;
      m.set(h.url, h.domain);
      if (!anyRun.has(h.url)) anyRun.set(h.url, h.domain);
    }
    byRun.set(runKey(run.queryId, run.asOf), m);
  }

  for (const d of decisions) {
    const urls = byRun.get(runKey(d.queryId, d.asOf));
    const cited = new Set<string>();
    for (const c of d.citations ?? []) {
      const domain = urls?.get(c.url) ?? anyRun.get(c.url) ?? (domainOf(c.url) || (c.domain ?? '').toLowerCase());
      if (domain) cited.add(domain);
    }
    for (const domain of cited) {
      const e = out.get(domain) ?? { count: 0, queryIds: [] };
      e.count++;
      if (!e.queryIds.includes(d.queryId)) e.queryIds.push(d.queryId);
      out.set(domain, e);
    }
  }
  return out;
}

function runKey(queryId: string, asOf: string): string {
  return `${queryId}\u0000${asOf}`;
}

/** Most chosen products listed in Visibility.purchases. */
export const MAX_TOP_CHOSEN = 5;

/**
 * What the buying agents bought, over the decisions whose query does not name the customer
 * (a search that names the product says little about winning buyers). Undefined without decisions.
 */
export function computePurchases(sim: Simulation): Visibility['purchases'] {
  const decisions = decisionsOf(sim);
  if (!decisions.length) return undefined;
  const queryById = new Map(sim.queries.map((q) => [q.id, q]));
  const open = decisions.filter((d) => !queryById.get(d.queryId)?.namesProduct);

  const customerConsidered = open.filter((d) => d.customerConsidered).length;
  const customerChosen = open.filter((d) => d.customerChosen).length;

  // Group by product name, case and spacing aside; keep the first spelling and the most named domain.
  const products = new Map<string, Product>();
  for (const d of open) {
    const name = d.chosenProduct?.trim();
    if (!name) continue;
    const key = name.toLowerCase().replace(/\s+/g, ' ');
    const p = products.get(key) ?? { product: name, count: 0, domains: new Map<string, number>(), customer: false };
    p.count++;
    p.customer ||= d.customerChosen;
    if (d.chosenDomain) p.domains.set(d.chosenDomain, (p.domains.get(d.chosenDomain) ?? 0) + 1);
    products.set(key, p);
  }
  const ranked = [...products.values()].sort((a, b) => b.count - a.count || a.product.localeCompare(b.product));
  const topChosen = ranked.slice(0, MAX_TOP_CHOSEN).map((p) => ({
    product: p.product,
    domain: [...p.domains].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] ?? null,
    count: p.count,
  }));

  return {
    total: open.length,
    customerConsidered,
    customerChosen,
    topChosen,
    summary: purchaseSummary(sim.profile.name, decisions.length, open.length, customerConsidered, customerChosen, ranked),
  };
}

interface Product {
  product: string;
  count: number;
  domains: Map<string, number>;
  /** True when a decision that chose it was marked customerChosen. */
  customer: boolean;
}

function purchaseSummary(
  name: string,
  all: number,
  total: number,
  considered: number,
  chosen: number,
  ranked: Product[],
): string {
  if (total === 0) {
    return all === 1
      ? `The only simulated purchase came from a search that names ${name}, so it does not show how ${name} fares against competitors.`
      : `All ${all} simulated purchases came from searches that name ${name}, so they do not show how ${name} fares against competitors.`;
  }
  const lead = `In ${total} simulated ${purchases(total)} on searches that do not name ${name}, the buying agent`;
  const first =
    considered === 0
      ? `${lead} never considered it.`
      : chosen === 0
        ? `${lead} considered it ${times(considered)} but never chose it.`
        : `${lead} considered it ${times(considered)} and chose it ${times(chosen)}.`;
  if (!ranked.length) return `${first} It could not settle on a product in any of them.`;

  // Everything tied for the most choices, so a tie with the customer is never told as a loss.
  const most = ranked[0].count;
  const leaders = ranked.filter((p) => p.count === most);
  const others = leaders.filter((p) => !p.customer).map((p) => p.product);
  let second: string;
  if (leaders.some((p) => p.customer)) {
    second = others.length
      ? `${name} tied with ${names(others)} for the most choices (${times(most)} each).`
      : `${name} was the product it chose most often.`;
  } else {
    second = `It chose ${names(others)} most often (${times(most)}${others.length > 1 ? ' each' : ''}).`;
  }
  return `${first} ${second}`;
}

function purchases(n: number): string {
  return n === 1 ? 'purchase' : 'purchases';
}

function names(items: string[]): string {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

function times(n: number): string {
  return n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`;
}
