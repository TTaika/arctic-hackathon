import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Focus, ProductProfile, QueryIntent } from '../../shared/types.ts';

vi.mock('../../shared/llm.ts', () => ({ askJson: vi.fn() }));

import { askJson } from '../../shared/llm.ts';
import {
  generateQueries,
  INTENTS,
  maxNaming,
  namesProduct,
  planFocus,
  selectQueries,
  type RawQuery,
} from './queries.ts';

const askJsonMock = vi.mocked(askJson);

const profile: ProductProfile = {
  name: 'Plausible',
  domain: 'plausible.io',
  oneLiner: 'Privacy-friendly web analytics',
  category: 'privacy-friendly web analytics',
  audience: 'site owners',
  useCases: ['website traffic stats'],
  competitors: [{ name: 'Fathom', domain: 'usefathom.com' }],
  ownedDomains: ['plausible.io'],
};

const raw = (text: string, intent: string, topic = 't'): RawQuery => ({
  text,
  intent,
  topic,
  persona: 'developer',
  detail: 'short',
});

/** n unique non-naming queries per intent. */
function rawSet(perIntent: number): RawQuery[] {
  return INTENTS.flatMap((intent) =>
    Array.from({ length: perIntent }, (_, i) => raw(`${intent} analytics query ${i}`, intent)),
  );
}

const focus = (topics: Record<string, number>, intents: Partial<Record<QueryIntent, number>>): Focus => ({
  round: 2,
  topics,
  intents,
  sourceKinds: {},
  reasons: [],
  basedOn: [],
  testData: true,
});

describe('selectQueries', () => {
  it('drops empty and duplicate texts, case- and whitespace-insensitively', () => {
    const out = selectQueries(
      [
        raw('GDPR analytics tool', 'need'),
        raw('  gdpr   ANALYTICS tool ', 'need'),
        raw('   ', 'need'),
        { intent: 'need' },
        raw('cookie-free stats', 'category'),
      ],
      profile,
      10,
    );
    expect(out.map((q) => q.text)).toEqual(['GDPR analytics tool', 'cookie-free stats']);
  });

  it('drops invalid intents', () => {
    const out = selectQueries([raw('a b c', 'shopping'), raw('d e f', 'budget'), raw('g h i', '')], profile, 10);
    expect(out.map((q) => q.intent)).toEqual(['budget']);
  });

  it('sets namesProduct itself, ignoring the LLM', () => {
    const out = selectQueries(
      [
        { ...raw('fathom vs plausible pricing', 'comparison'), namesProduct: false } as RawQuery,
        { ...raw('cookie-free analytics EU', 'need'), namesProduct: true } as RawQuery,
      ],
      profile,
      10,
    );
    expect(out.map((q) => q.namesProduct)).toEqual([true, false]);
  });

  it('caps product-naming queries at about 15 %, keeping brand first', () => {
    const naming = [
      raw('plausible vs fathom', 'comparison'),
      raw('plausible vs matomo', 'comparison'),
      raw('plausible.io review', 'brand'),
      raw('Plausible pricing', 'brand'),
      raw('plausible vs umami', 'comparison'),
    ];
    const out = selectQueries([...naming, ...rawSet(4)], profile, 20);
    const named = out.filter((q) => q.namesProduct);
    expect(named).toHaveLength(maxNaming(20));
    expect(maxNaming(20)).toBe(3);
    expect(named.some((q) => q.intent === 'brand')).toBe(true);
    expect(out).toHaveLength(20);
  });

  it('assigns ids q01, q02, ... in final order', () => {
    const out = selectQueries(rawSet(2), profile, 12);
    expect(out.map((q) => q.id)).toEqual(Array.from({ length: 12 }, (_, i) => `q${String(i + 1).padStart(2, '0')}`));
  });

  it('keeps every intent covered when trimming', () => {
    // 10 "need" queries first, then one of each other intent: naive slicing would keep only "need".
    const input = [
      ...Array.from({ length: 10 }, (_, i) => raw(`need query ${i}`, 'need')),
      ...INTENTS.filter((i) => i !== 'need').map((i) => raw(`${i} only`, i)),
    ];
    const out = selectQueries(input, profile, 8);
    expect(out).toHaveLength(8);
    expect(new Set(out.map((q) => q.intent))).toEqual(new Set(INTENTS));
  });

  it('fills toward intent targets', () => {
    // Without targets the 7 extra slots go to the earliest queries ("need"); with them, to budget.
    const out = selectQueries(rawSet(5), profile, 14, { budget: 4 });
    expect(out.filter((q) => q.intent === 'budget')).toHaveLength(4);
  });
});

describe('namesProduct', () => {
  it('matches name or domain case-insensitively, on word boundaries', () => {
    expect(namesProduct('PLAUSIBLE analytics', profile)).toBe(true);
    expect(namesProduct('see plausible.io docs', profile)).toBe(true);
    expect(namesProduct('implausible numbers', profile)).toBe(false);
  });
});

describe('planFocus', () => {
  it('spreads intents evenly without a focus', () => {
    const plan = planFocus(21);
    expect(Object.values(plan.intents)).toEqual(INTENTS.map(() => 3));
    expect(plan.topics).toEqual({});
    expect(plan.exploration).toBe(21);
  });

  it('stays even when every weight is neutral or below 1', () => {
    const plan = planFocus(14, focus({ pricing: 1, setup: 0.5 }, { budget: 1 }));
    expect(Object.values(plan.intents)).toEqual(INTENTS.map(() => 2));
    expect(plan.topics).toEqual({});
  });

  it('keeps at least 30 % for exploration', () => {
    for (const count of [5, 10, 24, 37]) {
      const plan = planFocus(count, focus({ 'GDPR compliance': 3, pricing: 2 }, { alternative: 4 }));
      const sum = (r: Record<string, number>) => Object.values(r).reduce((a, b) => a + b, 0);
      expect(sum(plan.intents)).toBe(count);
      expect(plan.exploration).toBeGreaterThanOrEqual(count * 0.3);
      // Focused topics take at most 70 %.
      expect(sum(plan.topics)).toBeLessThanOrEqual(count * 0.7);
      expect(plan.freeTopics).toBeGreaterThanOrEqual(count * 0.3);
      // Every intent still gets exploration when count allows.
      if (count >= 24) for (const i of INTENTS) expect(plan.intents[i]).toBeGreaterThan(0);
    }
  });

  it('weights boosted topics and intents by weight above 1, labels verbatim', () => {
    const plan = planFocus(24, focus({ 'GDPR compliance': 3, pricing: 2, setup: 1 }, { alternative: 2 }));
    expect(Object.keys(plan.topics)).toEqual(['GDPR compliance', 'pricing']);
    expect(plan.topics['GDPR compliance']).toBeGreaterThan(plan.topics.pricing);
    expect(plan.intents.alternative).toBeGreaterThan(plan.intents.need);
  });

  it('caps brand at the naming cap even when the focus boosts it, and gives the overflow away', () => {
    const plain = planFocus(24);
    const plan = planFocus(24, focus({}, { brand: 2.2, comparison: 1.6 }));
    expect(plan.intents.brand).toBeLessThanOrEqual(4);
    expect(plan.intents.brand).toBe(maxNaming(24));
    expect(plan.intents.comparison).toBeGreaterThan(plain.intents.comparison);
    expect(plan.intents.comparison).toBeGreaterThan(plan.intents.need);
    for (const i of INTENTS) expect(plan.intents[i]).toBeGreaterThan(0);
    expect(Object.values(plan.intents).reduce((a, b) => a + b, 0)).toBe(24);
    expect(plan.exploration).toBeGreaterThanOrEqual(24 * 0.3);
  });
});

describe('selectQueries brand cap', () => {
  it('counts brand-intent queries against the cap even when they misspell the name', () => {
    const brand = Array.from({ length: 11 }, (_, i) => raw(`plausable analytics review ${i}`, 'brand'));
    const out = selectQueries([...brand, ...rawSet(4)], profile, 24, { brand: 12 });
    expect(out.filter((q) => q.intent === 'brand').length).toBeLessThanOrEqual(maxNaming(24));
    expect(new Set(out.map((q) => q.intent))).toEqual(new Set(INTENTS));
  });
});

describe('generateQueries', () => {
  beforeEach(() => askJsonMock.mockReset());

  it('makes one call when enough survive', async () => {
    askJsonMock.mockResolvedValueOnce({ queries: rawSet(3) });
    const out = await generateQueries(profile, { count: 14 });
    expect(out).toHaveLength(14);
    expect(askJsonMock).toHaveBeenCalledTimes(1);
    expect(new Set(out.map((q) => q.intent)).size).toBe(7);
  });

  it('makes one more call for the gap, and does not pad if still short', async () => {
    askJsonMock
      .mockResolvedValueOnce({ queries: [raw('a b', 'need'), raw('a b', 'need')] })
      .mockResolvedValueOnce([raw('c d', 'budget'), raw('e f', 'bogus')]);
    const out = await generateQueries(profile, { count: 10 });
    expect(askJsonMock).toHaveBeenCalledTimes(2);
    expect(out.map((q) => q.text)).toEqual(['a b', 'c d']);
    expect(out.map((q) => q.id)).toEqual(['q01', 'q02']);
  });

  it('puts focus topic labels verbatim into the prompt', async () => {
    askJsonMock.mockResolvedValueOnce({ queries: rawSet(3) });
    await generateQueries(profile, { count: 14, focus: focus({ 'GDPR compliance': 3 }, {}) });
    expect(askJsonMock.mock.calls[0][0].prompt).toContain('"GDPR compliance"');
  });
});
