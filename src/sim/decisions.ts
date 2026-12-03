// Simulated purchases (contract v4): a buying agent reads the latest top results of each query
// and decides what to buy. Customer matching happens here in code; the model never learns
// which product is the customer's.
import { domainOf, sameSite } from '../../shared/domains.ts';
import { fetchPages, type FetchedPage } from '../../shared/keenable.ts';
import { askJson } from '../../shared/llm.ts';
import type { AgentDecision, ProductProfile, Progress, SearchHit, SimQuery, Simulation } from '../../shared/types.ts';

export const PAGES_PER_DECISION = 5;
export const PAGE_CHARS = 3000;

/** What the model returns. Everything is untrusted and checked in code. */
export interface RawDecision {
  considered?: unknown;
  chosenProduct?: unknown;
  vendorDomain?: unknown;
  citations?: unknown;
  reasoning?: unknown;
}

/** Top hits by rank, one per domain, up to `max`. */
export function pickPages(hits: SearchHit[], max = PAGES_PER_DECISION): SearchHit[] {
  const seen = new Set<string>();
  const out: SearchHit[] = [];
  for (const h of [...hits].sort((a, b) => a.rank - b.rank)) {
    const d = h.domain || domainOf(h.url);
    if (!d || seen.has(d)) continue;
    seen.add(d);
    out.push(h);
    if (out.length >= max) break;
  }
  return out;
}

function tokens(s: string): string[] {
  return s
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

/** The first label of a domain: "simpleanalytics.com" -> "simpleanalytics". */
function domainLabel(domain: string): string {
  return domain.split('/')[0].split('.')[0] ?? '';
}

/**
 * True when a product name the model wrote refers to `name` (or the vendor at `domain`).
 * Case- and punctuation-insensitive; "Plausible" matches "Plausible Analytics" (token prefix),
 * "Simple Analytics" matches simpleanalytics.com, "plausible.io" matches plausible.io.
 */
export function namesMatch(product: string, name: string, domain?: string): boolean {
  const p = tokens(product);
  const n = tokens(name);
  if (!p.length) return false;
  if (n.length) {
    const short = p.length <= n.length ? p : n;
    const long = p.length <= n.length ? n : p;
    if (short.every((t, i) => long[i] === t)) return true;
  }
  if (domain) {
    const lower = product.toLowerCase();
    if (lower.includes(domain.toLowerCase())) return true;
    const label = domainLabel(domain);
    if (label.length >= 3 && p.join('') === label) return true;
  }
  return false;
}

/** True when a vendor domain the model wrote is `target`. Platform paths (github.com/x) must match exactly. */
export function domainMatches(vendor: string, target: string): boolean {
  if (!vendor || !target) return false;
  if (vendor.includes('/') || target.includes('/')) return vendor === target;
  return sameSite(vendor, target);
}

function str(v: unknown): string {
  return typeof v === 'string' ? v.trim() : '';
}

function normUrl(u: string): string {
  return u.trim().replace(/\/+$/, '').toLowerCase();
}

export function buildPrompt(query: SimQuery, pages: FetchedPage[]): { system: string; prompt: string } {
  const system = [
    'You are an autonomous buying agent acting for a user. You searched the web and opened the top results.',
    'Decide what to buy using ONLY what the pages below say. Do not use outside knowledge about products or vendors.',
    'If the pages give no basis for a choice, set chosenProduct to null.',
  ].join('\n');

  const need = [
    `Search query: ${query.text}`,
    `Who you act for: ${query.persona}`,
    `Budget: ${query.budget ?? 'not stated'}`,
  ].join('\n');

  const pageText = pages
    .map((p, i) => `--- Page ${i + 1} ---\nURL: ${p.url}\nTitle: ${p.title ?? ''}\n\n${p.content}`)
    .join('\n\n');

  const shape = `Return JSON of this exact shape:
{
  "considered": ["product names you weighed, as the pages name them"],
  "chosenProduct": "the product you would buy" or null,
  "vendorDomain": "the chosen product's vendor domain, e.g. example.com, if the pages show it" or null,
  "citations": [{ "url": "the exact URL of a page above that shaped the decision", "why": "one sentence" }],
  "reasoning": "1 to 3 sentences"
}`;

  return { system, prompt: `${need}\n\nThe pages you read:\n\n${pageText}\n\n${shape}` };
}

/** Turns the model's answer into an AgentDecision. All customer and domain facts are decided here. */
export function toDecision(
  raw: RawDecision,
  ctx: { queryId: string; asOf: string; readUrls: string[]; profile: ProductProfile },
): AgentDecision {
  const { profile, readUrls } = ctx;
  const considered = Array.isArray(raw.considered)
    ? [...new Set(raw.considered.map(str).filter(Boolean))]
    : [];
  const chosenProduct = str(raw.chosenProduct) || null;
  const vendor = domainOf(str(raw.vendorDomain));

  const isCustomer = (product: string) => namesMatch(product, profile.name, profile.domain);

  let chosenDomain: string | null = null;
  let customerChosen = false;
  if (chosenProduct) {
    if (isCustomer(chosenProduct) || domainMatches(vendor, profile.domain)) {
      customerChosen = true;
      chosenDomain = profile.domain;
    } else {
      const comp = profile.competitors.find(
        (c) => domainMatches(vendor, c.domain) || namesMatch(chosenProduct, c.name, c.domain),
      );
      chosenDomain = comp?.domain ?? null;
    }
  }
  const customerConsidered = customerChosen || considered.some(isCustomer);

  const byNorm = new Map(readUrls.map((u) => [normUrl(u), u]));
  const citations: AgentDecision['citations'] = [];
  const cited = new Set<string>();
  if (Array.isArray(raw.citations)) {
    for (const c of raw.citations) {
      if (!c || typeof c !== 'object') continue;
      const url = byNorm.get(normUrl(str((c as { url?: unknown }).url)));
      if (!url || cited.has(url)) continue;
      cited.add(url);
      citations.push({ url, domain: domainOf(url), why: str((c as { why?: unknown }).why) });
    }
  }
  citations.sort((a, b) => readUrls.indexOf(a.url) - readUrls.indexOf(b.url));

  return {
    queryId: ctx.queryId,
    asOf: ctx.asOf,
    readUrls,
    considered,
    chosenProduct,
    chosenDomain,
    customerConsidered,
    customerChosen,
    citations,
    reasoning: str(raw.reasoning),
  };
}

async function decideOne(sim: Simulation, query: SimQuery, hits: SearchHit[], asOf: string): Promise<AgentDecision | null> {
  const picked = pickPages(hits);
  const fetched = await fetchPages(
    picked.map((h) => h.url),
    { maxChars: PAGE_CHARS },
  );
  const pages = fetched.filter((p) => p && p.ok && p.content.trim());
  if (!pages.length) return null;
  const titles = new Map(picked.map((h) => [h.url, h.title]));
  for (const p of pages) p.title ||= titles.get(p.url);

  const { system, prompt } = buildPrompt(query, pages);
  const raw = await askJson<RawDecision>({ system, prompt, maxTokens: 1500 });
  if (!raw || typeof raw !== 'object') return null;
  return toDecision(raw, { queryId: query.id, asOf, readUrls: pages.map((p) => p.url), profile: sim.profile });
}

export async function simulateDecisions(
  sim: Simulation,
  opts: { onProgress?: (p: Progress) => void } = {},
): Promise<AgentDecision[]> {
  const asOf = sim.dates[sim.dates.length - 1];
  if (!asOf) return [];
  const jobs = sim.queries.flatMap((q) => {
    const run = sim.runs.find((r) => r.queryId === q.id && r.asOf === asOf);
    return run && !run.error && run.hits.length ? [{ q, hits: run.hits }] : [];
  });

  let done = 0;
  const results = await Promise.all(
    jobs.map(async ({ q, hits }) => {
      let d: AgentDecision | null = null;
      try {
        d = await decideOne(sim, q, hits, asOf);
      } catch {
        d = null;
      }
      done++;
      opts.onProgress?.({ done, total: jobs.length, label: `${q.id} ${d ? (d.chosenProduct ?? 'no choice') : 'failed'}` });
      return d;
    }),
  );
  return results.filter((d): d is AgentDecision => d !== null);
}
