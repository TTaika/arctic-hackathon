import { describe, expect, it } from 'vitest';
import type { ProductProfile } from '../../shared/types.ts';
import type { AskOptions } from '../../shared/llm.ts';
import type { Aggregate } from './internal.ts';
import { classifyByRules, COMPANY_BLOG_REASON, COPY_REASON, makeClassifier, ownsDomain, parseClassification, salvageJson } from './classify.ts';

const profile: ProductProfile = {
  name: 'Plausible',
  domain: 'plausible.io',
  oneLiner: 'Privacy-friendly analytics',
  category: 'privacy-friendly web analytics',
  audience: 'site owners',
  useCases: [],
  competitors: [
    { name: 'Fathom', domain: 'usefathom.com' },
    { name: 'Google Analytics', domain: '' },
  ],
  ownedDomains: ['github.com/plausible', 'plausible.substack.com'],
};

describe('ownsDomain', () => {
  it('matches subdomains of a plain domain', () => {
    expect(ownsDomain('docs.plausible.io', 'plausible.io')).toBe(true);
    expect(ownsDomain('plausible.io', 'plausible.io')).toBe(true);
  });
  it('does not let platform publishers match each other', () => {
    expect(ownsDomain('github.com/other', 'github.com/plausible')).toBe(false);
    expect(ownsDomain('jane.substack.com', 'plausible.substack.com')).toBe(false);
    expect(ownsDomain('reddit.com/r/saas', 'reddit.com')).toBe(false);
  });
});

describe('classifyByRules', () => {
  it('marks owned domains and owned profiles', () => {
    expect(classifyByRules(profile, 'docs.plausible.io')?.class).toBe('owned');
    expect(classifyByRules(profile, 'github.com/plausible')?.class).toBe('owned');
    expect(classifyByRules(profile, 'plausible.substack.com')?.decidedBy).toBe('rule');
  });
  it('marks competitors out of reach', () => {
    const c = classifyByRules(profile, 'usefathom.com');
    expect(c?.class).toBe('out-of-reach');
    expect(c?.mentionsCompetitors).toEqual(['Fathom']);
  });
  it('marks big platforms out of reach but not publishers on them', () => {
    expect(classifyByRules(profile, 'wikipedia.org')?.class).toBe('out-of-reach');
    expect(classifyByRules(profile, 'support.google.com')?.class).toBe('out-of-reach');
    expect(classifyByRules(profile, 'reddit.com/r/selfhosted')).toBeNull();
    expect(classifyByRules(profile, 'github.com/someone')).toBeNull();
  });
  it('leaves ordinary sources to the LLM', () => {
    expect(classifyByRules(profile, 'privacyguides.org')).toBeNull();
  });
});

describe('parseClassification', () => {
  const domains = ['a.com', 'b.com', 'c.com', 'd.com'];
  const answer = {
    results: [
      {
        domain: 'A.com',
        class: 'independent',
        classReason: 'A blog reviewing analytics tools.',
        kind: 'blog',
        relevance: 1.7,
        mentionsCustomer: true,
        mentionsCompetitors: ['fathom', 'Matomo', 3],
      },
      { domain: 'b.com', class: 'partner', classReason: 'x', kind: 'blog', relevance: 0.5 },
      { domain: 'c.com', class: 'out-of-reach', classReason: 'Another vendor.', kind: 'weird', relevance: 'high' },
    ],
  };
  const parsed = parseClassification(answer, domains, ['Fathom', 'Google Analytics']);

  it('accepts a valid entry and clamps and filters its fields', () => {
    expect(parsed.get('a.com')).toEqual({
      class: 'independent',
      classReason: 'A blog reviewing analytics tools.',
      kind: 'blog',
      relevance: 1,
      mentionsCustomer: true,
      mentionsCompetitors: ['Fathom'],
      decidedBy: 'llm',
    });
  });
  it('falls back on an invalid class', () => {
    expect(parsed.get('b.com')?.decidedBy).toBe('fallback');
  });
  it('coerces a bad kind and relevance but keeps a valid class', () => {
    const c = parsed.get('c.com');
    expect(c?.decidedBy).toBe('llm');
    expect(c?.kind).toBe('other');
    expect(c?.relevance).toBe(0);
  });
  it('falls back for a missing domain with an honest reason', () => {
    const d = parsed.get('d.com');
    expect(d?.decidedBy).toBe('fallback');
    expect(d?.classReason).toMatch(/missing/);
  });
  it('survives garbage', () => {
    const g = parseClassification('nonsense', ['x.com'], []);
    expect(g.get('x.com')?.decidedBy).toBe('fallback');
    const arr = parseClassification([{ domain: 'x.com', class: 'independent', classReason: 'A blog.' }], ['x.com'], []);
    expect(arr.get('x.com')?.class).toBe('independent');
  });
  it('applies the vendor rules from the yes/no facts, whatever class the model picked', () => {
    const answer = [
      // Rule 1: sells in the category.
      { domain: 'rival.io', class: 'independent', classReason: 'Scheduling tool.', kind: 'blog', sellsOwnProduct: true, sellsInCategory: true, discussesCategory: true },
      // Rule 2: sells something else, reviews the category.
      { domain: 'prospeo.io', class: 'out-of-reach', classReason: 'Compares SavvyCal and Calendly.', kind: 'blog', sellsOwnProduct: true, sellsInCategory: false, discussesCategory: true },
      // Rule 3: sells something else, off topic.
      { domain: 'quo.com', class: 'independent', classReason: 'Phone system post on no-shows.', kind: 'vendor', sellsOwnProduct: true, sellsInCategory: false, discussesCategory: false },
      // Rule 4: a directory.
      { domain: 'softwarefinder.com', class: 'out-of-reach', classReason: 'Software directory.', kind: 'directory', sellsOwnProduct: true, sellsInCategory: false, discussesCategory: true },
    ];
    const p = parseClassification(answer, answer.map((a) => a.domain), []);
    expect(p.get('rival.io')).toMatchObject({ class: 'out-of-reach', kind: 'vendor' });
    expect(p.get('prospeo.io')).toMatchObject({ class: 'independent', kind: 'vendor' });
    expect(p.get('prospeo.io')?.classReason.startsWith(COMPANY_BLOG_REASON)).toBe(true);
    expect(p.get('quo.com')).toMatchObject({ class: 'out-of-reach', kind: 'vendor' });
    expect(p.get('quo.com')?.classReason).toMatch(/^Off-topic company page/);
    expect(p.get('softwarefinder.com')).toMatchObject({ class: 'independent', kind: 'directory' });
  });
  it('never lets the model mark a source owned: a mirror or proxy is an out-of-reach copy', () => {
    const answer = [
      { domain: 'sqlc.dev', class: 'owned', classReason: 'Served through a proxy of the Plausible docs.', kind: 'docs' },
      { domain: 'supportpages.io', class: 'owned', classReason: 'Hosted on its support subdomain.' },
    ];
    const m = parseClassification(answer, ['sqlc.dev', 'supportpages.io'], []);
    for (const d of ['sqlc.dev', 'supportpages.io']) {
      expect(m.get(d)?.class).toBe('out-of-reach');
      expect(m.get(d)?.classReason).toContain(COPY_REASON);
      expect(m.get(d)?.decidedBy).toBe('llm');
    }
    expect(m.get('sqlc.dev')?.classReason).toContain('proxy of the Plausible docs');
    // Only profile.ownedDomains makes a source owned.
    expect(classifyByRules(profile, 'sqlc.dev')).toBeNull();
  });
});

describe('salvageJson', () => {
  const entry = (d: string) => `{"domain":"${d}","class":"independent","classReason":"A blog.","mentionsCompetitors":["Fathom"]}`;
  it('parses a whole answer as is', () => {
    expect(salvageJson(`{"results":[${entry('a.com')}]}`)).toEqual({ results: [JSON.parse(entry('a.com'))] });
  });
  it('keeps the complete entries of an answer cut off mid-entry', () => {
    const cut = `{"results":[${entry('a.com')},${entry('b.com')},{"domain":"c.com","class":"indep`;
    const out = salvageJson(cut) as { results: { domain: string }[] };
    expect(out.results.map((r) => r.domain)).toEqual(['a.com', 'b.com']);
  });
  it('throws when nothing complete is left', () => {
    expect(() => salvageJson('{"results":[{"domain":"a.com","cla')).toThrow();
    expect(() => salvageJson('no json here')).toThrow();
  });
});

describe('makeClassifier split and retry', () => {
  const agg = (domain: string) => ({ domain, samples: [], evidence: [], topPages: [] }) as unknown as Aggregate;
  const domainsIn = (prompt: string) => [...prompt.matchAll(/"domain": "([^"]+)"/g)].map((m) => m[1]);
  const answerFor = (domains: string[]) =>
    JSON.stringify({ results: domains.map((d) => ({ domain: d, class: 'independent', classReason: `About ${d}.`, kind: 'blog', relevance: 0.5 })) });
  const names = ['a.com', 'b.com', 'c.com', 'd.com', 'e.com'];

  function fake(answer: (domains: string[], prompt: string) => string) {
    const prompts: string[] = [];
    const ask = async (opts: AskOptions) => {
      prompts.push(opts.prompt);
      return answer(domainsIn(opts.prompt), opts.prompt);
    };
    return { ask, prompts };
  }

  it('asks again only for the entries a cut-off answer lost', async () => {
    const { ask, prompts } = fake((ds) => (ds.length > 2 ? answerFor(ds).slice(0, answerFor(ds).indexOf(`{"domain":"${ds[2]}"`) + 20) : answerFor(ds)));
    const classify = makeClassifier({ ask, configured: () => true });
    const out = await classify(profile, names.map(agg));
    expect([...out.values()].every((c) => c.decidedBy === 'llm')).toBe(true);
    expect(prompts.map((p) => domainsIn(p))).toEqual([names, ['c.com', 'd.com', 'e.com'], ['e.com']]);
  });

  it('splits a batch whose answer is unusable down to single domains', async () => {
    const { ask, prompts } = fake((ds) => (ds.length > 1 ? '{"results":[{"domain":' : answerFor(ds)));
    const progress: number[] = [];
    const classify = makeClassifier({ ask, configured: () => true });
    const out = await classify(profile, names.map(agg), (p) => progress.push(p.done));
    expect(out.size).toBe(5);
    expect([...out.values()].every((c) => c.decidedBy === 'llm')).toBe(true);
    expect(prompts.every((p) => !/Retry/.test(p))).toBe(true);
    expect(progress.at(-1)).toBe(5);
  });

  it('retries a single domain with a changed prompt, then falls back without throwing', async () => {
    const { ask, prompts } = fake(() => 'Sorry, I cannot help with that.');
    const classify = makeClassifier({ ask, configured: () => true });
    const out = await classify(profile, [agg('a.com')]);
    expect(prompts).toHaveLength(2);
    expect(prompts[0]).not.toBe(prompts[1]); // the answer cache would replay a repeated prompt
    expect(out.get('a.com')?.decidedBy).toBe('fallback');
    expect(out.get('a.com')?.classReason).toMatch(/could not be parsed/);
  });

  it('does not split when the call itself fails', async () => {
    const prompts: string[] = [];
    const ask = async (opts: AskOptions) => {
      prompts.push(opts.prompt);
      throw new Error('overloaded');
    };
    const out = await makeClassifier({ ask, configured: () => true, batchSize: 10 })(profile, names.map(agg));
    expect(prompts).toHaveLength(1);
    expect(out.get('c.com')?.classReason).toMatch(/call failed: overloaded/);
  });

  it('keeps rule decisions and asks nothing without a key', async () => {
    const { ask, prompts } = fake(answerFor);
    const out = await makeClassifier({ ask, configured: () => false })(profile, [agg('plausible.io'), agg('a.com')]);
    expect(prompts).toHaveLength(0);
    expect(out.get('plausible.io')?.decidedBy).toBe('rule');
    expect(out.get('a.com')?.decidedBy).toBe('fallback');
  });
});
