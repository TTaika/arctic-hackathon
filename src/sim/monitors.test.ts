import { describe, expect, it } from 'vitest';
import type { ProductProfile, SimQuery } from '../../shared/types.ts';
import { buildTopic, idempotencyKey, topicQueries } from './monitors.ts';

const profile: ProductProfile = {
  name: 'Acme',
  domain: 'acme.test',
  oneLiner: 'x',
  category: 'privacy-friendly web analytics',
  audience: 'devs',
  useCases: [],
  competitors: [],
  ownedDomains: ['acme.test'],
};

function q(id: string, text: string, intent: SimQuery['intent'], namesProduct = false): SimQuery {
  return { id, text, intent, topic: 't', persona: 'p', detail: 'short', namesProduct };
}

const queries = [
  q('q01', 'Acme vs Fathom', 'comparison', true),
  q('q02', 'best GA alternative', 'alternative'),
  q('q03', 'another GA alternative', 'alternative'),
  q('q04', 'GDPR analytics without cookies?', 'need'),
  q('q05', 'acme pricing', 'brand'),
  q('q06', 'cheap analytics', 'budget'),
  q('q07', 'fast analytics script', 'use-case'),
];

describe('topicQueries', () => {
  it('skips queries naming the product and spreads intents', () => {
    const picked = topicQueries(queries);
    expect(picked.map((p) => p.id)).toEqual(['q04', 'q07', 'q02', 'q06']);
    expect(picked.every((p) => !p.namesProduct)).toBe(true);
    expect(new Set(picked.map((p) => p.intent)).size).toBe(4);
  });

  it('takes a second query of an intent only after every intent had a turn', () => {
    const picked = topicQueries([queries[1], queries[2], queries[3]]);
    expect(picked.map((p) => p.id)).toEqual(['q04', 'q02', 'q03']);
  });
});

describe('buildTopic', () => {
  it('names the category and the example queries', () => {
    expect(buildTopic(profile, queries)).toBe(
      'New pages about privacy-friendly web analytics, such as: GDPR analytics without cookies; fast analytics script; best GA alternative; cheap analytics.',
    );
  });

  it('falls back to the category alone', () => {
    expect(buildTopic(profile, [queries[0]])).toBe('New pages about privacy-friendly web analytics.');
  });
});

describe('idempotencyKey', () => {
  it('is stable per domain and topic and differs otherwise', () => {
    const a = idempotencyKey('acme.test', 'topic');
    expect(a).toBe(idempotencyKey('ACME.test', 'topic'));
    expect(a).not.toBe(idempotencyKey('acme.test', 'other topic'));
    expect(a).not.toBe(idempotencyKey('other.test', 'topic'));
    expect(a).toMatch(/^lifo-monitor-[0-9a-f]{32}$/);
  });
});
