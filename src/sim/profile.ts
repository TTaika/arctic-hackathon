// buildProfile: owned by hub-sim-w1.
// Reads the product's homepage and pricing page, asks the LLM for a profile, then cleans the
// answer in code: domains normalized, owned domains deduped, competitors filtered and capped,
// and every competitor the customer named kept.
import { domainOf } from '../../shared/domains.ts';
import { fetchPages, type FetchedPage } from '../../shared/keenable.ts';
import { askJson } from '../../shared/llm.ts';
import type { ProductInput, ProductProfile, SimApi } from '../../shared/types.ts';

const PAGE_CHARS = 6000;
const MAX_COMPETITORS = 8;
const MAX_USE_CASES = 6;

// Shared publisher platforms: the roots of PATH_HOSTS and SUBDOMAIN_HOSTS in shared/domains.ts.
// A bare root ("github.com", not "github.com/acme") names the whole platform, never one owner.
const PLATFORM_ROOTS = new Set([
  'substack.com', 'medium.com', 'github.io', 'wordpress.com', 'blogspot.com', 'hashnode.dev', 'beehiiv.com', 'ghost.io',
  'dev.to', 'github.com', 'youtube.com', 'reddit.com', 'x.com', 'twitter.com', 'linkedin.com',
]);

/** domainOf(), but '' for a bare shared platform root. */
function ownerDomain(url: string): string {
  const d = domainOf(url);
  return PLATFORM_ROOTS.has(d) ? '' : d;
}

type Competitor = { name: string; domain: string };

interface LlmProfile {
  oneLiner?: unknown;
  category?: unknown;
  audience?: unknown;
  priceHint?: unknown;
  useCases?: unknown;
  competitors?: unknown;
  ownedDomains?: unknown;
}

const SYSTEM = `You profile software products for a market study. Use the product pages you are given and your own knowledge of the market. Never invent facts about the product that the pages or common knowledge do not support.`;

/** The pages to read: the homepage and /pricing on the same origin. */
export function profileUrls(url: string): string[] {
  const home = new URL(url.includes('://') ? url : `https://${url}`);
  return [home.href, new URL('/pricing', home.origin).href];
}

/** A customer entry like "umami.is" or "https://x.com" is a domain; "Fathom Analytics" is a name. */
function looksLikeDomain(entry: string): boolean {
  return !/\s/.test(entry.trim()) && /\.[a-z]{2,}(\/|$)/i.test(entry.trim()) && domainOf(entry) !== '';
}

function nameKey(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function str(v: unknown): string {
  return typeof v === 'string' ? v.trim() : '';
}

export function buildPrompt(input: ProductInput, pages: FetchedPage[]): string {
  const read = pages.filter((p) => p.ok && p.content.trim());
  const pageText = read.length
    ? read.map((p) => `--- PAGE ${p.url}${p.title ? ` (${p.title})` : ''} ---\n${p.content}`).join('\n\n')
    : 'The product pages could not be read. Work from the name, URL and description only, and leave priceHint out.';
  const customer = input.competitors?.length
    ? `The customer named these competitors. Include every one of them, filling in the missing name or domain:\n${input.competitors.map((c) => `- ${c}`).join('\n')}`
    : 'The customer named no competitors.';

  return `Product name: ${input.name}
Product URL: ${input.url}
Customer's description: ${input.description ?? '(none)'}

${customer}

${pageText}

Return this exact JSON shape:
{
  "oneLiner": "one sentence: what the product does and for whom",
  "category": "plain words, e.g. \\"privacy-friendly web analytics\\"",
  "audience": "who buys it",
  "priceHint": "the price as stated on the pages, e.g. \\"from $9/month\\"; omit this key if no price is on the pages",
  "useCases": ["3 to 6 concrete use cases"],
  "competitors": [{"name": "Competitor name", "domain": "competitor.com"}],
  "ownedDomains": ["the product's own domains and profiles: site, docs, status page, blog, github.com/<org>, x.com/<handle>, linkedin.com/company/<name>"]
}

competitors: 5 to 8 real, existing products a buyer would compare with this one, each with its real homepage domain. Never list the product itself.
ownedDomains: only domains and profiles the product itself controls, as seen on the pages or well known.`;
}

/** Normalizes and checks the LLM answer, then merges in the customer's competitors. */
export function cleanProfile(input: ProductInput, raw: LlmProfile, pagesRead: boolean): ProductProfile {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('buildProfile: the LLM did not return a JSON object');
  }
  const oneLiner = str(raw.oneLiner);
  const category = str(raw.category);
  if (!oneLiner || !category) {
    throw new Error('buildProfile: the LLM answer lacks oneLiner or category, so no profile was made');
  }

  const domain = domainOf(input.url);

  const owned = new Set<string>([domain]);
  for (const d of Array.isArray(raw.ownedDomains) ? raw.ownedDomains : []) {
    const n = ownerDomain(str(d));
    if (n) owned.add(n);
  }
  const ownedDomains = [...owned];

  const llmCompetitors: Competitor[] = [];
  for (const c of Array.isArray(raw.competitors) ? raw.competitors : []) {
    if (!c || typeof c !== 'object') continue;
    const name = str((c as Competitor).name);
    const d = ownerDomain(str((c as Competitor).domain));
    if (!name && !d) continue;
    llmCompetitors.push({ name: name || d, domain: d });
  }

  // Customer competitors come first so the cap never removes them.
  const customer: Competitor[] = [];
  for (const entry of input.competitors ?? []) {
    const e = entry.trim();
    if (!e) continue;
    if (looksLikeDomain(e)) {
      const d = ownerDomain(e);
      const match = d ? llmCompetitors.find((c) => c.domain === d) : undefined;
      customer.push({ name: match?.name ?? (d || e), domain: d });
    } else {
      const match = llmCompetitors.find((c) => nameKey(c.name) === nameKey(e));
      customer.push({ name: match?.name ?? e, domain: match?.domain ?? '' });
    }
  }

  const competitors: Competitor[] = [];
  const seenDomains = new Set<string>();
  const seenNames = new Set<string>();
  const add = (c: Competitor, force: boolean) => {
    if (c.domain && owned.has(c.domain)) return;
    if (c.domain && seenDomains.has(c.domain)) return;
    if (!c.domain && seenNames.has(nameKey(c.name))) return;
    if (!force && competitors.length >= MAX_COMPETITORS) return;
    competitors.push(c);
    if (c.domain) seenDomains.add(c.domain);
    seenNames.add(nameKey(c.name));
  };
  customer.forEach((c) => add(c, true));
  llmCompetitors.forEach((c) => {
    if (!seenNames.has(nameKey(c.name))) add(c, false);
  });

  const useCases = (Array.isArray(raw.useCases) ? raw.useCases : []).map(str).filter(Boolean).slice(0, MAX_USE_CASES);
  const priceHint = pagesRead ? str(raw.priceHint) : '';

  return {
    name: input.name,
    domain,
    oneLiner,
    category,
    audience: str(raw.audience),
    ...(priceHint ? { priceHint } : {}),
    useCases,
    competitors,
    ownedDomains,
  };
}

export const buildProfile: SimApi['buildProfile'] = async (input) => {
  if (!domainOf(input.url)) throw new Error(`buildProfile: "${input.url}" is not a valid product URL`);
  const pages = await fetchPages(profileUrls(input.url), { maxChars: PAGE_CHARS });
  const pagesRead = pages.some((p) => p.ok && p.content.trim());
  const raw = await askJson<LlmProfile>({ system: SYSTEM, prompt: buildPrompt(input, pages) });
  return cleanProfile(input, raw, pagesRead);
};
