import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ProductProfile, SimQuery } from '../../shared/types.ts';
import { API, buildTopic, idempotencyKey, MonitorError, monitorResults, topicQueries, watchCategory } from './monitors.ts';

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

// ---------- HTTP, with a mocked fetch ----------

interface Call {
  url: string;
  method: string;
  headers: Record<string, string>;
  body?: unknown;
}

let calls: Call[];
let responses: Response[];
const savedKey = process.env.KEENABLE_API_KEY;

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

beforeEach(() => {
  calls = [];
  responses = [];
  process.env.KEENABLE_API_KEY = 'test-key';
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init: RequestInit) => {
      calls.push({
        url,
        method: init.method ?? 'GET',
        headers: init.headers as Record<string, string>,
        body: init.body ? JSON.parse(init.body as string) : undefined,
      });
      const r = responses.shift();
      if (!r) throw new Error(`unexpected fetch ${url}`);
      return r;
    }),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  if (savedKey === undefined) delete process.env.KEENABLE_API_KEY;
  else process.env.KEENABLE_API_KEY = savedKey;
});

describe('watchCategory', () => {
  const topic = buildTopic(profile, queries);

  it('creates a search monitor with the topic and an idempotency key', async () => {
    responses.push(json({ data: [{ id: 'm-other', query: 'something else', status: 'active' }] }));
    responses.push(json({ id: 'm-new', query: topic, status: 'active' }, 201));

    const r = await watchCategory(profile, queries);

    expect(r).toEqual({ id: 'm-new', topic });
    expect(calls).toHaveLength(2);
    expect(calls[0]).toMatchObject({ method: 'GET', url: API.base + API.listPath });
    expect(calls[0].headers['X-API-Key']).toBe('test-key');
    const create = calls[1];
    expect(create).toMatchObject({ method: 'POST', url: API.base + API.createPath });
    expect(create.headers['Idempotency-Key']).toBe(idempotencyKey('acme.test', topic));
    expect(create.body).toEqual({ [API.typeField]: API.typeSearch, [API.topicField]: topic });
  });

  it('reuses an existing active monitor with the same topic and creates nothing', async () => {
    responses.push(json({ data: [{ id: 'm-old', query: topic, status: 'active' }] }));

    const r = await watchCategory(profile, queries);

    expect(r).toEqual({ id: 'm-old', topic });
    expect(calls.map((c) => c.method)).toEqual(['GET']);
  });

  it('follows the list cursor and skips disabled monitors', async () => {
    responses.push(json({ monitors: [{ id: 'm-dead', topic, status: 'disabled' }], next_cursor: 'c2' }));
    responses.push(json({ monitors: [{ id: 'm-live', search: { query: topic }, status: 'paused' }] }));

    const r = await watchCategory(profile, queries);

    expect(r.id).toBe('m-live');
    expect(calls[1].url).toBe(`${API.base}${API.listPath}?${API.cursorParam}=c2`);
  });

  it('names the missing id field instead of returning a wrong id', async () => {
    responses.push(json([]));
    responses.push(json({ monitor_name: 'x' }));
    await expect(watchCategory(profile, queries)).rejects.toThrow(/create response has no id \/ monitor_id field/);
  });

  it('gives a clear message on an HTTP error', async () => {
    responses.push(json({ error: { message: 'Monitors are not enabled for this organization' } }, 403));
    const err = await watchCategory(profile, queries).catch((e) => e);
    expect(err).toBeInstanceOf(MonitorError);
    expect(err.status).toBe(403);
    expect(err.message).toBe(
      `Keenable monitors GET ${API.listPath} failed with HTTP 403: Monitors are not enabled for this organization`,
    );
  });

  it('refuses to run without an API key', async () => {
    delete process.env.KEENABLE_API_KEY;
    await expect(watchCategory(profile, queries)).rejects.toThrow(/KEENABLE_API_KEY/);
    expect(calls).toHaveLength(0);
  });
});

describe('monitorResults', () => {
  it('maps flat results and fills domain with domainOf', async () => {
    responses.push(
      json({
        data: [
          { url: 'https://www.example.com/post', title: 'Post', found_at: '2026-12-03T10:00:00Z' },
          { page: { url: 'https://jane.substack.com/p/x', title: 'Jane' }, created_at: '2026-12-03T11:00:00Z' },
        ],
      }),
    );

    const pages = await monitorResults('m 1');

    expect(calls[0]).toMatchObject({ method: 'GET', url: API.base + API.resultsPath('m 1') });
    expect(calls[0].url).toContain('m%201');
    expect(pages).toEqual([
      { url: 'https://www.example.com/post', domain: 'example.com', title: 'Post', foundAt: '2026-12-03T10:00:00Z' },
      { url: 'https://jane.substack.com/p/x', domain: 'jane.substack.com', title: 'Jane', foundAt: '2026-12-03T11:00:00Z' },
    ]);
  });

  it('flattens runs that hold several pages, using the run time, and drops duplicate urls', async () => {
    responses.push(
      json({
        results: [
          { created_at: '2026-12-02T00:00:00Z', items: [{ url: 'https://a.test/1' }, { url: 'https://reddit.com/r/SaaS/x', title: 'R' }] },
          { created_at: '2026-12-03T00:00:00Z', items: [{ url: 'https://a.test/1' }] },
        ],
      }),
    );

    const pages = await monitorResults('m1');

    expect(pages).toEqual([
      { url: 'https://a.test/1', domain: 'a.test', title: '', foundAt: '2026-12-02T00:00:00Z' },
      { url: 'https://reddit.com/r/SaaS/x', domain: 'reddit.com/r/saas', title: 'R', foundAt: '2026-12-02T00:00:00Z' },
    ]);
  });

  it('returns an empty list for a fresh monitor', async () => {
    responses.push(json({ data: [] }));
    expect(await monitorResults('m1')).toEqual([]);
  });

  it('names the missing field instead of returning wrong data', async () => {
    responses.push(json({ data: [{ title: 'no url' }] }));
    await expect(monitorResults('m1')).rejects.toThrow(/has no url \/ link field/);
  });

  it('gives a clear message on an HTTP error with a plain-text body', async () => {
    responses.push(new Response('not found', { status: 404 }));
    await expect(monitorResults('nope')).rejects.toThrow(`failed with HTTP 404: not found`);
  });
});
