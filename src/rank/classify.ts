// Decides per domain: owned, independent or out-of-reach, plus kind and relevance.
// Rules first (owned, competitors, big platforms), then one LLM call per batch of ~25 domains.
import { askJson, llmConfigured } from '../../shared/llm.ts';
import { registrable, sameSite } from '../../shared/domains.ts';
import type { ProductProfile, SourceClass, SourceKind } from '../../shared/types.ts';
import type { Aggregate, Classification, ClassifyFn } from './internal.ts';

const BATCH_SIZE = 25;
const MODEL = 'claude-haiku-5-5';

const CLASSES: SourceClass[] = ['owned', 'independent', 'out-of-reach'];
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
    out.set(domain, {
      class: cls as SourceClass,
      classReason: reason,
      kind,
      relevance: rel,
      mentionsCustomer: item.mentionsCustomer === true,
      mentionsCompetitors: mentions,
      decidedBy: 'llm',
    });
  }
  return out;
}

const SYSTEM = `You classify web sources that AI shopping agents read when researching a product category.
For each source decide:
- class: "independent" (a third party the product could partner with: blogs, reviewers, comparison sites, newsletters, news, forums, writers),
  "out-of-reach" (a competitor's own site, another vendor's own site, or anything that would never be an affiliate partner),
  or "owned" (only if it clearly belongs to the product itself).
- classReason: one plain sentence why.
- kind: one of ${KINDS.join(', ')}.
- relevance: 0..1, how much it writes about the product's category.
- mentionsCustomer: true only if the samples mention the product by name.
- mentionsCompetitors: names from the given competitor list that the samples mention, else [].
Judge only from the samples given. Do not guess beyond them.`;

function batchPrompt(profile: ProductProfile, batch: Aggregate[]): string {
  const sources = batch.map((a) => ({
    domain: a.domain,
    samples: a.samples.slice(0, 6).map((s) => ({ title: s.title, snippet: s.snippet.slice(0, 300), url: s.url })),
  }));
  return `Product: ${profile.name} (${profile.domain})
Category: ${profile.category}
Competitors: ${profile.competitors.map((c) => `${c.name} (${c.domain})`).join(', ') || 'none known'}

Sources:
${JSON.stringify(sources, null, 1)}

Answer with {"results":[{"domain":"<exactly as given>","class":"...","classReason":"...","kind":"...","relevance":0.0,"mentionsCustomer":false,"mentionsCompetitors":[]}]}, one entry per source.`;
}

export const classifySources: ClassifyFn = async (profile, aggregates, onProgress) => {
  const result = new Map<string, Classification>();
  const pending: Aggregate[] = [];
  for (const a of aggregates) {
    const byRule = classifyByRules(profile, a.domain);
    if (byRule) result.set(a.domain, byRule);
    else pending.push(a);
  }

  const batches: Aggregate[][] = [];
  for (let i = 0; i < pending.length; i += BATCH_SIZE) batches.push(pending.slice(i, i + BATCH_SIZE));
  const total = batches.length;
  let done = 0;
  onProgress?.({ done, total, label: `Classifying ${pending.length} sources (${result.size} decided by rules)` });

  const competitorNames = profile.competitors.map((c) => c.name);
  await Promise.all(
    batches.map(async (batch) => {
      const domains = batch.map((a) => a.domain);
      let parsed: Map<string, Classification>;
      if (!llmConfigured()) {
        parsed = new Map(domains.map((d) => [d, fallbackClassification(d, 'no ANTHROPIC_API_KEY configured')]));
      } else {
        try {
          const answer = await askJson<unknown>({ system: SYSTEM, prompt: batchPrompt(profile, batch), model: MODEL, maxTokens: 6000 });
          parsed = parseClassification(answer, domains, competitorNames);
        } catch (e) {
          const msg = (e as Error).message.slice(0, 120);
          parsed = new Map(domains.map((d) => [d, fallbackClassification(d, `the call failed: ${msg}`)]));
        }
      }
      for (const [d, c] of parsed) result.set(d, c);
      done++;
      onProgress?.({ done, total, label: `Classified batch ${done} of ${total}` });
    }),
  );
  return result;
};
