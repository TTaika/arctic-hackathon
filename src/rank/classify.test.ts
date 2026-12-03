import { describe, expect, it } from 'vitest';
import type { ProductProfile } from '../../shared/types.ts';
import { classifyByRules, ownsDomain, parseClassification } from './classify.ts';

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
    const arr = parseClassification([{ domain: 'x.com', class: 'owned', classReason: 'Its own.' }], ['x.com'], []);
    expect(arr.get('x.com')?.class).toBe('owned');
  });
});
