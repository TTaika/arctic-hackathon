import { describe, expect, it } from 'vitest';
import type { PartnerSignals } from '../../shared/types.ts';
import type { Aggregate } from './internal.ts';
import {
  isVendorOfOwnProduct,
  keepOnlyFoundContacts,
  occursWhole,
  pagesToFetch,
  parsePartnerSignals,
  partnerFitFrom,
  VENDOR_MAX_FIT,
} from './partner.ts';

const none: PartnerSignals = {
  hasIdentifiableOwner: false,
  recommendsProducts: false,
  usesAffiliateLinks: false,
  disclosesAffiliation: false,
  note: '',
};

describe('partnerFitFrom', () => {
  it('is 0 with no signals and 1 with all', () => {
    expect(partnerFitFrom(none)).toBe(0);
    expect(
      partnerFitFrom({
        ...none,
        hasIdentifiableOwner: true,
        contactEmail: 'a@b.com',
        recommendsProducts: true,
        usesAffiliateLinks: true,
        disclosesAffiliation: true,
      }),
    ).toBe(1);
  });
  it('weighs owner and recommendations above disclosure', () => {
    const owner = partnerFitFrom({ ...none, hasIdentifiableOwner: true });
    const disclosure = partnerFitFrom({ ...none, disclosesAffiliation: true });
    expect(owner).toBeGreaterThan(disclosure);
    expect(partnerFitFrom({ ...none, contactUrl: 'https://x.com/contact' })).toBeGreaterThan(0);
  });
});

describe('keepOnlyFoundContacts', () => {
  const text = 'Hi, I am Jane Doe. Write to hello@janedoe.dev or use https://janedoe.dev/contact-me.';
  it('keeps contacts that appear in the text', () => {
    const s = keepOnlyFoundContacts(
      { ...none, ownerName: 'Jane Doe', contactEmail: 'mailto:Hello@JaneDoe.dev', contactUrl: 'https://janedoe.dev/contact-me', note: 'ok' },
      text,
    );
    expect(s.contactEmail).toBe('Hello@JaneDoe.dev');
    expect(s.contactUrl).toBe('https://janedoe.dev/contact-me');
    expect(s.ownerName).toBe('Jane Doe');
    expect(s.note).toBe('ok');
  });
  it('drops invented contacts and says so', () => {
    const s = keepOnlyFoundContacts(
      { ...none, ownerName: 'John Smith', contactEmail: 'info@janedoe.dev', contactUrl: 'https://janedoe.dev/contact', note: 'A blog.' },
      text,
    );
    expect(s.contactEmail).toBeUndefined();
    expect(s.contactUrl).toBeUndefined();
    expect(s.ownerName).toBeUndefined();
    expect(s.note).toMatch(/Dropped an email address and a contact link/);
    expect(partnerFitFrom(s)).toBe(0);
  });
  it('drops malformed emails even if the string occurs', () => {
    const s = keepOnlyFoundContacts({ ...none, contactEmail: 'Jane', note: '' }, text);
    expect(s.contactEmail).toBeUndefined();
  });
});

describe('occursWhole', () => {
  it('matches whole tokens only', () => {
    expect(occursWhole('see https://www.jane.dev/contact.', 'jane.dev/contact')).toBe(true);
    expect(occursWhole('[c](https://jane.dev/contact)', 'jane.dev/contact')).toBe(true);
    expect(occursWhole('jane.dev/contact-me', 'jane.dev/contact')).toBe(false);
    expect(occursWhole('jane.dev/contact.html', 'jane.dev/contact')).toBe(false);
    expect(occursWhole('mail john.info@x.com', 'info@x.com')).toBe(false);
    expect(occursWhole('mail info@x.com.', 'info@x.com')).toBe(true);
  });
});

describe('parsePartnerSignals', () => {
  it('coerces non-booleans to false and empty strings to absent', () => {
    const s = parsePartnerSignals({ hasIdentifiableOwner: 'yes', recommendsProducts: true, contactEmail: '', note: 'Reviews tools.' });
    expect(s.hasIdentifiableOwner).toBe(false);
    expect(s.recommendsProducts).toBe(true);
    expect('contactEmail' in s).toBe(false);
    expect(s.note).toBe('Reviews tools.');
  });
});

describe('pagesToFetch', () => {
  const agg = (domain: string, url?: string) =>
    ({ domain, topPages: url ? [{ url, title: '', appearances: 1 }] : [] }) as unknown as Aggregate;
  it('adds about and contact guesses for plain domains', () => {
    expect(pagesToFetch(agg('jane.dev', 'https://jane.dev/best-analytics'))).toEqual([
      'https://jane.dev/best-analytics',
      'https://jane.dev/about',
      'https://jane.dev/contact',
    ]);
  });
  it('skips guesses for path-style domains', () => {
    expect(pagesToFetch(agg('reddit.com/r/saas', 'https://reddit.com/r/saas/x'))).toEqual(['https://reddit.com/r/saas/x']);
  });
});

describe('vendor of its own product', () => {
  const answer = {
    hasIdentifiableOwner: true,
    contactEmail: 'hi@feasible.lol',
    recommendsProducts: true,
    usesAffiliateLinks: true,
    disclosesAffiliation: true,
    note: 'Compares analytics tools and sells its own.',
  };
  it('marks the note and caps the fit', () => {
    const s = parsePartnerSignals({ ...answer, sellsOwnProduct: true });
    expect(isVendorOfOwnProduct(s)).toBe(true);
    expect(partnerFitFrom(s)).toBe(VENDOR_MAX_FIT);
  });
  it('leaves an ordinary publisher alone', () => {
    const s = parsePartnerSignals({ ...answer, sellsOwnProduct: 'yes' });
    expect(isVendorOfOwnProduct(s)).toBe(false);
    expect(partnerFitFrom(s)).toBe(1);
    expect(isVendorOfOwnProduct(undefined)).toBe(false);
  });
});
