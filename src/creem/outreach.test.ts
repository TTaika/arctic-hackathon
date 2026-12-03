import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ProductProfile, RankedSource } from '../../shared/types.ts';

const m = vi.hoisted(() => ({ askJson: vi.fn(), llmConfigured: vi.fn() }));
vi.mock('../../shared/llm.ts', () => ({ askJson: m.askJson, llmConfigured: m.llmConfigured }));

const { DISCLOSURE, MAX_INTRO_WORDS, MAX_WORDS, buildPrompt, draftOutreach, finalizeBody, introSentence, wordCount } =
  await import('./outreach.ts');

const profile: ProductProfile = {
  name: 'Tallyfox',
  domain: 'tallyfox.io',
  oneLiner: 'privacy-friendly web analytics for small teams',
  category: 'privacy-friendly web analytics',
  audience: 'small SaaS teams',
  useCases: ['GDPR-compliant analytics'],
  competitors: [],
  ownedDomains: ['tallyfox.io'],
};

function source(over: Partial<RankedSource> = {}): RankedSource {
  return {
    domain: 'indiestack.blog',
    class: 'independent',
    classReason: 'independent blog',
    kind: 'blog',
    score: 72,
    breakdown: [],
    reasons: ['It appeared in 9 of 24 buyer searches over 12 months.', 'It ranks near the top for comparison queries.'],
    evidence: [
      { queryId: 'q01', queryText: 'best GDPR analytics tool', asOf: '2026-03-01T00:00:00Z', rank: 2, url: 'https://indiestack.blog/a', title: 'A' },
      { queryId: 'q01', queryText: 'best GDPR analytics tool', asOf: '2026-04-01T00:00:00Z', rank: 3, url: 'https://indiestack.blog/a', title: 'A' },
      { queryId: 'q07', queryText: 'google analytics alternative', asOf: '2026-06-01', rank: 4, url: 'https://indiestack.blog/b', title: 'B' },
    ],
    topPages: [],
    metrics: {
      appearances: 9, reach: 0.4, queriesHit: 5, avgRank: 3, bestRank: 2, position: 0.8, persistence: 0.6,
      trend: 'steady', timeline: [], firstSeen: '2026-01-01', lastSeen: '2026-11-01', relevance: 0.9,
      mentionsCustomer: false, mentionsCompetitors: [], partnerFit: 0.8,
      partnerSignals: {
        hasIdentifiableOwner: true, ownerName: 'Maija Virtanen', recommendsProducts: true,
        usesAffiliateLinks: true, disclosesAffiliation: true, note: 'Runs tool roundups.',
      },
    },
    offer: { tier: 'gold', commissionPct: 30, reasoning: 'High reach and steady presence.' },
    ...over,
  } as RankedSource;
}

beforeEach(() => {
  m.askJson.mockReset();
  m.llmConfigured.mockReset();
});

describe('buildPrompt', () => {
  it('carries the disclosure rule, CREEM and the evidence', () => {
    const p = buildPrompt(profile, source());
    expect(p).toMatch(/disclose the commission/i);
    expect(p).toContain('CREEM');
    expect(p).toContain('best GDPR analytics tool');
    expect(p).toContain('2026-03-01');
    expect(p).toContain('google analytics alternative');
    expect(p).toMatch(/never ask for a positive review/i);
    expect(p).toContain('Maija Virtanen');
    expect(p).toContain('30%');
  });

  it('says no rate claim without an offer', () => {
    const p = buildPrompt(profile, source({ offer: undefined }));
    expect(p).toMatch(/no claim about a commission rate/i);
    expect(p).not.toContain('30%');
  });
});

describe('draftOutreach with the LLM', () => {
  it('sends the prompt and returns the answer with domain from the source', async () => {
    m.llmConfigured.mockReturnValue(true);
    m.askJson.mockResolvedValue({ subject: 'Hello', body: `Hi. Runs on CREEM. ${DISCLOSURE}` });
    const o = await draftOutreach(profile, source());
    expect(m.askJson).toHaveBeenCalledOnce();
    const opts = m.askJson.mock.calls[0][0];
    expect(opts.prompt).toContain('best GDPR analytics tool');
    expect(o).toEqual({ domain: 'indiestack.blog', subject: 'Hello', body: `Hi. Runs on CREEM. ${DISCLOSURE}` });
  });

  it('trims a long body and appends a missing disclosure', async () => {
    m.llmConfigured.mockReturnValue(true);
    m.askJson.mockResolvedValue({ subject: 'S', body: 'word '.repeat(400) });
    const o = await draftOutreach(profile, source());
    expect(wordCount(o.body)).toBeLessThan(MAX_WORDS);
    expect(o.body).toContain(DISCLOSURE);
  });

  it('falls back to the template when the LLM throws', async () => {
    m.llmConfigured.mockReturnValue(true);
    m.askJson.mockRejectedValue(new Error('boom'));
    const o = await draftOutreach(profile, source());
    expect(o.body).toContain(DISCLOSURE);
    expect(o.body).toContain('CREEM');
    expect(o.domain).toBe('indiestack.blog');
  });

  it('falls back to the template when the answer has no body', async () => {
    m.llmConfigured.mockReturnValue(true);
    m.askJson.mockResolvedValue({ subject: 'S' });
    const o = await draftOutreach(profile, source());
    expect(o.body).toContain('CREEM');
  });
});

describe('draftOutreach template (no key)', () => {
  beforeEach(() => m.llmConfigured.mockReturnValue(false));

  it('is short, discloses, names CREEM and real evidence, asks for no review', async () => {
    const o = await draftOutreach(profile, source());
    expect(m.askJson).not.toHaveBeenCalled();
    expect(wordCount(o.body)).toBeLessThan(MAX_WORDS);
    expect(o.body).toContain(DISCLOSURE);
    expect(o.body).toContain('CREEM');
    expect(o.body).toContain('"best GDPR analytics tool" (as of 2026-03-01)');
    expect(o.body).toContain('Hi Maija Virtanen,');
    expect(o.body).toContain('30% commission');
    expect(o.body).not.toMatch(/review/i);
    expect(o.domain).toBe('indiestack.blog');
    expect(o.subject).toContain('Tallyfox');
  });

  it('stays under the limit with long reasons and offer reasoning', async () => {
    const long = 'This sentence is padding that keeps going on and on. '.repeat(20);
    const o = await draftOutreach(profile, source({
      reasons: [long],
      offer: { tier: 'silver', commissionPct: 20, reasoning: long },
    }));
    expect(wordCount(o.body)).toBeLessThan(MAX_WORDS);
    expect(o.body).toContain(DISCLOSURE);
    expect(o.body).toContain('CREEM');
  });

  it('survives a missing offer and missing partnerSignals', async () => {
    const s = source({ offer: undefined });
    s.metrics = { ...s.metrics, partnerSignals: undefined };
    const o = await draftOutreach(profile, s);
    expect(o.body).toMatch(/^Hello,/);
    expect(o.body).not.toMatch(/\d+%/);
    expect(o.body).toContain(DISCLOSURE);
  });

  it('survives empty evidence and reasons', async () => {
    const o = await draftOutreach(profile, source({ evidence: [], reasons: [] }));
    expect(o.body).toContain('indiestack.blog came up');
    expect(o.body).toContain(DISCLOSURE);
  });
});

describe('introSentence', () => {
  const verda = {
    name: 'Verda',
    oneLiner:
      'Verda is a European full-stack AI cloud that rents GPU instances, clusters and serverless inference to AI teams. It runs on renewable energy.',
  };

  it('names the product once when the one-liner starts with "<Name> is"', () => {
    const s = introSentence(verda);
    expect(s).toMatch(/^I work on Verda, a European full-stack AI cloud/);
    expect(s.match(/Verda/g)).toHaveLength(1);
    expect(wordCount(s)).toBeLessThanOrEqual(MAX_INTRO_WORDS);
    expect(s).toMatch(/[a-z]\.$/);
    expect(s).not.toContain('renewable');
  });

  it('keeps a one-liner that does not repeat the name', () => {
    expect(introSentence(profile)).toBe('I work on Tallyfox, privacy-friendly web analytics for small teams.');
  });

  it('turns "<Name> <verb>" into a which-clause', () => {
    expect(introSentence({ name: 'Verda', oneLiner: 'Verda rents GPU instances.' })).toBe(
      'I work on Verda, which rents GPU instances.',
    );
  });

  it('cuts a long one-liner at a clause boundary within the limit', () => {
    const s = introSentence({ name: 'Verda', oneLiner: `Verda is a cloud ${'with very many words '.repeat(10)}` });
    expect(wordCount(s)).toBeLessThanOrEqual(MAX_INTRO_WORDS);
    expect(s).not.toMatch(/\b(with|a|the)\.$/);
  });

  it('falls back to the name alone without a one-liner', () => {
    expect(introSentence({ name: 'Verda', oneLiner: '' })).toBe('I work on Verda.');
  });

  it('is what the template opens with', async () => {
    m.llmConfigured.mockReturnValue(false);
    const o = await draftOutreach({ ...profile, ...verda }, source());
    expect(o.body).toContain(introSentence(verda));
    expect(o.body).not.toContain('Verda, Verda');
  });

  it('goes into the LLM prompt with the once-only rule', () => {
    const p = buildPrompt({ ...profile, ...verda }, source());
    expect(p).toContain(introSentence(verda));
    expect(p).toMatch(/Introduce the product once/);
  });
});

describe('finalizeBody', () => {
  it('keeps a disclosing body that fits', () => {
    const body = `Short note on CREEM. ${DISCLOSURE}`;
    expect(finalizeBody(body)).toBe(body);
  });
});
