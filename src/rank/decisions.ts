// Pure. Simulated purchases (contract v4): which sources the buying agent relied on, and what it bought.
// Everything here is a no-op when the simulation has no decisions.
import { domainOf } from '../../shared/domains.ts';
import type { AgentDecision, ProductProfile, Simulation, Visibility } from '../../shared/types.ts';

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

  // One row per vendor: "Cal.com" and "Cal.com MCP server" on cal.com are one choice of Cal.com.
  const products = new Map<string, Product>();
  for (const d of open) {
    const v = vendorOf(sim.profile, d);
    if (!v) continue;
    const p = products.get(v.key) ?? { product: v.name, count: 0, domain: v.domain, customer: v.customer };
    p.count++;
    products.set(v.key, p);
  }
  const ranked = [...products.values()].sort((a, b) => b.count - a.count || a.product.localeCompare(b.product));
  const topChosen = ranked.slice(0, MAX_TOP_CHOSEN).map((p) => ({ product: p.product, domain: p.domain, count: p.count }));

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
  domain: string | null;
  /** True for the customer's own row. */
  customer: boolean;
}

interface Vendor {
  key: string;
  name: string;
  domain: string | null;
  customer: boolean;
}

/**
 * Who a decision bought from. With a chosen domain, the vendor is that site: the customer, a
 * profile competitor (named as in the profile), or else the domain itself under the first product
 * name seen. Without a domain, the product name (case and spacing aside) is the key.
 */
function vendorOf(profile: ProductProfile, d: AgentDecision): Vendor | undefined {
  const name = d.chosenProduct?.trim() ?? '';
  const domain = d.chosenDomain ? domainOf(d.chosenDomain) || d.chosenDomain.toLowerCase() : '';
  if (!name && !domain) return undefined;
  const customer: Vendor = { key: 'customer', name: profile.name, domain: profile.domain || null, customer: true };
  const lower = (s: string) => s.toLowerCase().replace(/\s+/g, ' ');
  if (d.customerChosen) return customer;
  if (domain) {
    if ([profile.domain, ...(profile.ownedDomains ?? [])].some((o) => o && onSite(domain, o))) return customer;
    const c = profile.competitors.find((x) => x.domain && onSite(domain, x.domain));
    if (c) return { key: `domain:${domainOf(c.domain) || c.domain}`, name: c.name, domain: c.domain, customer: false };
    return { key: `domain:${domain}`, name: name || domain, domain, customer: false };
  }
  if (lower(name) === lower(profile.name)) return customer;
  const c = profile.competitors.find((x) => lower(x.name) === lower(name));
  if (c?.domain) return { key: `domain:${domainOf(c.domain) || c.domain}`, name: c.name, domain: c.domain, customer: false };
  return { key: `name:${lower(name)}`, name, domain: null, customer: false };
}

/** True when `domain` is `site` or one of its subdomains (app.cal.com is cal.com). */
function onSite(domain: string, site: string): boolean {
  const s = domainOf(site) || site.toLowerCase();
  return domain === s || domain.endsWith(`.${s}`);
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
    const own = ranked.find((p) => p.customer)?.count ?? 0;
    second =
      own > 0
        ? `It chose ${names(others)} most often (${times(most)}${others.length > 1 ? ' each' : ''}), more often than ${name} (${times(own)}).`
        : `It chose ${names(others)} most often (${times(most)}${others.length > 1 ? ' each' : ''}).`;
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
