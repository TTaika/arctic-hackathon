import { describe, expect, it } from 'vitest';
import { domainOf, sameSite } from '../shared/domains.ts';
import { extractJson } from '../shared/llm.ts';
import { inviteAddress, snapshotDates } from '../src/main.ts';

describe('domainOf', () => {
  it('normalizes ordinary sites to the registrable domain', () => {
    expect(domainOf('https://www.Example.com/a/b?x=1')).toBe('example.com');
    expect(domainOf('https://docs.plausible.io/intro')).toBe('plausible.io');
    expect(domainOf('https://blog.site.co.uk/post')).toBe('site.co.uk');
  });
  it('keeps the publisher on publishing platforms', () => {
    expect(domainOf('https://jane.substack.com/p/x')).toBe('jane.substack.com');
    expect(domainOf('https://medium.com/@jane/post')).toBe('medium.com/@jane');
    expect(domainOf('https://www.reddit.com/r/SaaS/comments/1')).toBe('reddit.com/r/saas');
    expect(domainOf('https://github.com/acme/repo')).toBe('github.com/acme');
  });
  it('returns an empty string for junk', () => {
    expect(domainOf('not a url at all ::')).toBe('');
  });
});

describe('sameSite', () => {
  it('matches subdomains', () => {
    expect(sameSite('docs.plausible.io', 'plausible.io')).toBe(true);
    expect(sameSite('plausible.io', 'fathom.com')).toBe(false);
  });
});

describe('extractJson', () => {
  it('reads JSON inside fences and prose', () => {
    expect(extractJson<{ a: number }>('Here:\n```json\n{"a": 1}\n```')).toEqual({ a: 1 });
    expect(extractJson<number[]>('[1,2]')).toEqual([1, 2]);
  });
});

describe('main helpers', () => {
  it('builds ascending monthly dates that end today', () => {
    const d = snapshotDates(4, new Date('2026-12-03T10:00:00Z'));
    expect(d).toEqual(['2026-09-01', '2026-10-01', '2026-11-01', '2026-12-03']);
  });
  it('builds an invitation alias in our own inbox', () => {
    expect(inviteAddress('team@example.com', 'some-blog.co.uk')).toBe('team+some-blog-co-uk@example.com');
  });
});
