// draftOutreach: the personal message that goes with a CREEM affiliate invitation.
// A CREEM invite carries only a name and an address, so this text carries the rest:
// why we picked the source (real searches and dates), the offer, and the disclosure rule.
import { askJson, llmConfigured } from '../../shared/llm.ts';
import type { Outreach, ProductProfile, RankedSource, SourceEvidence } from '../../shared/types.ts';

export const MAX_WORDS = 150;

/** Appended when a draft lacks it. Never removed by trimming. */
export const DISCLOSURE =
  'If you join, please tell your readers clearly that you earn a commission on sales through your link.';

const RULES = [
  `Under ${MAX_WORDS} words in the body.`,
  'Plain and specific. No flattery, no hype, no exclamation marks.',
  'Say that the affiliate program runs on CREEM.',
  'Say that the partner must disclose the commission to their readers.',
  'Never ask for a positive review, and never ask for coverage presented as independent opinion.',
  'Invent no fact that is not in the input: no traffic numbers, no names, no rates that are not given.',
  'If no offer is given, make no claim about a commission rate.',
];

const SYSTEM =
  'You write short, honest outreach emails inviting a website to an affiliate program. ' +
  'You follow the rules exactly and use only facts from the input.';

/** Up to `n` evidence items with distinct queries, best rank first. */
export function pickEvidence(evidence: SourceEvidence[], n = 2): SourceEvidence[] {
  const seen = new Set<string>();
  const out: SourceEvidence[] = [];
  for (const e of [...evidence].sort((a, b) => a.rank - b.rank)) {
    const key = e.queryText.trim().toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(e);
    if (out.length >= n) break;
  }
  return out;
}

function day(asOf: string): string {
  return asOf.slice(0, 10);
}

export function wordCount(text: string): number {
  return text.match(/\S+/g)?.length ?? 0;
}

/** Keeps the first `n` words, preserving line breaks; cuts back to a sentence end when one is near. */
export function truncateWords(text: string, n: number): string {
  if (n <= 0) return '';
  const words = [...text.matchAll(/\S+/g)];
  if (words.length <= n) return text.trim();
  const last = words[n - 1];
  const cut = text.slice(0, (last.index ?? 0) + last[0].length);
  const sentenceEnd = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('.\n'), cut.lastIndexOf('? '), cut.lastIndexOf('?\n'));
  if (/[.?!]$/.test(cut)) return cut.trim();
  if (sentenceEnd > cut.length / 2) return cut.slice(0, sentenceEnd + 1).trim();
  return cut.trim();
}

export function hasDisclosure(body: string): boolean {
  return /disclos|tell your readers/i.test(body) && /commission/i.test(body);
}

/** Under MAX_WORDS words, and always carrying the disclosure sentence. */
export function finalizeBody(body: string): string {
  const limit = MAX_WORDS - 1;
  let text = truncateWords(body.trim(), limit);
  if (hasDisclosure(text)) return text;
  text = truncateWords(text, limit - wordCount(DISCLOSURE));
  return `${text}\n\n${DISCLOSURE}`;
}

function subjectFor(profile: ProductProfile, source: RankedSource): string {
  return `${profile.name} affiliate program: invitation for ${source.domain}`;
}

function sentence(s: string): string {
  const t = s.trim();
  return /[.?!]$/.test(t) ? t : `${t}.`;
}

/** The no-LLM draft. Built only from the input fields. */
export function templateOutreach(profile: ProductProfile, source: RankedSource): Outreach {
  const owner = source.metrics.partnerSignals?.ownerName?.trim();
  const picks = pickEvidence(source.evidence ?? []);
  const offer = source.offer;

  const greeting = owner ? `Hi ${owner},` : 'Hello,';
  const intro = sentence(`I work on ${profile.name}${profile.oneLiner ? `, ${profile.oneLiner.replace(/[.\s]+$/, '')}` : ''}`);
  const found = picks.length
    ? `${source.domain} came up when we ran buyer searches for ${profile.category}, for example ` +
      picks.map((e) => `"${e.queryText}" (as of ${day(e.asOf)})`).join(' and ') +
      '.'
    : `${source.domain} came up in our buyer searches for ${profile.category}.`;
  const reason = source.reasons?.[0] ? sentence(source.reasons[0]) : '';
  const program = 'We would like to invite you to our affiliate program. It runs on CREEM, which tracks referrals and pays the commissions.';
  const rate = offer ? `We propose the ${offer.tier} tier at ${offer.commissionPct}% commission.` : '';
  const rateWhy = offer?.reasoning ? sentence(offer.reasoning) : '';
  const honest = 'Write about the product only if it fits your readers, and in your own words.';
  const close = 'The CREEM invitation arrives in a separate email.';

  const build = (withReason: boolean, withRateWhy: boolean) =>
    [
      greeting,
      [intro, found, withReason ? reason : ''].filter(Boolean).join(' '),
      [program, rate, withRateWhy ? rateWhy : ''].filter(Boolean).join(' '),
      `${DISCLOSURE} ${honest}`,
      close,
    ].join('\n\n');

  // Drop the optional sentences, longest-lived last, until the draft fits.
  let body = build(true, true);
  if (wordCount(body) >= MAX_WORDS) body = build(false, true);
  if (wordCount(body) >= MAX_WORDS) body = build(false, false);

  return { domain: source.domain, subject: subjectFor(profile, source), body: finalizeBody(body) };
}

export function buildPrompt(profile: ProductProfile, source: RankedSource): string {
  const signals = source.metrics.partnerSignals;
  const evidence = pickEvidence(source.evidence ?? [], 5).map(
    (e) => `- query "${e.queryText}", as of ${day(e.asOf)}, rank ${e.rank}: ${e.title} (${e.url})`,
  );
  const offer = source.offer
    ? `tier ${source.offer.tier}, suggested commission ${source.offer.commissionPct}%. Why: ${source.offer.reasoning}`
    : 'none given. Make no claim about a commission rate.';
  return [
    'Write the personal message that goes with an invitation to our affiliate program.',
    'The invitation email itself carries only a name and an address; this message is the rest.',
    '',
    'Product:',
    `- name: ${profile.name}`,
    `- what it is: ${profile.oneLiner}`,
    `- category: ${profile.category}`,
    `- audience: ${profile.audience}`,
    '',
    `Recipient site: ${source.domain}`,
    signals?.ownerName ? `Owner name: ${signals.ownerName} (greet them by name)` : 'Owner name: unknown (use a neutral greeting)',
    signals?.note ? `What we saw on the site: ${signals.note}` : '',
    '',
    'Why we picked this site:',
    ...(source.reasons ?? []).map((r) => `- ${r}`),
    '',
    'Searches where the site appeared (name one or two of these, with the query text and the date):',
    ...(evidence.length ? evidence : ['- none recorded']),
    '',
    `Offer: ${offer}`,
    '',
    'Rules:',
    ...RULES.map((r) => `- ${r}`),
    '',
    'Answer as JSON: {"subject": string, "body": string}. The body is plain text, no markdown.',
  ]
    .filter((line, i, all) => line !== '' || all[i - 1] !== '')
    .join('\n');
}

export async function draftOutreach(profile: ProductProfile, source: RankedSource): Promise<Outreach> {
  if (!llmConfigured()) return templateOutreach(profile, source);
  try {
    const answer = await askJson<{ subject?: unknown; body?: unknown }>({
      system: SYSTEM,
      prompt: buildPrompt(profile, source),
      maxTokens: 1000,
    });
    if (typeof answer.body !== 'string' || !answer.body.trim()) throw new Error('LLM draft has no body');
    const subject =
      typeof answer.subject === 'string' && answer.subject.trim() ? answer.subject.trim() : subjectFor(profile, source);
    return { domain: source.domain, subject, body: finalizeBody(answer.body) };
  } catch {
    return templateOutreach(profile, source);
  }
}
