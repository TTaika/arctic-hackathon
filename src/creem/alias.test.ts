import { describe, expect, it } from 'vitest';
import { inboxAlias, isInboxAlias } from './alias.ts';

const INBOX = 'team@x.com';

describe('inboxAlias', () => {
  it('builds a plus-address from the inbox and the domain', () => {
    expect(inboxAlias('example.org', INBOX)).toBe('team+example-org@x.com');
    expect(inboxAlias('Blog.Example.co.uk', INBOX)).toBe('team+blog-example-co-uk@x.com');
  });

  it('drops an existing plus tag of the inbox', () => {
    expect(inboxAlias('a.com', 'team+demo@x.com')).toBe('team+a-com@x.com');
  });

  it('throws without an inbox or with an unusable domain', () => {
    expect(() => inboxAlias('a.com', '')).toThrow(/INVITE_INBOX/);
    expect(() => inboxAlias('a.com', 'not-an-email')).toThrow(/not an email/);
    expect(() => inboxAlias('...', INBOX)).toThrow(/cannot build/);
  });
});

describe('isInboxAlias', () => {
  it('round-trips: every alias built is recognised', () => {
    for (const d of ['example.org', 'news.ycombinator.com', 'a-b.io']) {
      expect(isInboxAlias(inboxAlias(d, INBOX), INBOX)).toBe(true);
    }
  });

  it('is case-insensitive on the host and base', () => {
    expect(isInboxAlias('Team+example-org@X.com', INBOX)).toBe(true);
  });

  it('rejects the bare inbox, other hosts, other users and real contacts', () => {
    expect(isInboxAlias('team@x.com', INBOX)).toBe(false);
    expect(isInboxAlias('team+a@y.com', INBOX)).toBe(false);
    expect(isInboxAlias('other+a@x.com', INBOX)).toBe(false);
    expect(isInboxAlias('owner@example.org', INBOX)).toBe(false);
    expect(isInboxAlias('team+@x.com', INBOX)).toBe(false);
    expect(isInboxAlias('team+a b@x.com', INBOX)).toBe(false);
    expect(isInboxAlias('', INBOX)).toBe(false);
    expect(isInboxAlias('team+a@x.com', '')).toBe(false);
  });
});
