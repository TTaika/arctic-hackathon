// generateQueries: owned by hub-sim-w2.
// Simulates the many ways different buying agents phrase one need, as search-index queries.
import type { Focus, ProductProfile, QueryIntent, SimApi, SimQuery } from '../../shared/types.ts';
import { askJson } from '../../shared/llm.ts';

export const INTENTS: readonly QueryIntent[] = [
  'need',
  'use-case',
  'category',
  'comparison',
  'alternative',
  'budget',
  'brand',
];

/** Share of queries that must stay exploratory when a focus is given. */
export const MIN_EXPLORATION = 0.3;
/** Share of queries that may name the customer's product. */
export const MAX_NAMING_SHARE = 0.15;
/** Extra queries requested from the LLM so the clean-up can trim. */
const OVERSHOOT = 6;

const PERSONAS = [
  'solo founder',
  'small agency',
  'enterprise procurement agent',
  'developer',
  'nonprofit',
  'e-commerce shop owner',
  'marketing lead at a startup',
];

export interface FocusPlan {
  count: number;
  /** Queries left for exploration, spread over everything. At least 30 % when a focus is given. */
  exploration: number;
  /** Target number of queries per intent. Sums to `count`. */
  intents: Record<QueryIntent, number>;
  /** Target number of queries for each focused topic (weight above 1), labels verbatim. */
  topics: Record<string, number>;
  /** Queries whose topic the generator picks freely (new or existing topics). */
  freeTopics: number;
}

/**
 * Pure. Splits `count` into target counts per intent and per focused topic.
 * Without a focus (or with only neutral weights) the intents get an even spread.
 * With a focus, at most 70 % go to boosted topics/intents in proportion to (weight - 1);
 * the rest is exploration, spread evenly.
 */
export function planFocus(count: number, focus?: Focus): FocusPlan {
  const n = Math.max(0, Math.floor(count));
  const exploration = Math.ceil(n * MIN_EXPLORATION);
  const focused = n - exploration;

  const boostedIntents = boosted(focus?.intents ?? {});
  const boostedTopics = boosted(focus?.topics ?? {});

  let intents: Record<QueryIntent, number>;
  if (boostedIntents.length === 0) {
    intents = evenly(n, INTENTS);
  } else {
    const base = evenly(exploration, INTENTS);
    const extra = apportion(focused, boostedIntents);
    intents = Object.fromEntries(INTENTS.map((i) => [i, base[i] + (extra[i] ?? 0)])) as Record<QueryIntent, number>;
  }
  intents = capBrand(intents, n, focus?.intents ?? {});

  const topics = boostedTopics.length ? apportion(focused, boostedTopics) : {};
  const topicSum = Object.values(topics).reduce((a, b) => a + b, 0);

  const anyFocus = boostedIntents.length > 0 || boostedTopics.length > 0;
  return { count: n, exploration: anyFocus ? exploration : n, intents, topics, freeTopics: n - topicSum };
}

/**
 * Brand queries name the product, so they may never exceed the naming cap, focus or not.
 * The overflow goes to the other intents by their focus weight (1 when not boosted).
 * Then every intent gets at least one query when count allows, taken from the largest.
 */
function capBrand(
  intents: Record<QueryIntent, number>,
  n: number,
  weights: Partial<Record<QueryIntent, number>>,
): Record<QueryIntent, number> {
  const out = { ...intents };
  const cap = Math.min(n, maxNaming(n));
  const overflow = out.brand - cap;
  if (overflow > 0) {
    out.brand = cap;
    const others = INTENTS.filter((i) => i !== 'brand').map((i) => {
      const w = weights[i];
      return [i, Number.isFinite(w) && (w as number) > 1 ? (w as number) : 1] as [QueryIntent, number];
    });
    const share = apportion(overflow, others);
    for (const [i] of others) out[i] += share[i] ?? 0;
  }
  if (n >= INTENTS.length) {
    for (const i of INTENTS) {
      if (out[i] > 0) continue;
      const donor = INTENTS.filter((d) => d !== 'brand' || out.brand > 1).reduce((a, b) => (out[b] > out[a] ? b : a));
      out[donor] -= 1;
      out[i] = 1;
    }
  }
  return out;
}

function boosted<K extends string>(weights: Partial<Record<K, number>>): [K, number][] {
  return (Object.entries(weights) as [K, number][])
    .filter(([k, w]) => k.trim() && Number.isFinite(w) && w > 1)
    .map(([k, w]) => [k, w - 1]);
}

function evenly<K extends string>(n: number, keys: readonly K[]): Record<K, number> {
  return apportion(
    n,
    keys.map((k) => [k, 1] as [K, number]),
  ) as Record<K, number>;
}

/** Largest-remainder split of n by weight. Ties go to the earlier key. */
function apportion<K extends string>(n: number, weighted: [K, number][]): Record<string, number> {
  const total = weighted.reduce((a, [, w]) => a + w, 0);
  const out: Record<string, number> = {};
  if (!weighted.length || total <= 0) return out;
  const exact = weighted.map(([k, w]) => ({ k, v: (n * w) / total }));
  let left = n;
  for (const e of exact) {
    out[e.k] = Math.floor(e.v);
    left -= out[e.k];
  }
  const byRemainder = exact
    .map((e, i) => ({ ...e, i, r: e.v - Math.floor(e.v) }))
    .sort((a, b) => b.r - a.r || a.i - b.i);
  for (let j = 0; j < left; j++) out[byRemainder[j % byRemainder.length].k] += 1;
  return out;
}

// ---------- clean-up ----------

/** What the LLM is asked to return per query. Anything may be missing or wrong. */
export interface RawQuery {
  text?: unknown;
  intent?: unknown;
  topic?: unknown;
  persona?: unknown;
  budget?: unknown;
  detail?: unknown;
}

const normalizeText = (s: string) => s.replace(/\s+/g, ' ').trim();
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** True when the text names the product or its domain, case-insensitive, never trusting the LLM. */
export function namesProduct(text: string, profile: Pick<ProductProfile, 'name' | 'domain'>): boolean {
  const t = text.toLowerCase();
  const domain = profile.domain.trim().toLowerCase();
  if (domain && t.includes(domain)) return true;
  const name = profile.name.trim().toLowerCase();
  if (!name) return false;
  // Word boundaries so "Notion" does not match "notional".
  return new RegExp(`(^|[^\\p{L}\\p{N}])${escapeRe(name)}($|[^\\p{L}\\p{N}])`, 'u').test(t);
}

export function maxNaming(count: number): number {
  return Math.max(1, Math.floor(count * MAX_NAMING_SHARE));
}

/**
 * Pure. Turns raw LLM output into at most `count` valid, unique queries:
 * drops empty, duplicate and invalid-intent items, sets namesProduct, enforces the naming cap,
 * trims while keeping every intent covered, and assigns ids q01, q02, ... in final order.
 */
export function selectQueries(
  raw: RawQuery[],
  profile: Pick<ProductProfile, 'name' | 'domain'>,
  count: number,
  intentTargets?: Partial<Record<QueryIntent, number>>,
): SimQuery[] {
  if (count <= 0) return [];
  const seen = new Set<string>();
  const valid: Omit<SimQuery, 'id'>[] = [];
  for (const r of raw) {
    if (!r || typeof r !== 'object') continue;
    const text = typeof r.text === 'string' ? normalizeText(r.text) : '';
    if (!text) continue;
    const key = text.toLowerCase();
    if (seen.has(key)) continue;
    const intent = typeof r.intent === 'string' ? (r.intent.trim().toLowerCase() as QueryIntent) : undefined;
    if (!intent || !INTENTS.includes(intent)) continue;
    seen.add(key);
    const topic = typeof r.topic === 'string' && r.topic.trim() ? normalizeText(r.topic) : 'general';
    const persona = typeof r.persona === 'string' && r.persona.trim() ? normalizeText(r.persona) : 'buyer';
    const budget = typeof r.budget === 'string' && r.budget.trim() ? normalizeText(r.budget) : undefined;
    const detail =
      r.detail === 'short' || r.detail === 'detailed' ? r.detail : text.split(' ').length > 8 ? 'detailed' : 'short';
    valid.push({
      text,
      intent,
      topic,
      persona,
      ...(budget ? { budget } : {}),
      detail,
      namesProduct: namesProduct(text, profile),
    });
  }

  // Naming cap: keep at most maxNaming(count), picking across intents (brand first) before repeats.
  // Brand-intent queries count too, even when they misspell the name (e.g. "savvy cal").
  const cap = maxNaming(count);
  const naming = valid.filter((q) => q.namesProduct || q.intent === 'brand');
  const keepNaming = new Set(roundRobin(naming, ['brand', ...INTENTS.filter((i) => i !== 'brand')]).slice(0, cap));
  const capped = valid.filter((q) => !naming.includes(q) || keepNaming.has(q));

  // Trim: one per intent first, then fill toward the targets, then the rest in original order.
  const chosen = new Set<(typeof capped)[number]>();
  for (const intent of INTENTS) {
    if (chosen.size >= count) break;
    const first = capped.find((q) => q.intent === intent);
    if (first) chosen.add(first);
  }
  if (intentTargets) {
    for (const intent of INTENTS) {
      let have = [...chosen].filter((q) => q.intent === intent).length;
      for (const q of capped) {
        if (chosen.size >= count || have >= (intentTargets[intent] ?? 0)) break;
        if (q.intent === intent && !chosen.has(q)) {
          chosen.add(q);
          have++;
        }
      }
    }
  }
  for (const q of capped) {
    if (chosen.size >= count) break;
    chosen.add(q);
  }

  return capped
    .filter((q) => chosen.has(q))
    .map((q, i) => ({ id: `q${String(i + 1).padStart(2, '0')}`, ...q }));
}

function roundRobin<T extends { intent: QueryIntent }>(items: T[], order: QueryIntent[]): T[] {
  const queues = order.map((i) => items.filter((q) => q.intent === i));
  const out: T[] = [];
  while (queues.some((q) => q.length)) for (const q of queues) if (q.length) out.push(q.shift()!);
  return out;
}

// ---------- prompts ----------

const SYSTEM = `You simulate AI buying agents (shopping assistants, procurement agents, research agents) that query a web search index on behalf of different buyers.
Agents write terse, keyword-dense search queries packed with constraints, never chatty sentences.
Good: "privacy-friendly google analytics alternative GDPR no cookie banner EU hosting under 20 USD/month"
Bad: "hi, can you help me find a good analytics tool?"`;

const SHAPE = `{"queries":[{"text":"...","intent":"need|use-case|category|comparison|alternative|budget|brand","topic":"short label","persona":"...","budget":"... or omit","detail":"short|detailed"}]}`;

function describeProfile(p: ProductProfile): string {
  return [
    `Product: ${p.name} (${p.domain})`,
    `What it is: ${p.oneLiner}`,
    `Category: ${p.category}`,
    `Audience: ${p.audience}`,
    p.priceHint ? `Price: ${p.priceHint}` : '',
    p.useCases.length ? `Use cases: ${p.useCases.join('; ')}` : '',
    p.competitors.length ? `Competitors: ${p.competitors.map((c) => `${c.name} (${c.domain})`).join(', ')}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

function buildPrompt(profile: ProductProfile, plan: FocusPlan, ask: number): string {
  const scale = ask / Math.max(1, plan.count);
  const intentLines = INTENTS.map((i) => `- ${i}: about ${Math.max(1, Math.round(plan.intents[i] * scale))}`).join('\n');
  const focusTopics = Object.entries(plan.topics);
  const topicBlock = focusTopics.length
    ? `Topics. Sales showed these topics matter. Use these labels verbatim and give them about this many queries:
${focusTopics.map(([t, c]) => `- "${t}": about ${Math.max(1, Math.round(c * scale))}`).join('\n')}
Spend the remaining ~${Math.round(plan.freeTopics * scale)} queries exploring other topics (new ones or the ones above), so there are 6 to 8 topics in all.`
    : `Topics: group related queries under one short topic label (2-4 words, e.g. "GDPR compliance", "pricing"). Use 6 to 8 topics in all.`;

  return `${describeProfile(profile)}

Write ${ask} different search queries that buying agents would send to a search index while looking for a product that meets this need.

Intents (how many of each):
${intentLines}
Intent meanings: need = the problem in plain terms; use-case = a concrete job to be done; category = the product category; comparison = X vs Y; alternative = alternatives to a named competitor; budget = price-constrained; brand = asks about ${profile.name} by name.

${topicBlock}

Rules:
- Vary the persona across: ${PERSONAS.join(', ')}. Name the persona in "persona".
- Vary budgets (free, under 10 USD/month, under 50 USD/month, enterprise contract, ...). Put it in "budget" when the query has one.
- Mix "short" queries (3-6 words) and "detailed" queries (10-20 words with several constraints).
- Only brand queries and a few comparison queries may contain "${profile.name}" or "${profile.domain}". At most ${maxNaming(ask)} queries may name it. All others describe the need without the product name; competitor names are fine.
- No duplicates, no questions addressed to a person, no filler words.

Answer with this exact JSON shape:
${SHAPE}`;
}

function buildGapPrompt(profile: ProductProfile, have: SimQuery[], need: number, namingLeft: number): string {
  const missing = INTENTS.filter((i) => !have.some((q) => q.intent === i));
  return `${describeProfile(profile)}

These buying-agent search queries already exist:
${have.map((q) => `- [${q.intent} / ${q.topic}] ${q.text}`).join('\n')}

Write ${need} more, different from all of the above.${missing.length ? ` Cover these intents first: ${missing.join(', ')}.` : ''}
Reuse the existing topic labels where they fit. ${
    namingLeft > 0
      ? `At most ${namingLeft} may contain "${profile.name}" or "${profile.domain}".`
      : `None may contain "${profile.name}" or "${profile.domain}".`
  }
Intent is one of: ${INTENTS.join(', ')}. Keep the terse, keyword-dense style of a search agent.

Answer with this exact JSON shape:
${SHAPE}`;
}

async function ask(prompt: string): Promise<RawQuery[]> {
  const res = await askJson<{ queries?: unknown } | unknown[]>({ system: SYSTEM, prompt, maxTokens: 8000 });
  const list = Array.isArray(res) ? res : (res as { queries?: unknown })?.queries;
  return Array.isArray(list) ? (list as RawQuery[]) : [];
}

export const generateQueries: SimApi['generateQueries'] = async (profile, opts) => {
  const count = Math.max(0, Math.floor(opts.count));
  if (count === 0) return [];
  const plan = planFocus(count, opts.focus);

  const raw = await ask(buildPrompt(profile, plan, count + OVERSHOOT));
  let result = selectQueries(raw, profile, count, plan.intents);

  if (result.length < count) {
    const namingLeft = maxNaming(count) - result.filter((q) => q.namesProduct).length;
    const more = await ask(buildGapPrompt(profile, result, count - result.length + 4, namingLeft));
    result = selectQueries([...raw, ...more], profile, count, plan.intents);
  }
  // Still short: return what is real, never pad.
  return result;
};
