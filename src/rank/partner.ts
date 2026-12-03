// Reads a candidate's pages and judges whether it could become an affiliate partner.
// A contact is kept only when it literally appears in the fetched text: never invented.
import { fetchPages, type FetchedPage } from '../../shared/keenable.ts';
import { askJson, llmConfigured } from '../../shared/llm.ts';
import type { PartnerSignals, ProductProfile } from '../../shared/types.ts';
import type { Aggregate, InspectPartnersFn, PartnerResult } from './internal.ts';

const MAX_CHARS = 6000;

/** Weights of the partner-fit signals; they sum to 1. */
export const FIT_WEIGHTS = {
  owner: 0.25,
  contact: 0.2,
  recommends: 0.25,
  affiliateLinks: 0.2,
  disclosure: 0.1,
} as const;

/** Starts the note when the pages show a vendor selling its own product (PartnerSignals has no field for it). */
export const VENDOR_NOTE_PREFIX = 'Vendor of its own product:';
/** A vendor of its own product is a competitor, not a partner: its fit never exceeds this. */
export const VENDOR_MAX_FIT = 0.1;

/** Pure. True when the inspection found a vendor selling its own product; index.ts may reclassify it out-of-reach. */
export function isVendorOfOwnProduct(signals: PartnerSignals | undefined): boolean {
  return Boolean(signals?.note.startsWith(VENDOR_NOTE_PREFIX));
}

/** Pure. 0..1, how realistic an affiliate partnership is, from the inspected signals. */
export function partnerFitFrom(signals: PartnerSignals): number {
  if (isVendorOfOwnProduct(signals)) return VENDOR_MAX_FIT;
  const fit =
    (signals.hasIdentifiableOwner ? FIT_WEIGHTS.owner : 0) +
    (signals.contactEmail || signals.contactUrl ? FIT_WEIGHTS.contact : 0) +
    (signals.recommendsProducts ? FIT_WEIGHTS.recommends : 0) +
    (signals.usesAffiliateLinks ? FIT_WEIGHTS.affiliateLinks : 0) +
    (signals.disclosesAffiliation ? FIT_WEIGHTS.disclosure : 0);
  return Math.round(Math.min(1, fit) * 100) / 100;
}

/** The pages to read for a source: its top page, plus guessed /about and /contact for plain domains. */
export function pagesToFetch(candidate: Aggregate): string[] {
  const urls: string[] = [];
  const top = candidate.topPages[0]?.url;
  urls.push(top ?? `https://${candidate.domain}/`);
  if (!candidate.domain.includes('/')) {
    urls.push(`https://${candidate.domain}/about`, `https://${candidate.domain}/contact`);
  }
  return [...new Set(urls)];
}

const EMAIL_RE = /^[^\s@<>()"]+@[^\s@<>()"]+\.[a-z]{2,}$/i;

/** True when `needle` occurs in `hay` as a whole token, not as part of a longer address or path. */
export function occursWhole(hay: string, needle: string): boolean {
  if (!needle) return false;
  // An email may not be the tail of a longer local part ("john.info@"); a URL may follow "www.".
  const before = needle.includes('@') ? /[a-z0-9._%+-]/i : /[a-z0-9_%+-]/i;
  const after = /[a-z0-9_\-/@]/i;
  for (let i = hay.indexOf(needle); i >= 0; i = hay.indexOf(needle, i + 1)) {
    const prev = hay[i - 1] ?? '';
    const next = hay[i + needle.length] ?? '';
    // A '.' after the match only ends it when no word character follows (end of sentence).
    const dotContinues = next === '.' && /[a-z0-9]/i.test(hay[i + needle.length + 1] ?? '');
    if (!before.test(prev) && !after.test(next) && !dotContinues) return true;
  }
  return false;
}

/**
 * Pure. Drops any contact or owner name that does not literally occur in the fetched text.
 * The note says what was dropped, so the UI never shows an invented contact.
 */
export function keepOnlyFoundContacts(signals: PartnerSignals, text: string): PartnerSignals {
  const hay = text.toLowerCase();
  const out: PartnerSignals = { ...signals };
  const dropped: string[] = [];

  if (out.contactEmail !== undefined) {
    const email = out.contactEmail.trim().replace(/^mailto:/i, '');
    if (EMAIL_RE.test(email) && occursWhole(hay, email.toLowerCase())) out.contactEmail = email;
    else {
      delete out.contactEmail;
      if (email) dropped.push('an email address');
    }
  }
  if (out.contactUrl !== undefined) {
    const url = out.contactUrl.trim();
    const bare = url.replace(/^https?:\/\//i, '').replace(/\/$/, '').toLowerCase();
    if (/^https?:\/\//i.test(url) && bare.length > 3 && (occursWhole(hay, bare) || occursWhole(hay, `${bare}/`))) out.contactUrl = url;
    else {
      delete out.contactUrl;
      if (url) dropped.push('a contact link');
    }
  }
  if (out.ownerName !== undefined) {
    const name = out.ownerName.trim();
    if (name && hay.includes(name.toLowerCase())) out.ownerName = name;
    else delete out.ownerName;
  }
  if (dropped.length) {
    out.note = `${out.note} Dropped ${dropped.join(' and ')} not found on the fetched pages.`.trim();
  }
  return out;
}

function emptySignals(note: string): PartnerSignals {
  return {
    hasIdentifiableOwner: false,
    recommendsProducts: false,
    usesAffiliateLinks: false,
    disclosesAffiliation: false,
    note,
  };
}

/** Pure. Coerces an LLM answer into PartnerSignals; non-booleans become false. */
export function parsePartnerSignals(answer: unknown): PartnerSignals {
  const a = (answer && typeof answer === 'object' ? answer : {}) as Record<string, unknown>;
  const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : undefined);
  const signals: PartnerSignals = {
    hasIdentifiableOwner: a.hasIdentifiableOwner === true,
    recommendsProducts: a.recommendsProducts === true,
    usesAffiliateLinks: a.usesAffiliateLinks === true,
    disclosesAffiliation: a.disclosesAffiliation === true,
    note: str(a.note) ?? 'The language model gave no note.',
  };
  if (a.sellsOwnProduct === true) signals.note = `${VENDOR_NOTE_PREFIX} ${signals.note}`;
  const owner = str(a.ownerName);
  const email = str(a.contactEmail);
  const url = str(a.contactUrl);
  if (owner) signals.ownerName = owner;
  if (email) signals.contactEmail = email;
  if (url) signals.contactUrl = url;
  return signals;
}

const SYSTEM = `You judge whether a website could become an affiliate partner for a product.
You get the text of up to three of its pages. Report only what the text shows:
- hasIdentifiableOwner: a named person or company runs it. ownerName: that name, copied exactly.
- contactEmail / contactUrl: a public contact address or contact page URL, copied exactly from the text. Omit if not present.
- recommendsProducts: it reviews, compares or recommends products.
- usesAffiliateLinks: it uses affiliate or referral links.
- disclosesAffiliation: it states that it earns commissions.
- sellsOwnProduct: the site's owner makes and sells its own product that competes in this category (even if the site also publishes comparisons).
  Consulting, setup, hosting or other services around other vendors' products do not count; a reviewer or blogger is false.
- note: one sentence on what the pages show.
Never invent a name, address or link.`;

function partnerPrompt(profile: ProductProfile, domain: string, pages: FetchedPage[]): string {
  const body = pages.map((p) => `--- ${p.url}${p.title ? ` (${p.title})` : ''}\n${p.content}`).join('\n\n');
  return `Product category: ${profile.category}
Source: ${domain}

${body}

Answer with {"hasIdentifiableOwner":false,"ownerName":"","contactEmail":"","contactUrl":"","recommendsProducts":false,"usesAffiliateLinks":false,"disclosesAffiliation":false,"sellsOwnProduct":false,"note":""}.`;
}

export const inspectPartners: InspectPartnersFn = async (profile, candidates, onProgress) => {
  const result = new Map<string, PartnerResult>();
  const total = candidates.length;
  let done = 0;
  onProgress?.({ done, total, label: `Reading pages of ${total} partner candidates` });

  const plan = candidates.map((c) => ({ c, urls: pagesToFetch(c) }));
  const fetched = await fetchPages([...new Set(plan.flatMap((p) => p.urls))], { maxChars: MAX_CHARS });
  const byUrl = new Map(fetched.filter(Boolean).map((p) => [p.url, p]));

  await Promise.all(
    plan.map(async ({ c, urls }) => {
      const pages = urls.map((u) => byUrl.get(u)).filter((p): p is FetchedPage => Boolean(p));
      const read = pages.filter((p) => p.ok && p.content.trim());
      let signals: PartnerSignals;

      if (!read.length) {
        const why = pages.map((p) => p.error).filter(Boolean)[0] ?? 'no content';
        signals = emptySignals(`Could not read any of ${urls.length} page(s): ${why}.`);
      } else if (!llmConfigured()) {
        signals = emptySignals(`Read ${read.length} page(s) but no ANTHROPIC_API_KEY is configured to judge them.`);
      } else {
        try {
          const answer = await askJson<unknown>({ system: SYSTEM, prompt: partnerPrompt(profile, c.domain, read), maxTokens: 800 });
          const text = read.map((p) => `${p.url}\n${p.content}`).join('\n');
          signals = keepOnlyFoundContacts(parsePartnerSignals(answer), text);
        } catch (e) {
          signals = emptySignals(`Read ${read.length} page(s) but the judgment failed: ${(e as Error).message.slice(0, 120)}.`);
        }
      }

      result.set(c.domain, { partnerFit: partnerFitFrom(signals), inspected: true, signals });
      done++;
      onProgress?.({ done, total, label: `Inspected ${c.domain}` });
    }),
  );
  return result;
};
