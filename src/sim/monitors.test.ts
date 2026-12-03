import type { Monitor, MonitorList, MonitorResult, ResultList } from 'keenable';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ProductProfile, SimQuery } from '../../shared/types.ts';
import { buildTopic, idempotencyKey, monitorResults, type MonitorsClient, topicQueries, watchCategory } from './monitors.ts';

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

// ---------- SDK calls, with a fake client (no network) ----------

function monitor(id: string, query: string, status = 'active', type = 'search'): Monitor {
  return {
    id,
    object: 'monitor',
    name: null,
    status,
    type,
    search: type === 'search' ? { query, maxResults: 20, includeDomains: null, excludeDomains: null, contentText: false } : null,
    page: null,
    disabledReason: null,
    schedule: null,
    outputSchema: null,
    webhook: null,
    metadata: null,
    lastRunAt: null,
    nextRunAt: null,
    upcomingRuns: [],
    createdAt: '2026-12-03T00:00:00Z',
    updatedAt: '2026-12-03T00:00:00Z',
    raw: {},
  };
}

function page<T>(data: T[], nextCursor: string | null = null): { data: T[]; hasMore: boolean; nextCursor: string | null; raw: Record<string, unknown> } {
  return { data, hasMore: nextCursor !== null, nextCursor, raw: {} };
}

function result(url: string, extra: Partial<MonitorResult> = {}): MonitorResult {
  return {
    url,
    title: null,
    author: null,
    publishedAt: null,
    acquiredAt: null,
    image: null,
    matchedAt: null,
    publishedAtSource: null,
    summary: null,
    importance: null,
    kind: null,
    sourceType: null,
    raw: {},
    ...extra,
  };
}

function fakeClient(lists: MonitorList[] = [], results: ResultList[] = [], created = monitor('m-new', '')) {
  return {
    list: vi.fn(async () => lists.shift() ?? page<Monitor>([])),
    create: vi.fn(async () => created),
    results: vi.fn(async () => results.shift() ?? page<MonitorResult>([])),
  } satisfies MonitorsClient;
}

describe('watchCategory', () => {
  const topic = buildTopic(profile, queries);
  const key = idempotencyKey('acme.test', topic);

  it('creates a daily search monitor with the topic, our metadata and the idempotency key', async () => {
    const client = fakeClient([page([monitor('m-other', 'something else')])]);

    const r = await watchCategory(profile, queries, client);

    expect(r).toEqual({ id: 'm-new', topic });
    expect(client.list).toHaveBeenCalledWith({ metadata: { app: 'lifo', key } });
    expect(client.create).toHaveBeenCalledTimes(1);
    expect(client.create).toHaveBeenCalledWith({
      type: 'search',
      search: { query: topic, maxResults: 20 },
      name: 'LIFO: Acme / privacy-friendly web analytics',
      schedule: { type: 'interval', value: '1d' },
      metadata: { app: 'lifo', key, domain: 'acme.test' },
      idempotencyKey: key,
    });
  });

  it('reuses an existing active monitor with the same topic and creates nothing', async () => {
    const client = fakeClient([page([monitor('m-old', topic)])]);

    const r = await watchCategory(profile, queries, client);

    expect(r).toEqual({ id: 'm-old', topic });
    expect(client.create).not.toHaveBeenCalled();
  });

  it('follows the list cursor and skips disabled and page monitors', async () => {
    const client = fakeClient([
      page([monitor('m-dead', topic, 'disabled'), monitor('m-page', topic, 'active', 'page')], 'c2'),
      page([monitor('m-live', topic, 'paused')]),
    ]);

    const r = await watchCategory(profile, queries, client);

    expect(r.id).toBe('m-live');
    expect(client.list).toHaveBeenNthCalledWith(2, { metadata: { app: 'lifo', key }, cursor: 'c2' });
    expect(client.create).not.toHaveBeenCalled();
  });

  it('passes SDK errors through', async () => {
    const client = fakeClient();
    client.list.mockRejectedValueOnce(new Error('Monitors are not enabled for this organization'));
    await expect(watchCategory(profile, queries, client)).rejects.toThrow(/not enabled/);
    expect(client.create).not.toHaveBeenCalled();
  });

  describe('without an injected client', () => {
    const saved = process.env.KEENABLE_API_KEY;
    afterEach(() => {
      if (saved === undefined) delete process.env.KEENABLE_API_KEY;
      else process.env.KEENABLE_API_KEY = saved;
    });

    it('refuses to run without an API key', async () => {
      delete process.env.KEENABLE_API_KEY;
      await expect(watchCategory(profile, queries)).rejects.toThrow(/KEENABLE_API_KEY/);
    });
  });
});

describe('monitorResults', () => {
  it('maps results, fills domain with domainOf and picks the best time', async () => {
    const client = fakeClient(
      [],
      [
        page([
          result('https://www.example.com/post', { title: 'Post', matchedAt: '2026-12-03T10:00:00Z', publishedAt: '2026-12-01T00:00:00Z' }),
          result('https://jane.substack.com/p/x', { title: 'Jane', publishedAt: '2026-12-02T00:00:00Z' }),
          result('https://a.test/1'),
        ]),
      ],
    );

    const pages = await monitorResults('m1', client);

    expect(client.results).toHaveBeenCalledWith('m1', {});
    expect(pages).toEqual([
      { url: 'https://www.example.com/post', domain: 'example.com', title: 'Post', foundAt: '2026-12-03T10:00:00Z' },
      { url: 'https://jane.substack.com/p/x', domain: 'jane.substack.com', title: 'Jane', foundAt: '2026-12-02T00:00:00Z' },
      { url: 'https://a.test/1', domain: 'a.test', title: '', foundAt: null },
    ]);
  });

  it('follows the cursor and drops duplicate urls', async () => {
    const client = fakeClient(
      [],
      [
        page([result('https://a.test/1'), result('https://reddit.com/r/SaaS/x', { title: 'R' })], 'c2'),
        page([result('https://a.test/1')]),
      ],
    );

    const pages = await monitorResults('m1', client);

    expect(client.results).toHaveBeenNthCalledWith(2, 'm1', { cursor: 'c2' });
    expect(pages.map((p) => [p.url, p.domain])).toEqual([
      ['https://a.test/1', 'a.test'],
      ['https://reddit.com/r/SaaS/x', 'reddit.com/r/saas'],
    ]);
  });

  it('returns an empty list for a fresh monitor', async () => {
    expect(await monitorResults('m1', fakeClient())).toEqual([]);
  });
});
