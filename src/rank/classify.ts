// Decides per domain: owned, independent or out-of-reach, plus kind and relevance.
// Rules first (owned, competitors, big platforms), then one LLM call per batch of ~10 domains,
// with split-and-retry when an answer comes back cut off or broken.
import { askText, extractJson, llmConfigured, type AskOptions } from '../../shared/llm.ts';
import { registrable, sameSite } from '../../shared/domains.ts';
import type { ProductProfile, SourceClass, SourceKind } from '../../shared/types.ts';
import type { Aggregate, Classification, ClassifyFn } from './internal.ts';

const BATCH_SIZE = 10;
/** ~10 entries of ~70 tokens each fit easily; the headroom keeps a long-winded answer from being cut off. */
const MAX_TOKENS = 4000;
/** A single domain whose answer is unusable is asked this many more times (with a changed prompt). */
const MAX_SINGLE_RETRIES = 1;
const MODEL = 'claude-haiku-5-5';

const CLASSES: SourceClass[] = ['owned', 'independent', 'out-of-reach'];
/** Start of classReason for a site the model took for the customer's own: a copy the customer cannot edit. */
export const COPY_REASON = "A copy of the product's own pages on a site it cannot edit, so out of reach.";
const KINDS: SourceKind[] = [
  'blog',
  'review-site',
  'comparison-site',
  'news',
  'newsletter',
  'forum',
  'directory',
  'video',
  'vendor',
  'docs',
  'other',
];

/**
 * Platforms that never become an affiliate partner. Matched on the platform itself only:
 * a publisher on a platform ("reddit.com/r/saas", "youtube.com/@jane") is not matched.
 */
const NEVER_PARTNERS = [
  'google.com',
  'bing.com',
  'yahoo.com',
  'duckduckgo.com',
  'wikipedia.org',
  'wikimedia.org',
  'apple.com',
  'microsoft.com',
  'amazon.com',
  'facebook.com',
  'instagram.com',
  'tiktok.com',
  'pinterest.com',
  'youtube.com',
  'reddit.com',
  'x.com',
  'twitter.com',
  'linkedin.com',
  'github.com',
  'stackoverflow.com',
  'stackexchange.com',
  'quora.com',
  'archive.org',
  'wordpress.org',
];

/** True when `domain` belongs to `owner`. Platform publishers ("x.substack.com", "github.com/acme") must match exactly. */
export function ownsDomain(domain: string, owner: string): boolean {
  if (!domain || !owner) return false;
  const d = domain.toLowerCase();
  const o = owner.toLowerCase();
  if (d === o) return true;
  const publisherOwner = o.includes('/') || registrable(o) !== o;
  if (publisherOwner) return d.startsWith(`${o}/`) || d.split('/')[0].endsWith(`.${o}`);
  if (d.includes('/')) return false; // "reddit.com/r/x" is never owned by "reddit.com"'s owner
  return sameSite(d, o);
}

/** Pure. The decision the rules can make alone, or null when the LLM has to judge. */
export function classifyByRules(profile: ProductProfile, domain: string): Classification | null {
  const owners = [profile.domain, ...(profile.ownedDomains ?? [])].filter(Boolean);
  const owner = owners.find((o) => ownsDomain(domain, o));
  if (owner) {
    return rule('owned', `Belongs to ${profile.name} (${owner}).`, kindByDomain(domain) ?? 'vendor', 1, true);
  }
  const competitor = (profile.competitors ?? []).find((c) => c.domain && ownsDomain(domain, c.domain));
  if (competitor) {
    return {
      ...rule('out-of-reach', `Competitor ${competitor.name}'s own site.`, 'vendor', 1, false),
      mentionsCompetitors: [competitor.name],
    };
  }
  if (!domain.includes('/')) {
    const platform = NEVER_PARTNERS.find((p) => domain === p || domain.endsWith(`.${p}`));
    if (platform) {
      return rule('out-of-reach', `${platform} is a large platform that does not join affiliate programs.`, kindByDomain(domain) ?? 'other', 0.3, false);
    }
  }
  return null;
}

function rule(cls: SourceClass, reason: string, kind: SourceKind, relevance: number, mentionsCustomer: boolean): Classification {
  return { class: cls, classReason: reason, kind, relevance, mentionsCustomer, mentionsCompetitors: [], decidedBy: 'rule' };
}

/** The kind a domain's shape reveals on its own, or undefined. */
export function kindByDomain(domain: string): SourceKind | undefined {
  if (domain.startsWith('reddit.com') || domain === 'quora.com' || domain.startsWith('stackoverflow.com')) return 'forum';
  if (domain.startsWith('youtube.com') || domain === 'vimeo.com') return 'video';
  if (/\.(substack\.com|beehiiv\.com)$/.test(domain)) return 'newsletter';
  if (/^(medium\.com|dev\.to)\//.test(domain) || /\.(medium\.com|wordpress\.com|blogspot\.com|hashnode\.dev|ghost\.io)$/.test(domain)) return 'blog';
  if (domain === 'wikipedia.org') return 'docs';
  return undefined;
}

/** Used when the LLM gave nothing usable for a domain. Honest about it. */
export function fallbackClassification(domain: string, why: string): Classification {
  return {
    class: 'independent',
    classReason: `Not judged by the language model (${why}); kept as independent so it stays visible.`,
    kind: kindByDomain(domain) ?? 'other',
    relevance: 0,
    mentionsCustomer: false,
    mentionsCompetitors: [],
    decidedBy: 'fallback',
  };
}

/**
 * Pure. Validates an LLM answer for one batch. Every domain in `domains` gets an entry:
 * a valid answer becomes decidedBy 'llm', anything missing or invalid becomes 'fallback'.
 * Competitor mentions are kept only when they name a known competitor.
 */
export function parseClassification(
  answer: unknown,
  domains: string[],
  competitorNames: string[],
): Map<string, Classification> {
  const out = new Map<string, Classification>();
  const list: unknown[] = Array.isArray(answer)
    ? answer
    : Array.isArray((answer as { results?: unknown })?.results)
      ? (answer as { results: unknown[] }).results
      : [];
  const byDomain = new Map<string, Record<string, unknown>>();
  for (const item of list) {
    if (item && typeof item === 'object' && typeof (item as { domain?: unknown }).domain === 'string') {
      byDomain.set(((item as { domain: string }).domain).toLowerCase().trim(), item as Record<string, unknown>);
    }
  }
  const known = new Map(competitorNames.map((n) => [n.toLowerCase(), n]));

  for (const domain of domains) {
    const item = byDomain.get(domain.toLowerCase());
    if (!item) {
      out.set(domain, fallbackClassification(domain, 'missing from its answer'));
      continue;
    }
    const cls = item.class;
    const reason = typeof item.classReason === 'string' ? item.classReason.trim() : '';
    if (typeof cls !== 'string' || !CLASSES.includes(cls as SourceClass) || !reason) {
      out.set(domain, fallbackClassification(domain, 'its answer had no valid class or reason'));
      continue;
    }
    const kind = typeof item.kind === 'string' && KINDS.includes(item.kind as SourceKind) ? (item.kind as SourceKind) : (kindByDomain(domain) ?? 'other');
    const rel = typeof item.relevance === 'number' && Number.isFinite(item.relevance) ? Math.min(1, Math.max(0, item.relevance)) : 0;
    const mentions = Array.isArray(item.mentionsCompetitors)
      ? [...new Set(item.mentionsCompetitors.filter((m): m is string => typeof m === 'string').map((m) => known.get(m.toLowerCase().trim())).filter((m): m is string => Boolean(m)))]
      : [];
    // Owned means the customer can change it, which only profile.ownedDomains decides (classifyByRules).
    // A model answer of "owned" is a mirror or copy of the customer's content: out of reach.
    const copy = cls === 'owned';
    const vendor = copy ? undefined : vendorRule(item, kind, reason);
    out.set(domain, {
      class: copy ? 'out-of-reach' : (vendor?.class ?? (cls as SourceClass)),
      classReason: copy ? `${COPY_REASON} ${reason}` : (vendor?.reason ?? reason),
      kind: vendor?.kind ?? kind,
      relevance: rel,
      mentionsCustomer: item.mentionsCustomer === true,
      mentionsCompetitors: mentions,
      decidedBy: 'llm',
    });
  }
  return out;
}

/** Start of classReason for a company in another line of business that reviews this category (rule 2). */
export const COMPANY_BLOG_REASON = 'A company blog, not a publisher: it sells something else but reviews or compares products in this category.';
/** Start of classReason for a company page that has nothing to do with the category (rule 3). */
export const OFF_TOPIC_REASON = 'Off-topic company page: it sells something else and does not discuss products in this category, so it could never sell the product.';

const LISTING_KINDS: readonly SourceKind[] = ['directory', 'review-site', 'comparison-site'];

/**
 * Pure. The vendor rules, in order, from the model's yes/no answers, so the same facts always give
 * the same class:
 * 1. sells a product in the customer's category: out-of-reach, kind vendor;
 * 2. sells something else and reviews, compares or recommends products of the category: independent, kind vendor;
 * 3. sells something else and does not discuss the category: out-of-reach, kind vendor;
 * 4. a directory or review site that sells nothing in the category: independent.
 * Undefined when the answer has no such facts (the model's own class stands).
 */
export function vendorRule(
  item: Record<string, unknown>,
  kind: SourceKind,
  reason: string,
): { class: SourceClass; kind: SourceKind; reason: string } | undefined {
  if (item.sellsInCategory === true) return { class: 'out-of-reach', kind: 'vendor', reason };
  if (LISTING_KINDS.includes(kind) && item.sellsInCategory === false) return { class: 'independent', kind, reason };
  if (item.sellsOwnProduct !== true) return undefined;
  return item.discussesCategory === true
    ? { class: 'independent', kind: 'vendor', reason: `${COMPANY_BLOG_REASON} ${reason}` }
    : { class: 'out-of-reach', kind: 'vendor', reason: `${OFF_TOPIC_REASON} ${reason}` };
}

/**
 * Pure. Parses a JSON answer; when it was cut off mid-array, keeps every complete entry before the cut.
 * Throws when not even one complete entry can be recovered.
 */
export function salvageJson(text: string): unknown {
  try {
    return extractJson<unknown>(text);
  } catch (first) {
    const cleaned = text.replace(/```(?:json)?/g, '').trim();
    const start = cleaned.search(/[[{]/);
    if (start < 0) throw first;
    const body = cleaned.slice(start);
    // Cut after the last complete entry ("},{" or "}, {") and close the array (and the wrapper object).
    for (let cut = body.lastIndexOf('}'); cut > 0; cut = body.lastIndexOf('}', cut - 1)) {
      if (!/^\s*,\s*\{/.test(body.slice(cut + 1))) continue;
      const head = body.slice(0, cut + 1);
      for (const tail of [']}', ']']) {
        try {
          return JSON.parse(head + tail) as unknown;
        } catch {
          // try the next way to close it
        }
      }
    }
    throw first;
  }
}

/** Ask the model for text. Injected so tests run without network. */
export type AskTextFn = (opts: AskOptions) => Promise<string>;

const SYSTEM = `You classify web sources that AI shopping agents read when researching a product category.
For each source decide:
- class: "independent" (a third party the product could partner with: blogs, reviewers, comparison sites, newsletters, news, forums, writers),
  or "out-of-reach" (a competitor's own site, another vendor's own site selling its own product, or anything that would never be an affiliate partner).
  Never answer "owned": the product's own sites are already known. A mirror, proxy or scraped copy of the product's own pages is "out-of-reach"; say in classReason that it is a copy.
  A site that sells its own product in the category is "out-of-reach" with kind "vendor", even when it publishes comparisons.
- classReason: one short sentence (at most 15 words) why.
- kind: one of ${KINDS.join(', ')}.
- relevance: 0..1, how much it writes about the product's category.
- mentionsCustomer: true only if the samples mention the product by name.
- mentionsCompetitors: names from the given competitor list that the samples mention, else [].
- sellsOwnProduct: true if the site's owner is a company selling its own product or service of any kind (not a publisher, reviewer or directory).
- sellsInCategory: true if that product competes in the product's category. False for a directory or review site.
- discussesCategory: true if the samples review, compare or recommend products of the product's category.
These three facts decide the class by fixed rules, so answer them carefully.
Judge only from the samples given. Do not guess beyond them.
Answer with JSON only. No prose, no code fences.`;

function batchPrompt(profile: ProductProfile, batch: Aggregate[], attempt: number): string {
  const sources = batch.map((a) => ({
    domain: a.domain,
    samples: a.samples.slice(0, 6).map((s) => ({ title: s.title, snippet: s.snippet.slice(0, 300), url: s.url })),
  }));
  return `Product: ${profile.name} (${profile.domain})
Category: ${profile.category}
Competitors: ${profile.competitors.map((c) => `${c.name} (${c.domain})`).join(', ') || 'none known'}

Sources:
${JSON.stringify(sources, null, 1)}

Answer with {"results":[{"domain":"<exactly as given>","class":"...","classReason":"...","kind":"...","relevance":0.0,"mentionsCustomer":false,"mentionsCompetitors":[],"sellsOwnProduct":false,"sellsInCategory":false,"discussesCategory":false}]}, one entry per source.${
    // A retry must change the prompt: askText caches answers, so the same prompt returns the same broken answer.
    attempt > 0 ? `\nRetry ${attempt}: the previous answer was unusable. Keep every classReason under 12 words and close the JSON.` : ''
  }`;
}

export interface ClassifierDeps {
  ask: AskTextFn;
  configured: () => boolean;
  batchSize?: number;
}

/**
 * Builds the classifier. Each batch is asked once; entries that come back unusable are asked again:
 * the leftovers of a partly good answer as their own batch, an answer with nothing usable split in half,
 * a single domain once more with a changed prompt. Only then a domain falls back. Never throws.
 */
export function makeClassifier(deps: ClassifierDeps): ClassifyFn {
  const batchSize = deps.batchSize ?? BATCH_SIZE;
  return async (profile, aggregates, onProgress) => {
    const result = new Map<string, Classification>();
    const pending: Aggregate[] = [];
    for (const a of aggregates) {
      const byRule = classifyByRules(profile, a.domain);
      if (byRule) result.set(a.domain, byRule);
      else pending.push(a);
    }

    const total = pending.length;
    let done = 0;
    onProgress?.({ done, total, label: `Classifying ${total} sources (${result.size} decided by rules)` });
    const settle = (entries: Iterable<[string, Classification]>) => {
      for (const [d, c] of entries) {
        result.set(d, c);
        done++;
      }
      onProgress?.({ done, total, label: `Classified ${done} of ${total} sources` });
    };

    const competitorNames = profile.competitors.map((c) => c.name);

    const run = async (batch: Aggregate[], attempt: number): Promise<void> => {
      const domains = batch.map((a) => a.domain);
      let text: string;
      try {
        text = await deps.ask({ system: SYSTEM, prompt: batchPrompt(profile, batch, attempt), model: MODEL, maxTokens: MAX_TOKENS });
      } catch (e) {
        // The API itself failed (after the SDK's own retries); splitting would not help.
        const msg = (e as Error).message.slice(0, 120);
        settle(domains.map((d) => [d, fallbackClassification(d, `the call failed: ${msg}`)]));
        return;
      }

      let parsed: Map<string, Classification> | undefined;
      let parseError = '';
      try {
        parsed = parseClassification(salvageJson(text), domains, competitorNames);
      } catch (e) {
        parseError = (e as Error).message.slice(0, 120);
      }
      const good = [...(parsed ?? [])].filter(([, c]) => c.decidedBy === 'llm');
      if (good.length) settle(good);
      const goodSet = new Set(good.map(([d]) => d));
      const rest = batch.filter((a) => !goodSet.has(a.domain));
      if (!rest.length) return;

      if (good.length) return run(rest, 0); // progress made: ask again for the leftovers only
      if (rest.length > 1) {
        const half = Math.ceil(rest.length / 2);
        await Promise.all([run(rest.slice(0, half), 0), run(rest.slice(half), 0)]);
        return;
      }
      if (attempt < MAX_SINGLE_RETRIES) return run(rest, attempt + 1);
      const d = rest[0].domain;
      settle([[d, parsed?.get(d) ?? fallbackClassification(d, `its answer could not be parsed: ${parseError}`)]]);
    };

    if (!deps.configured()) {
      settle(pending.map((a) => [a.domain, fallbackClassification(a.domain, 'no ANTHROPIC_API_KEY configured')]));
      return result;
    }
    const batches: Aggregate[][] = [];
    for (let i = 0; i < pending.length; i += batchSize) batches.push(pending.slice(i, i + batchSize));
    await Promise.all(batches.map((b) => run(b, 0)));
    return result;
  };
}

export const classifySources: ClassifyFn = makeClassifier({ ask: askText, configured: llmConfigured });
